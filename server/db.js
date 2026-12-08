import pg from 'pg';

export function makePool(connectionString) {
  return new pg.Pool({
    connectionString,
    max: 3,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 4500,
    query_timeout: 6500,
    allowExitOnIdle: true,
  });
}

export async function inTransaction(pool, callback) {
  const database = await pool.connect();
  try {
    await database.query('BEGIN');
    await database.query("SET LOCAL statement_timeout = '4s'");
    const value = await callback(database);
    await database.query('COMMIT');
    return value;
  } catch (error) {
    await database.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    database.release();
  }
}

export function lock(database, group) {
  return database.query('SELECT pg_advisory_xact_lock($1)', [group]);
}
