import { environmentConfig, makeApp } from '../server/app.js';
import { makePool } from '../server/db.js';
import { nodeAdapter } from '../server/node-adapter.js';

const pool = process.env.DATABASE_URL ? makePool(process.env.DATABASE_URL) : null;
if (pool) pool.on('error', () => { /* The next request retries the connection. */ });

export default nodeAdapter(makeApp(pool, environmentConfig()));
