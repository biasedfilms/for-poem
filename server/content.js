import { randomBytes } from 'node:crypto';
import { inTransaction, lock } from './db.js';
import { cleanContent, exactKeys, matchRevision, requireValue, visibilityValues } from './validation.js';
import { requireSession } from './auth.js';

const contentLock = 73012;
const idPattern = /^[A-Za-z0-9_-]{22}$/u;

function contentId() {
  return randomBytes(16).toString('base64url');
}

async function audit(database, action, id, version) {
  await database.query('INSERT INTO fp_creator_audit (action, content_id, version) VALUES ($1, $2, $3)', [action, id, version]);
  await database.query(`DELETE FROM fp_creator_audit WHERE sequence IN (
    SELECT sequence FROM fp_creator_audit WHERE created_at < now() - interval '180 days' ORDER BY sequence LIMIT 100
  )`);
  await database.query(`DELETE FROM fp_creator_audit WHERE sequence IN (
    SELECT sequence FROM fp_creator_audit ORDER BY sequence DESC OFFSET 500 LIMIT 100
  )`);
}

async function appendRevision(database, id, version, payload, action) {
  const { rows: [counts] } = await database.query(`
    SELECT count(*)::int AS total, count(*) FILTER (WHERE content_id = $1)::int AS individual FROM fp_revisions
  `, [id]);
  requireValue(counts.total < 3000 && counts.individual < 120, 409, 'history_limit');
  await database.query('INSERT INTO fp_revisions (content_id, version, payload, action) VALUES ($1, $2, $3, $4)', [id, version, payload, action]);
}

function authorItem(row) {
  return {
    id: row.id, version: row.version, state: row.state, draftRevision: row.draft_revision,
    publishedRevision: row.published_revision, publishedVisibility: row.published_visibility,
    publishedAt: row.published_at, updatedAt: row.updated_at, draft: row.payload,
  };
}

async function item(database, id) {
  const { rows } = await database.query(`
    SELECT c.*, r.payload FROM fp_content c JOIN fp_revisions r ON r.content_id = c.id AND r.version = c.draft_revision WHERE c.id = $1
  `, [id]);
  requireValue(rows.length, 404, 'not_found');
  return authorItem(rows[0]);
}

export async function creatorIndex(database) {
  const { rows } = await database.query(`
    SELECT c.*, jsonb_build_object('type', r.payload->'type', 'visibility', r.payload->'visibility', 'locales', COALESCE((
      SELECT jsonb_object_agg(locale, jsonb_build_object('title', value->'title')) FROM jsonb_each(r.payload->'locales') AS locales(locale, value)
    ), '{}'::jsonb)) AS payload
    FROM fp_content c JOIN fp_revisions r ON r.content_id = c.id AND r.version = c.draft_revision
    ORDER BY c.updated_at DESC, c.id
  `);
  return rows.map(authorItem);
}

export async function creatorItem(database, id) {
  return item(database, id);
}

export async function creatorRevisions(database, id) {
  const { rows } = await database.query(`
    SELECT version, action, created_at AS "createdAt", payload->>'visibility' AS visibility, payload->'locales' <> '{}'::jsonb AS publishable
    FROM fp_revisions WHERE content_id = $1 ORDER BY version DESC
  `, [id]);
  requireValue(rows.length, 404, 'not_found');
  return rows;
}

export async function creatorRevision(database, id, version) {
  const { rows } = await database.query(`
    SELECT version, action, created_at AS "createdAt", payload FROM fp_revisions WHERE content_id = $1 AND version = $2
  `, [id, version]);
  requireValue(rows.length, 404, 'not_found');
  return rows[0];
}

async function createOne(database, payload, action) {
  const id = contentId();
  await database.query('INSERT INTO fp_content (id) VALUES ($1)', [id]);
  await appendRevision(database, id, 1, payload, action);
  await audit(database, action, id, 1);
  return item(database, id);
}

