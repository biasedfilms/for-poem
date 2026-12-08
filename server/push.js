import { BlockList, isIP } from 'node:net';
import { Resolver } from 'node:dns/promises';
import { Agent } from 'node:https';
import { sendNotification } from 'web-push';
import { digest, rateLimit, requireSession, withRecipientLock } from './auth.js';
import { inTransaction, lock } from './db.js';
import { canonical64, exactKeys, requireValue, visibilityValues } from './validation.js';

const pushHosts = Object.freeze({
  'fcm.googleapis.com': /^\/fcm\/send\/[\w:.-]{20,512}$/u,
  'updates.push.services.mozilla.com': /^\/wpush\/v[12]\/[\w.-]{20,512}$/u,
  'web.push.apple.com': /^[\/\w.-]{21,700}$/u,
});
const restricted = new BlockList();
for (const [address, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
]) restricted.addSubnet(address, bits, 'ipv4');
for (const [address, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) restricted.addSubnet(address, bits, 'ipv6');

export function pushEndpoint(value) {
  requireValue(typeof value === 'string' && value.length <= 768);
  let url;
  try {
    url = new URL(value);
  } catch {
    requireValue(false);
  }
  requireValue(url.protocol === 'https:' && !url.port && !url.username && !url.password && !url.search && !url.hash
    && Object.hasOwn(pushHosts, url.hostname) && pushHosts[url.hostname].test(url.pathname) && url.href === value);
  return url;
}

export function publicPushAddress(address) {
  const family = isIP(address);
  if (family === 4) return !restricted.check(address, 'ipv4');
  return family === 6 && /^[23][0-9a-f]{3}:/iu.test(address) && !restricted.check(address, 'ipv6');
}

export function pushAvailable(config) {
  return Boolean(config.vapid && canonical64(config.vapid.publicKey, 65) && canonical64(config.vapid.privateKey, 32)
    && /^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/u.test(config.vapid.subject));
}

function validateSubscription(value) {
  requireValue(exactKeys(value, ['endpoint', 'keys'], ['expirationTime'])
    && exactKeys(value.keys, ['p256dh', 'auth']) && canonical64(value.keys.p256dh, 65) && canonical64(value.keys.auth, 16));
  requireValue(Buffer.from(value.keys.p256dh, 'base64url')[0] === 4);
  return { endpoint: pushEndpoint(value.endpoint).href, ...value.keys };
}

export async function subscribePush(pool, config, request, body) {
  requireValue(pushAvailable(config), 503, 'push_unavailable');
  requireValue(exactKeys(body, ['scope', 'subscription', 'capability']) && visibilityValues.includes(body.scope)
    && canonical64(body.capability, 32));
  const { endpoint, p256dh, auth } = validateSubscription(body.subscription);
  await rateLimit(pool, config, request, 'push-subscribe', 8, 32, 900);
  const run = body.scope === 'recipient' ? (callback) => withRecipientLock(pool, callback) : (callback) => inTransaction(pool, callback);
  await run(async (database) => {
    const session = body.scope === 'recipient' ? await requireSession(database, config, request, 'recipient', true) : null;
    await lock(database, 73014);
    await database.query('DELETE FROM fp_push_subscriptions WHERE expires_at <= now()');
    const capability = digest(body.capability);
    const existing = await database.query('SELECT capability_hash, scope FROM fp_push_subscriptions WHERE endpoint = $1', [endpoint]);
    if (existing.rowCount) requireValue(existing.rows[0].capability_hash === capability, 409, 'subscription_exists');
    const { rows: [counts] } = await database.query('SELECT count(*)::int AS total FROM fp_push_subscriptions WHERE scope = $1', [body.scope]);
    requireValue(existing.rows[0]?.scope === body.scope || counts.total < 20, 409, 'subscription_limit');
    await database.query(`
      INSERT INTO fp_push_subscriptions (endpoint, scope, p256dh, auth, capability_hash, session_hash, expires_at)
      VALUES ($1, $2, $3, $4, $5, $6, now() + interval '90 days')
      ON CONFLICT (endpoint) DO UPDATE SET scope = excluded.scope, p256dh = excluded.p256dh,
        auth = excluded.auth, session_hash = excluded.session_hash, expires_at = excluded.expires_at
    `, [endpoint, body.scope, p256dh, auth, capability, session?.tokenHash ?? null]);
  });
}

export async function unsubscribePush(database, config, request, body) {
  requireValue(exactKeys(body, ['endpoint', 'capability']) && canonical64(body.capability, 32));
  await rateLimit(database, config, request, 'push-unsubscribe', 8, 32, 900);
  const endpoint = pushEndpoint(body.endpoint).href;
  await database.query('DELETE FROM fp_push_subscriptions WHERE endpoint = $1 AND capability_hash = $2', [endpoint, digest(body.capability)]);
}

async function deliver(subscription, config) {
  const { hostname, href } = pushEndpoint(subscription.endpoint);
  const resolver = new Resolver({ timeout: 1500, tries: 1 });
  const resolved = await Promise.allSettled([resolver.resolve4(hostname), resolver.resolve6(hostname)]);
  const addresses = resolved.flatMap((answer) => answer.status === 'fulfilled' ? answer.value : []);
  requireValue(addresses.length > 0 && addresses.every(publicPushAddress), 503, 'push_unavailable');
  const address = addresses[0];
  const family = isIP(address);
  const agent = new Agent({
    lookup(expected, options, callback) {
      if (expected !== hostname) {
        callback(new Error('unexpected_push_host'));
        return;
      }
      if (options.all) {
        callback(null, [{ address, family }]);
      } else {
        callback(null, address, family);
      }
    },
  });
  const deadline = setTimeout(() => agent.destroy(), 3500);
  try {
    return await sendNotification({
      endpoint: href,
      keys: { p256dh: subscription.p256dh, auth: subscription.auth },
    }, JSON.stringify({ tag: 'for-poem-gift', path: '/' }), {
      vapidDetails: config.vapid, agent, TTL: 3600, timeout: 2500, urgency: 'low',
    });
  } finally {
    clearTimeout(deadline);
    agent.destroy();
  }
}

export async function sendPush(pool, config, request, body, sender = deliver) {
  requireValue(pushAvailable(config), 503, 'push_unavailable');
  requireValue(exactKeys(body, ['id', 'revision', 'confirm']) && body.confirm === true
    && typeof body.id === 'string' && canonical64(body.id, 16) && Number.isInteger(body.revision));
  await rateLimit(pool, config, request, 'push-send', 3, 8, 3600);
  const recipients = await inTransaction(pool, async (database) => {
    await requireSession(database, config, request, 'admin', true);
    const { rows } = await database.query(`
      SELECT published_visibility FROM fp_content
      WHERE id = $1 AND published_revision = $2 AND state = 'published'
    `, [body.id, body.revision]);
    requireValue(rows.length, 404, 'not_found');
    const result = await database.query('INSERT INTO fp_push_sends (content_id, revision) VALUES ($1, $2) ON CONFLICT DO NOTHING', [body.id, body.revision]);
    requireValue(result.rowCount === 1, 409, 'already_sent');
    const subscriptions = await database.query(`
      SELECT p.endpoint, p.p256dh, p.auth FROM fp_push_subscriptions p
      LEFT JOIN fp_sessions s ON s.token_hash = p.session_hash
      WHERE p.scope = $1 AND p.expires_at > now() AND (p.scope = 'public' OR (s.role = 'recipient' AND s.expires_at > now()))
      ORDER BY p.created_at LIMIT 20
    `, [rows[0].published_visibility]);
    return subscriptions.rows;
  });
  await Promise.allSettled(recipients.map(async (subscription) => {
    try {
      await sender(subscription, config);
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        await pool.query('DELETE FROM fp_push_subscriptions WHERE endpoint = $1 AND p256dh = $2 AND auth = $3', [subscription.endpoint, subscription.p256dh, subscription.auth]);
      }
    }
  }));
  return { attempted: true };
}
