import { inTransaction, lock } from './db.js';
import { rateLimit, vaultCapability } from './auth.js';
import { canonical64, exactKeys, matchRevision, requireValue, validateEnvelope } from './validation.js';

export async function createVault(pool, config, request, body) {
  const capability = vaultCapability(request);
  await rateLimit(pool, config, request, 'vault-create', 4, 12, 3600);
  requireValue(exactKeys(body, ['id', 'envelope']) && canonical64(body.id, 16));
  const envelope = validateEnvelope(body.envelope, 1);
  return inTransaction(pool, async (database) => {
    await lock(database, 73013);
    const existing = await database.query('SELECT revision, envelope FROM fp_vaults WHERE id = $1 AND capability_hash = $2', [body.id, capability]);
    if (existing.rows[0]?.revision === 1 && Object.keys(envelope).every((key) => existing.rows[0].envelope[key] === envelope[key])) return { revision: 1 };
    const { rows: [counts] } = await database.query('SELECT count(*)::int AS total FROM fp_vaults');
    requireValue(counts.total < 32, 409, 'vault_limit');
    const result = await database.query('INSERT INTO fp_vaults (id, capability_hash, envelope, revision) VALUES ($1, $2, $3, 1) ON CONFLICT DO NOTHING', [body.id, capability, envelope]);
    requireValue(result.rowCount === 1, 409, 'vault_conflict');
    await database.query('INSERT INTO fp_vault_ivs (vault_id, iv) VALUES ($1, $2)', [body.id, envelope.iv]);
    return { revision: 1 };
  });
}

export async function accessVault(pool, config, request, id, body) {
  requireValue(canonical64(id, 16), 404, 'not_found');
  const capability = vaultCapability(request);
  await rateLimit(pool, config, request, 'vault-access', 80, 250, 60);
  if (request.method === 'GET') {
    const { rows } = await pool.query('SELECT envelope, revision FROM fp_vaults WHERE id = $1 AND capability_hash = $2', [id, capability]);
    requireValue(rows.length, 404, 'not_found');
    return rows[0];
  }
  if (request.method === 'DELETE') {
    requireValue(exactKeys(body, ['confirm']) && body.confirm === true);
    const result = await pool.query('DELETE FROM fp_vaults WHERE id = $1 AND capability_hash = $2', [id, capability]);
    requireValue(result.rowCount === 1, 404, 'not_found');
    return { deleted: true };
  }
  const expected = matchRevision(request);
  requireValue(expected < 10000, 409, 'vault_write_limit');
  const envelope = validateEnvelope(body, expected + 1);
  return inTransaction(pool, async (database) => {
    const { rows } = await database.query('SELECT revision FROM fp_vaults WHERE id = $1 AND capability_hash = $2 FOR UPDATE', [id, capability]);
    requireValue(rows.length, 404, 'not_found');
    requireValue(rows[0].revision === expected, 409, 'revision_conflict');
    const result = await database.query('INSERT INTO fp_vault_ivs (vault_id, iv) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, envelope.iv]);
    requireValue(result.rowCount === 1, 409, 'envelope_reused');
    await database.query('UPDATE fp_vaults SET envelope = $2, revision = $3, updated_at = now() WHERE id = $1', [id, envelope, envelope.revision]);
    return { revision: envelope.revision };
  });
}