export async function createContent(pool, config, request, input, importing = false) {
  if (importing) requireValue(exactKeys(input, ['drafts']) && Array.isArray(input.drafts) && input.drafts.length <= 12 && input.drafts.length > 0);
  const payloads = importing ? input.drafts.map((draft) => cleanContent(draft, { allowEmpty: true })) : [cleanContent(input, { allowEmpty: true })];
  return inTransaction(pool, async (database) => {
    await lock(database, contentLock);
    await requireSession(database, config, request, 'admin', true);
    const { rows: [counts] } = await database.query('SELECT count(*)::int AS total FROM fp_content');
    requireValue(counts.total + payloads.length <= 80, 409, 'content_limit');
    const items = [];
    for (const payload of payloads) items.push(await createOne(database, payload, importing ? 'imported' : 'created'));
    return importing ? items : items[0];
  });
}

export async function changeContent(pool, config, request, id, action, input) {
  const expected = matchRevision(request);
  return inTransaction(pool, async (database) => {
    await lock(database, contentLock);
    await requireSession(database, config, request, 'admin', true);
    const previous = await item(database, id);
    requireValue(previous.version === expected, 409, 'revision_conflict');
    const version = previous.version + 1;
    if (action === 'withdraw' || action === 'discard') {
      requireValue(exactKeys(input, ['confirm']) && input.confirm === true);
      if (action === 'withdraw') {
        requireValue(previous.state === 'published', 409, 'invalid_state');
        await database.query(`
          UPDATE fp_content SET version = $2, state = 'withdrawn', published_revision = NULL, published_visibility = NULL,
            published_at = NULL, updated_at = now() WHERE id = $1
        `, [id, version]);
      } else if (previous.state === 'draft') {
        await database.query('DELETE FROM fp_content WHERE id = $1', [id]);
      } else {
        const { rows: [last] } = await database.query(`
          SELECT version FROM fp_revisions WHERE content_id = $1 AND action IN ('published', 'rollback') ORDER BY version DESC LIMIT 1
        `, [id]);
        await database.query('UPDATE fp_content SET version = $2, draft_revision = $3, updated_at = now() WHERE id = $1', [id, version, last.version]);
      }
      await audit(database, action, id, version);
      return previous.state === 'draft' ? { discarded: true } : item(database, id);
    }

    const published = action === 'publish' || action === 'rollback';
    const revisionAction = { save: 'saved', publish: 'published', rollback: 'rollback' }[action];
    requireValue(revisionAction, 404, 'not_found');
    let payload = previous.draft;
    if (action === 'save') payload = cleanContent(input);
    if (action === 'publish') requireValue(exactKeys(input, ['confirmVisibility']) && input.confirmVisibility === payload.visibility);
    if (action === 'rollback') {
      requireValue(exactKeys(input, ['revision', 'confirmVisibility']) && Number.isInteger(input.revision)
        && input.revision > 0 && visibilityValues.includes(input.confirmVisibility));
      payload = (await creatorRevision(database, id, input.revision)).payload;
      requireValue(input.confirmVisibility === payload.visibility);
    }
    if (published) payload = cleanContent(payload);
    await appendRevision(database, id, version, payload, revisionAction);
    if (published) {
      await database.query(`
        UPDATE fp_content SET version = $2, draft_revision = $2, published_revision = $2, published_visibility = $3,
          published_at = now(), state = 'published', updated_at = now() WHERE id = $1
      `, [id, version, payload.visibility]);
    } else {
      await database.query('UPDATE fp_content SET version = $2, draft_revision = $2, updated_at = now() WHERE id = $1', [id, version]);
    }
    await audit(database, action, id, version);
    return item(database, id);
  });
}

export async function readPublication(database, visibility, offset) {
  const { rows } = await database.query(`
    SELECT c.id, c.published_revision AS revision, c.published_at AS "publishedAt", r.payload
    FROM fp_content c JOIN fp_revisions r ON r.content_id = c.id AND r.version = c.published_revision
    WHERE c.state = 'published' AND c.published_visibility = $1
    ORDER BY c.published_at DESC, c.id LIMIT 11 OFFSET $2
  `, [visibility, offset]);
  const items = rows.slice(0, 10).map(({ payload, ...metadata }) => ({ ...cleanContent(payload), ...metadata }));
  return { items, next: rows.length > 10 ? offset + 10 : null };
}

export const validContentId = (id) => idPattern.test(id ?? '');
