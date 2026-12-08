import { readFile } from 'node:fs/promises';
import { makePool } from './db.js';

if (!process.env.DATABASE_URL) {
  process.stderr.write('Set DATABASE_URL for the intended database before running migrations.\n');
  process.exitCode = 2;
} else {
  const pool = makePool(process.env.DATABASE_URL);
  try {
    const statement = await readFile(new URL('../migrations/001_services.sql', import.meta.url), 'utf8');
    await pool.query(statement);
    process.stdout.write('Service schema applied.\n');
  } catch {
    process.stderr.write('Service migration failed. Check the database connection and migration privileges.\n');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
