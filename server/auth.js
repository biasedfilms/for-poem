import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { promisify } from 'node:util';
import { inTransaction, lock } from './db.js';
import { canonical64, exactKeys, requireValue } from './validation.js';

const derive = promisify(scrypt);
const scryptOptions = Object.freeze({ N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 });
const authLock = 73011;
const roles = Object.freeze({ admin: 'fp-admin', recipient: 'fp-recipient' });
const life = Object.freeze({ admin: 4 * 3600, recipient: 30 * 86400 });
const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const digest = (value) => createHash('sha256').update(value).digest('hex');
const sign = (secret, value) => createHmac('sha256', secret).update(value).digest('base64url');
let activePasswordChecks = 0;

export async function makePasswordHash(password) {
  const salt = randomToken(16);
  const hash = await derive(password, Buffer.from(salt, 'base64url'), 32, scryptOptions);
  return ['scrypt-v1', salt, hash.toString('base64url')].join('.');
}

function passwordParts(verifier) {
  const [version, salt, result, extra] = (verifier ?? '').split('.');
  return version === 'scrypt-v1' && !extra && canonical64(salt, 16) && canonical64(result, 32) ? { salt, result } : null;
}

export function configuredAuth(config) {
  return Boolean(passwordParts(config.passwordHash) && canonical64(config.rateKey, 32));
}

async function verifyPassword(password, verifier) {
  const parts = passwordParts(verifier);
  requireValue(parts, 503, 'unavailable');
  requireValue(activePasswordChecks < 2, 429, 'rate_limited');
  activePasswordChecks++;
  try {
    const hash = await derive(password, Buffer.from(parts.salt, 'base64url'), 32, scryptOptions);
    return timingSafeEqual(hash, Buffer.from(parts.result, 'base64url'));
  } finally {
    activePasswordChecks--;
  }
}

function csrfToken(config, token, role) {
  return sign(config.rateKey, `csrf:${role}:${token}`);
}

function cookieName(config, role) {
  return config.insecureLocal ? roles[role] : `__Host-${roles[role]}`;
}

function sessionCookie(config, role, token, duration) {
  const secure = config.insecureLocal ? '' : '; Secure';
  return `${cookieName(config, role)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${duration}${secure}`;
}

function readCookie(config, request, role) {
  const name = `${cookieName(config, role)}=`;
  return (request.headers.get('cookie') ?? '').split(';').map((part) => part.trim()).find((part) => part.startsWith(name))?.slice(name.length);
}

async function newSession(database, config, role) {
  const token = randomToken();
  await database.query('DELETE FROM fp_sessions WHERE expires_at <= now()');
  const credentialVersion = role === 'admin' ? digest(config.passwordHash) : null;
  await database.query('INSERT INTO fp_sessions (token_hash, role, expires_at, credential_version) VALUES ($1, $2, now() + $3 * interval \'1 second\', $4)', [
    digest(token), role, life[role], credentialVersion,
  ]);
  return { cookie: sessionCookie(config, role, token, life[role]), csrf: csrfToken(config, token, role) };
}

export async function requireSession(database, config, request, role, mutation = false) {
  const token = readCookie(config, request, role);
  requireValue(canonical64(token, 32), 401, 'sign_in_required');
  const tokenHash = digest(token);
  const credentialVersion = role === 'admin' ? digest(config.passwordHash ?? '') : null;
  const session = await database.query(
    'SELECT 1 FROM fp_sessions WHERE token_hash = $1 AND role = $2 AND expires_at > now() AND credential_version IS NOT DISTINCT FROM $3',
    [tokenHash, role, credentialVersion],
  );
  requireValue(session.rowCount === 1, 401, 'sign_in_required');
  const csrf = csrfToken(config, token, role);
  if (mutation) {
    const incoming = request.headers.get('x-csrf-token');
    requireValue(canonical64(incoming, 32) && timingSafeEqual(Buffer.from(incoming), Buffer.from(csrf)), 403, 'csrf_denied');
  }
  return { csrf, tokenHash, role };
}

export async function logout(database, config, session) {
  await database.query('DELETE FROM fp_sessions WHERE token_hash = $1', [session.tokenHash]);
  return sessionCookie(config, session.role, '', 0);
}

