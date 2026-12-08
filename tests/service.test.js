import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanContent, validateEnvelope } from '../server/validation.js';
import { encode64, encryptSnapshot, decryptSnapshot, makeSyncIdentity } from '../src/services/sync-crypto.js';
import { publicPushAddress, pushEndpoint } from '../server/push.js';
import { projectCheckpoint } from '../src/services/sync-checkpoints.js';
import { createSync } from '../src/services/sync.js';
import { publishableLocales } from '../src/services/content-format.js';

const draft = { type: 'letter', visibility: 'recipient', locales: { en: { title: 'Sample', blocks: [{ type: 'paragraph', text: 'Hello.' }] } } };

test('content accepts literal text, bounds structure and rejects unsafe links', () => {
  assert.deepEqual(cleanContent(draft), draft);
  const value = { ...draft, locales: { en: { title: 'Literal', blocks: [{ type: 'paragraph', text: '<literal>' }] } } };
  assert.equal(cleanContent(value).locales.en.blocks[0].text, '<literal>');
  value.locales.en.blocks = [{ type: 'link', label: 'Open', url: 'javascript:void(0)' }];
  assert.throws(() => cleanContent(value), { status: 400 });
  assert.throws(() => cleanContent({ ...draft, rawHTML: '<literal>' }), { status: 400 });
  assert.equal(publishableLocales(draft, 'id').title, 'Sample');
});

test('vault envelope uses a fresh IV and authenticates the vault and revision', async () => {
  const identity = await makeSyncIdentity();
  const snapshot = { preferences: { locale: 'id' } };
  const envelope = await encryptSnapshot(snapshot, identity, 1);
  const second = await encryptSnapshot(snapshot, identity, 1);
  assert.notEqual(envelope.iv, second.iv);
  assert.deepEqual(await decryptSnapshot(envelope, identity), snapshot);
  assert.throws(() => validateEnvelope({ ...envelope, iv: encode64(new Uint8Array(11)) }, 1), { status: 400 });
  assert.throws(() => validateEnvelope({ ...envelope, extra: 'unrecognized' }, 1), { status: 400 });
  assert.deepEqual(validateEnvelope(envelope, 1), envelope);
  await assert.rejects(decryptSnapshot({ ...envelope, revision: 2 }, identity));
  await assert.rejects(decryptSnapshot(envelope, { ...identity, id: (await makeSyncIdentity()).id }));
});

test('push only accepts supported service hosts and global resolved addresses', () => {
  assert.equal(pushEndpoint('https://fcm.googleapis.com/fcm/send/disposablefixture000000000').hostname, 'fcm.googleapis.com');
  assert.throws(() => pushEndpoint('https://example.test/fcm/send/disposablefixture000000000'), { status: 400 });
  assert.throws(() => pushEndpoint('https://fcm.googleapis.com/'), { status: 400 });
  assert.equal(publicPushAddress('127.0.0.1'), false);
  assert.equal(publicPushAddress('100.64.0.1'), false);
  assert.equal(publicPushAddress('169.254.169.254'), false);
  assert.equal(publicPushAddress('::1'), false);
  assert.equal(publicPushAddress('::ffff:127.0.0.1'), false);
  assert.equal(publicPushAddress('2606:4700:4700::1111'), true);
});


test('a device edit during sync reconciliation is preserved by the atomic write boundary', async () => {
  const identity = await makeSyncIdentity();
  const base = { schemaVersion: 1, preferences: { theme: 'blush' }, gameSaves: {}, unlocks: [] };
  const cloud = { ...base, preferences: { theme: 'tea' } };
  const envelope = await encryptSnapshot(cloud, identity, 2);
  const vault = { id: identity.id, capability: identity.capability, key: identity.key, enabled: true, revision: 1, base };
  let preferences = { theme: 'blush' };
  let reads = 0;
  const db = {
    get: async (store) => {
      if (store === 'syncLocal') return vault;
      if (store !== 'preferences') return undefined;
      reads++;
      if (reads === 3) preferences = { theme: 'garden' };
      return { ...preferences };
    },
    entries: async () => [],
    async compareAndCommit(changes) {
      for (const change of changes) {
        if (change.store === 'preferences') assert.deepEqual(change.expected, preferences);
      }
      preferences = changes.find((change) => change.store === 'preferences').value;
    },
  };
  const fetcher = async () => Response.json({ revision: 2, envelope });
  await assert.rejects(createSync(db, { fetcher }).sync(), { message: 'device_changed' });
  assert.deepEqual(preferences, { theme: 'garden' });
});


test('runner checkpoints preserve completed distance segments', () => {
  const checkpoint = projectCheckpoint('runner', { seed: 42, state: { distance: 17, laps: 3 } });
  assert.deepEqual(checkpoint, { seed: 42, state: { distance: 17, laps: 3 } });
});
