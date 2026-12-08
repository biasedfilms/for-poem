import { randomBytes } from 'node:crypto';
import { generateVAPIDKeys } from 'web-push';
import { makePasswordHash } from './auth.js';

const action = process.argv[2];
if (action === 'creator') {
  const password = randomBytes(32).toString('base64url');
  process.stdout.write([
    `STUDIO_PASSWORD=${password}`,
    `ADMIN_PASSWORD_HASH=${await makePasswordHash(password)}`,
    `RATE_LIMIT_KEY=${randomBytes(32).toString('base64url')}`,
    '',
  ].join('\n'));
} else if (action === 'push') {
  const keys = generateVAPIDKeys();
  process.stdout.write(`VAPID_PUBLIC_KEY=${keys.publicKey}\nVAPID_PRIVATE_KEY=${keys.privateKey}\n`);
} else {
  process.stderr.write('Usage: node server/setup.js creator|push\n');
  process.exitCode = 2;
}