async function countLimit(database, key, seconds, maximum) {
  const { rows } = await database.query(`
    INSERT INTO fp_rate_limits (key, count, expires_at) VALUES ($1, 1, now() + $2 * interval '1 second')
    ON CONFLICT (key) DO UPDATE
    SET count = CASE WHEN fp_rate_limits.expires_at <= now() THEN 1 ELSE fp_rate_limits.count + 1 END,
        expires_at = CASE WHEN fp_rate_limits.expires_at <= now() THEN excluded.expires_at ELSE fp_rate_limits.expires_at END
    WHERE fp_rate_limits.expires_at <= now() OR fp_rate_limits.count < $3
    RETURNING count
  `, [key, seconds, maximum]);
  requireValue(rows.length === 1, 429, 'rate_limited');
}

export async function rateLimit(pool, config, request, scope, maximum, global, seconds = 60) {
  const forwarded = request.headers.get('x-vercel-forwarded-for')?.trim();
  const caller = config.onVercel && forwarded && isIP(forwarded) ? forwarded : 'unknown';
  await inTransaction(pool, async (database) => {
    await countLimit(database, `global:${scope}`, seconds, global);
    await countLimit(database, `caller:${scope}:${sign(config.rateKey, caller)}`, seconds, maximum);
    await database.query('DELETE FROM fp_rate_limits WHERE key IN (SELECT key FROM fp_rate_limits WHERE expires_at <= now() LIMIT 24 FOR UPDATE SKIP LOCKED)');
  });
}

export async function login(pool, config, request, body) {
  requireValue(exactKeys(body, ['password']) && typeof body.password === 'string' && body.password.length > 0 && body.password.length <= 256);
  await rateLimit(pool, config, request, 'admin-login', 5, 18, 900);
  requireValue(await verifyPassword(body.password, config.passwordHash), 401, 'credentials_denied');
  return inTransaction(pool, async (database) => {
    await lock(database, authLock);
    await database.query(`DELETE FROM fp_sessions WHERE role = 'admin' AND token_hash NOT IN (
      SELECT token_hash FROM fp_sessions WHERE role = 'admin' ORDER BY expires_at DESC, token_hash LIMIT 7
    )`);
    return newSession(database, config, 'admin');
  });
}

export async function issueInvite(pool, config, request) {
  const token = randomToken();
  await inTransaction(pool, async (database) => {
    await lock(database, authLock);
    await requireSession(database, config, request, 'admin', true);
    await database.query('DELETE FROM fp_invites');
    await database.query(`INSERT INTO fp_invites (token_hash, expires_at) VALUES ($1, now() + interval '48 hours')`, [digest(token)]);
  });
  return token;
}

export async function redeemInvite(pool, config, request, body) {
  requireValue(exactKeys(body, ['invite']) && canonical64(body.invite, 32));
  await rateLimit(pool, config, request, 'invite-redeem', 8, 25, 900);
  return inTransaction(pool, async (database) => {
    await lock(database, authLock);
    const invite = await database.query('DELETE FROM fp_invites WHERE token_hash = $1 AND expires_at > now()', [digest(body.invite)]);
    requireValue(invite.rowCount === 1, 401, 'invite_denied');
    await database.query(`DELETE FROM fp_sessions WHERE role = 'recipient' AND token_hash NOT IN (
      SELECT token_hash FROM fp_sessions WHERE role = 'recipient' ORDER BY expires_at DESC, token_hash LIMIT 7
    )`);
    return newSession(database, config, 'recipient');
  });
}

export async function revokeRecipient(pool, config, request) {
  return inTransaction(pool, async (database) => {
    await lock(database, authLock);
    await requireSession(database, config, request, 'admin', true);
    await database.query('DELETE FROM fp_invites');
    await database.query("DELETE FROM fp_sessions WHERE role = 'recipient'");
    await database.query("DELETE FROM fp_push_subscriptions WHERE scope = 'recipient'");
  });
}

export async function withRecipientLock(pool, callback) {
  return inTransaction(pool, async (database) => {
    await lock(database, authLock);
    return callback(database);
  });
}

export function vaultCapability(request) {
  const value = (request.headers.get('authorization') ?? '').match(/^Bearer ([A-Za-z0-9_-]{43})$/u)?.[1];
  requireValue(canonical64(value, 32), 401, 'capability_required');
  return digest(value);
}
