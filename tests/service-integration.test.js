import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateVAPIDKeys } from 'web-push';
import pg from 'pg';
import { createSync } from '../src/services/sync.js';
import { makeApp } from '../server/app.js';
import { makePasswordHash } from '../server/auth.js';
import { nodeAdapter } from '../server/node-adapter.js';
import { decryptSnapshot, encryptSnapshot, makeSyncIdentity, openSyncRecovery, random64 } from '../src/services/sync-crypto.js';

const command = promisify(execFile);
const enabled = process.env.FOR_POEM_TEST_POSTGRES === '1';
const origin = 'https://safe.example';
const draft = { type: 'letter', visibility: 'recipient', locales: { en: { title: 'Test letter', blocks: [{ type: 'paragraph', text: 'Disposable fixture.' }] } } };

test('disposable PostgreSQL and real HTTP preserve consent, role, revision and storage boundaries', { skip: !enabled && 'Run with FOR_POEM_TEST_POSTGRES=1 and PostgreSQL tools on PATH' }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'fp-db-'));
  const port = 55482;
  try {
    await command('initdb', ['-D', join(dir, 'data'), '-U', 'fixture', '-A', 'trust', '--no-locale', '--encoding=UTF8']);
    await command('pg_ctl', ['-D', join(dir, 'data'), '-l', join(dir, 'postgres.log'), '-o', `-k "${dir}" -p ${port} -c listen_addresses=''`, '-w', 'start']);
    const pool = new pg.Pool({ host: dir, port, user: 'fixture', database: 'postgres' });
    try {
      const migration = await readFile(new URL('../migrations/001_services.sql', import.meta.url), 'utf8');
      await pool.query(migration);
      await pool.query(migration);
      const password = random64(32);
      const config = {
        origin, passwordHash: await makePasswordHash(password), rateKey: random64(32), insecureLocal: false,
        vapid: { ...generateVAPIDKeys(), subject: 'https://safe.example/contact' },
      };
      const sends = [];
      const handle = makeApp(pool, config, { pushSender: async (payload) => { sends.push(payload); throw { statusCode: 410 }; } });
      const server = createServer(nodeAdapter(handle));
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      try {
        const api = `http://127.0.0.1:${server.address().port}`;
        let admin;
        let recipient;
        const request = async (method, path, { body, session, useOrigin = origin, csrf = true, revision, capability, cookie } = {}) => {
          const headers = new Headers();
          if (method !== 'GET') headers.set('origin', useOrigin);
          if (cookie ?? session?.cookie) headers.set('cookie', cookie ?? session.cookie);
          if (csrf && session?.csrf) headers.set('x-csrf-token', session.csrf);
          if (revision !== undefined) headers.set('if-match', `"${revision}"`);
          if (capability) headers.set('authorization', `Bearer ${capability}`);
          if (body !== undefined) headers.set('content-type', 'application/json');
          const result = await fetch(api + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
          return { status: result.status, headers: result.headers, body: await result.json() };
        };
        const sessionFrom = (result) => ({ cookie: result.headers.get('set-cookie').split(';')[0], csrf: result.body.csrf });
        await t.test('the bridge and public endpoint contain no unpublished metadata', async () => {
          const result = await request('GET', '/api/bridge?route=content/public');
          assert.equal(result.status, 200);
          assert.deepEqual(result.body, { items: [], next: null });
          assert.ok(result.headers.get('etag'));
          assert.equal((await request('GET', '/api/studio/content')).status, 401);
          assert.equal((await request('GET', '/api/content/recipient')).status, 401);
        });
        await t.test('auth cookies are scoped, credentials are throttled and same-origin plus CSRF required', async () => {
          assert.equal((await request('POST', '/api/studio/login', { body: { password }, useOrigin: 'https://elsewhere.example' })).status, 403);
          assert.equal((await request('POST', '/api/studio/login', { body: { password: 'wrong' } })).status, 401);
          const result = await request('POST', '/api/studio/login', { body: { password } });
          assert.equal(result.status, 200);
          assert.match(result.headers.get('set-cookie'), /^__Host-fp-admin=.*; Path=\/; HttpOnly; SameSite=Strict; Max-Age=14400; Secure$/u);
          assert.equal(result.headers.get('cache-control'), 'no-store');
          admin = sessionFrom(result);
          assert.equal((await request('POST', '/api/studio/content', { body: draft, session: admin, csrf: false })).status, 403);
          for (let index = 0; index < 3; index++) assert.equal((await request('POST', '/api/studio/login', { body: { password: 'wrong' } })).status, 401);
          assert.equal((await request('POST', '/api/studio/login', { body: { password } })).status, 429);
        });
        await t.test('immutable publication, conflicts, one-time invite, role separation, rollback and withdrawal', async () => {
          const created = await request('POST', '/api/studio/content', { body: draft, session: admin });
          assert.equal(created.status, 201, JSON.stringify(created.body));
          const { id } = created.body;
          const path = `/api/studio/content/${id}`;
          const saved = await request('PATCH', path, { session: admin, revision: 1, body: { ...draft, locales: { en: { title: 'New draft', blocks: draft.locales.en.blocks } } } });
          assert.equal(saved.status, 200);
          assert.equal((await request('PATCH', path, { session: admin, revision: 1, body: draft })).status, 409);
          assert.equal((await request('POST', path + '/publish', { session: admin, revision: 2, body: { confirmVisibility: 'public' } })).status, 400);
          assert.equal((await request('POST', path + '/publish', { session: admin, revision: 2, body: { confirmVisibility: 'recipient' } })).status, 200);
          assert.deepEqual((await request('GET', '/api/content/public')).body.items, []);
          const { body: { invite } } = await request('POST', '/api/studio/invites', { session: admin, body: {} });
          const attempts = await Promise.all(Array.from({ length: 2 }, () => request('POST', '/api/recipient/redeem', { body: { invite } })));
          assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 401]);
          recipient = sessionFrom(attempts.find(({ status }) => status === 200));
          assert.equal((await request('GET', '/api/studio/content', { session: recipient })).status, 401);
          assert.equal((await request('GET', '/api/content/recipient', { session: admin })).status, 401);
          assert.equal((await request('GET', '/api/content/recipient', { session: recipient })).body.items[0].locales.en.title, 'New draft');
          const rollback = await request('POST', path + '/rollback', { session: admin, revision: 3, body: { revision: 1, confirmVisibility: 'recipient' } });
          assert.equal(rollback.status, 200);
          assert.equal(rollback.body.publishedRevision, 4);
          assert.equal((await request('GET', '/api/content/recipient', { session: recipient })).body.items[0].locales.en.title, 'Test letter');
          const pushConfig = await request('GET', '/api/push/config');
          assert.equal(pushConfig.body.available, true);
          const keys = { p256dh: generateVAPIDKeys().publicKey, auth: random64(16) };
          const subscription = { endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/unitfixture000000000000', keys };
          const pushBody = { scope: 'recipient', subscription, capability: random64(32) };
          assert.equal((await request('POST', '/api/push/subscribe', { body: pushBody, session: recipient, csrf: false })).status, 403);
          assert.equal((await request('POST', '/api/push/subscribe', { body: pushBody, session: recipient })).status, 201);
          assert.equal((await request('POST', '/api/studio/push/send', { body: { id, revision: 4, confirm: true }, session: admin })).status, 202);
          assert.equal(sends.length, 1);
          assert.equal((await pool.query('SELECT count(*)::int AS total FROM fp_push_subscriptions')).rows[0].total, 0);
          assert.equal((await request('POST', path + '/withdraw', { session: admin, revision: 4, body: { confirm: true } })).status, 200);
          assert.deepEqual((await request('GET', '/api/content/recipient', { session: recipient })).body.items, []);
          assert.equal((await request('POST', '/api/studio/invites/revoke', { session: admin, body: { confirm: false } })).status, 400);
          assert.equal((await request('GET', '/api/content/recipient', { session: recipient })).status, 200);
          assert.equal((await request('POST', '/api/studio/invites/revoke', { session: admin, body: { confirm: true } })).status, 200);
          assert.equal((await request('GET', '/api/content/recipient', { session: recipient })).status, 401);
          assert.equal((await request('PATCH', path, { session: admin, revision: 5, body: { ...draft, visibility: 'public' } })).status, 200);
          assert.equal((await request('POST', path + '/publish', { session: admin, revision: 6, body: { confirmVisibility: 'public' } })).status, 200);
          const publicResult = await request('GET', '/api/content/public');
          assert.equal(publicResult.body.items[0].visibility, 'public');
          const revalidated = await fetch(api + '/api/content/public', { headers: { 'If-None-Match': publicResult.headers.get('etag') } });
          assert.equal(revalidated.status, 304);
        });
        await t.test('vault capability separation, opaque storage, conditional writes, IV uniqueness and deletion', async () => {
          const identity = await makeSyncIdentity();
          const capability = identity.capability;
          const plaintext = { preferences: { locale: 'id' } };
          const first = await encryptSnapshot(plaintext, identity, 1);
          const path = `/api/sync/vault/${identity.id}`;
          const body = { id: identity.id, envelope: first };
          assert.equal((await request('POST', '/api/sync/vault', { body, capability })).status, 201);
          assert.equal((await request('POST', '/api/sync/vault', { body, capability })).status, 201);
          assert.equal((await request('GET', path, { capability: random64(32) })).status, 404);
          const two = await Promise.all([encryptSnapshot(plaintext, identity, 2), encryptSnapshot(plaintext, identity, 2)]);
          const results = await Promise.all(two.map((body) => request('PUT', path, { body, capability, revision: 1 })));
          assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);
          const loaded = await request('GET', path, { capability });
          assert.equal(loaded.body.revision, 2);
          assert.equal(loaded.headers.get('cache-control'), 'no-store');
          const stored = JSON.stringify((await pool.query('SELECT * FROM fp_vaults')).rows);
          assert.equal(stored.includes('preferences'), false);
          assert.equal(stored.includes(capability), false);
          assert.equal((await request('PUT', path, { body: { ...first, revision: 3 }, capability, revision: 2 })).body.code, 'envelope_reused');
          assert.equal((await request('DELETE', path, { body: { confirm: true }, capability })).status, 200);
          assert.equal((await request('GET', path, { capability })).status, 404);
        });
        await t.test('two sync clients retain private canaries, resolve a conflict and erase their ciphertext vault', async () => {
          const canary = 'LOCAL_ONLY_SYNTHETIC_FIXTURE_7BQ';
          const calls = [];
          const fetcher = (path, init) => {
            const headers = new Headers(init.headers);
            if (init.method !== 'GET') headers.set('origin', origin);
            calls.push({ path, body: init.body, headers: Array.from(headers) });
            return fetch(api + path, { ...init, headers });
          };
          function makeDevice() {
            const local = new Map();
            return {
              persistent: true,
              get: async (store, key) => structuredClone(local.get(store)?.get(key)),
              entries: async (store) => structuredClone(Array.from(local.get(store) ?? [])),
              set: async (store, key, value) => {
                if (!local.has(store)) local.set(store, new Map());
                local.get(store).set(key, structuredClone(value));
              },
              remove: async (store, key) => { local.get(store)?.delete(key); },
              async commit(changes) {
                for (const change of changes) await this.set(change.store, change.key, change.value);
              },
              async compareAndCommit(changes) {
                for (const change of changes) assert.deepEqual(await this.get(change.store, change.key), change.expected);
                await this.commit(changes);
              },
            };
          }
          const primary = makeDevice();
          const other = makeDevice();
          for (const device of [primary, other]) {
            await device.set('preferences', 'main', { theme: 'blush', petName: canary });
            for (const store of ['privateNotes', 'privateJournal', 'privateCalendar', 'virtualFiles', 'privateBlobs', 'gallery', 'drawings', 'music', 'lettersLocal']) {
              await device.set(store, 'sample', { title: canary, bytes: new TextEncoder().encode(canary) });
            }
          }
          await primary.set('catalog', 'music-box-gift', 'kept');
          await primary.set('gameSaves', 'fishing:main', { schemaVersion: 1, score: 2, seed: 42, state: { pond: 1, caught: ['lapis', canary], arbitrary: canary } });
          await primary.set('pet', 'main', { trait: 'curious', name: canary, interactions: 12, outfitIds: { hat: 'cap-paper', clothing: canary } });
          const first = createSync(primary, { fetcher });
          const second = createSync(other, { fetcher });
          assert.equal((await first.sync()).status, 'paused');
          assert.equal(calls.length, 0);
          const recovery = await first.enable();
          const paired = await second.pair(recovery);
          assert.equal(paired.summary.includes('pet'), true);
          assert.equal((await second.status()).paired, false);
          assert.equal((await second.acceptPair(paired, { prefer: 'cloud' })).status, 'synced');
          const identity = await openSyncRecovery(recovery);
          assert.equal(identity.key.extractable, false);
          const firstRequest = calls.find(({ body }) => body && JSON.parse(body).envelope);
          const plain = await decryptSnapshot(JSON.parse(firstRequest.body).envelope, identity);
          assert.equal(JSON.stringify(plain).includes(canary), false);
          assert.equal(await other.get('catalog', 'music-box-gift'), 'kept');
          assert.deepEqual(plain.pet, { trait: 'curious', interactions: 12, outfitIds: { hat: 'cap-paper' } });
          assert.deepEqual(plain.gameSaves.fishing.checkpoint, { seed: 42, state: { pond: 1, caught: ['lapis'] } });
          assert.deepEqual(await other.get('gameSaves', 'fishing:main'), { schemaVersion: 1, seed: 42, score: 2, state: { pond: 1, caught: ['lapis'] } });
          assert.equal(JSON.stringify(calls).includes(canary), false);
          assert.equal(JSON.stringify(calls).includes(recovery), false);
          await primary.set('preferences', 'main', { theme: 'tea', petName: canary });
          await other.set('preferences', 'main', { theme: 'garden', petName: canary });
          assert.equal((await first.sync()).status, 'synced');
          assert.deepEqual(await second.sync(), { status: 'conflict', conflicts: ['preferences.theme'] });
          assert.equal((await other.get('preferences', 'main')).theme, 'garden');
          assert.equal((await second.sync({ prefer: 'cloud' })).status, 'synced');
          assert.deepEqual(await other.get('preferences', 'main'), { theme: 'tea', petName: canary });
          assert.equal((await other.get('privateJournal', 'sample')).title, canary);
          const currentEnvelope = (await pool.query('SELECT envelope FROM fp_vaults WHERE id = $1', [identity.id])).rows[0].envelope;
          await pool.query('UPDATE fp_vaults SET envelope = $2 WHERE id = $1', [identity.id, { ...currentEnvelope, ciphertext: random64(32) }]);
          await assert.rejects(second.sync(), { name: 'OperationError' });
          assert.deepEqual(await other.get('preferences', 'main'), { theme: 'tea', petName: canary });
          await pool.query('UPDATE fp_vaults SET envelope = $2 WHERE id = $1', [identity.id, currentEnvelope]);
          const requestCount = calls.length;
          await second.disable();
          assert.equal((await second.sync()).status, 'paused');
          assert.equal(calls.length, requestCount);
          await second.deleteRemote();
          assert.equal((await second.status()).paired, false);
          await assert.rejects(first.sync(), { status: 404 });
        });
        await t.test('logout invalidates the session and revokes cookie', async () => {
          const logout = await request('POST', '/api/studio/logout', { body: {}, session: admin });
          assert.equal(logout.status, 200);
          assert.match(logout.headers.get('set-cookie'), /Max-Age=0/u);
          assert.equal((await request('GET', '/api/studio/session', { session: admin })).status, 401);
        });
        if (process.env.FOR_POEM_TEST_BROWSER) {
          await t.test('Studio signs in, authors, previews and publishes in a real browser', async () => {
            await pool.query('DELETE FROM fp_rate_limits');
            const { createServer: createVite } = await import('vite');
            const engines = await import('playwright');
            const engine = engines[process.env.FOR_POEM_TEST_BROWSER];
            const uiServer = createServer();
            await new Promise((resolve) => uiServer.listen(0, '127.0.0.1', resolve));
            const address = `http://127.0.0.1:${uiServer.address().port}`;
            const vite = await createVite({ cacheDir: join(dir, 'vite-cache'), server: { middlewareMode: true, hmr: { server: uiServer } } });
            const uiApp = nodeAdapter(makeApp(pool, { ...config, origin: address, insecureLocal: true }));
            uiServer.on('request', (incoming, outgoing) => {
              if (incoming.url.startsWith('/api/')) uiApp(incoming, outgoing);
              else vite.middlewares(incoming, outgoing);
            });
            let browser;
            try {
              browser = await engine.launch();
              const context = await browser.newContext({ viewport: { width: 780, height: 890 } });
              const page = await context.newPage();
              const errors = [];
              page.on('pageerror', (error) => { errors.push(error.message); });
              await page.goto(address + '/studio/', { waitUntil: 'domcontentloaded' });
              await page.getByLabel('Studio password').fill(password);
              await page.getByRole('button', { name: 'Sign in', exact: true }).click();
              await page.getByRole('button', { name: 'New draft' }).click();
              const english = page.locator('#locale-en');
              await english.getByLabel('Title').fill('Browser fixture');
              await english.getByRole('button', { name: 'Add block' }).click();
              await english.getByLabel('Text', { exact: true }).fill('A paragraph with <literal> text.');
              await page.getByLabel('Preview language').selectOption('id');
              await page.getByLabel('Preview width').selectOption('narrow');
              assert.ok((await page.locator('#reader').boundingBox()).width <= 368);
              assert.match(await page.locator('#preview-status').textContent(), /available translation/u);
              assert.equal(await page.locator('#reader p').textContent(), 'A paragraph with <literal> text.');
              assert.equal(await page.locator('#reader literal').count(), 0);
              await page.getByRole('button', { name: 'Save draft' }).click();
              await page.waitForFunction(() => document.getElementById('studio-status').textContent === 'Draft saved.');
              page.once('dialog', (dialog) => dialog.accept());
              await page.getByRole('button', { name: 'Publish', exact: true }).click();
              await page.waitForFunction(() => document.getElementById('studio-status').textContent === 'Published.');
              assert.equal(await page.getByRole('button', { name: 'Withdraw', exact: true }).isVisible(), true);
              await page.getByLabel('Language', { exact: true }).selectOption('id');
              assert.equal(await page.getByRole('button', { name: 'Tarik publikasi', exact: true }).isVisible(), true);
              assert.deepEqual(errors, []);
              if (process.env.FOR_POEM_TEST_BROWSER === 'chromium') {
                const { default: AxeBuilder } = await import('@axe-core/playwright');
                const audit = await new AxeBuilder({ page }).analyze();
                assert.deepEqual(audit.violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ target }) => target) })), []);
              }
              if (process.env.FOR_POEM_TEST_CAPTURE) await page.screenshot({ path: process.env.FOR_POEM_TEST_CAPTURE, fullPage: true });
            } finally {
              await browser?.close();
              await vite.close();
              await new Promise((resolve) => uiServer.close(resolve));
            }
          });
        }
      } finally {
        await new Promise((resolve) => server.close(resolve));
      }
    } finally {
      await pool.end();
    }
  } finally {
    await command('pg_ctl', ['-D', join(dir, 'data'), '-m', 'fast', '-w', 'stop']).catch(() => {});
    await rm(dir, { recursive: true, force: true });
  }
});
