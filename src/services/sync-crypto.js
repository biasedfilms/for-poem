const codec = new TextEncoder();

export function encode64(bytes) {
  const parts = [];
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    parts.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
  }
  return btoa(parts.join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
}

export function decode64(value, min, max = min) {
  if (typeof value !== 'string' || value.length > Math.ceil(max * 4 / 3) || !/^[A-Za-z0-9_-]+$/u.test(value)) throw new Error('invalid_encoding');
  const bytes = Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (character) => character.charCodeAt(0));
  if (bytes.length < min || bytes.length > max || encode64(bytes) !== value) throw new Error('invalid_encoding');
  return bytes;
}

export function random64(length) {
  return encode64(crypto.getRandomValues(new Uint8Array(length)));
}

function importKey(bytes) {
  return crypto.subtle.importKey('raw', bytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function makeSyncIdentity() {
  const id = random64(16);
  const capability = random64(32);
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const recovery = ['FP1', id, capability, encode64(secret)].join('.');
  const key = await importKey(secret);
  secret.fill(0);
  return { id, capability, key, recovery };
}

export async function openSyncRecovery(recovery) {
  if (typeof recovery !== 'string' || recovery.length > 130) throw new Error('invalid_recovery');
  const [format, id, capability, encodedKey, extra] = recovery.trim().split('.');
  if (format !== 'FP1' || extra !== undefined) throw new Error('invalid_recovery');
  decode64(id, 16);
  decode64(capability, 32);
  const secret = decode64(encodedKey, 32);
  const key = await importKey(secret);
  secret.fill(0);
  return { id, capability, key };
}

function aad(id, revision) {
  return codec.encode(JSON.stringify(['for-poem-sync', 1, id, revision]));
}

export async function encryptSnapshot(snapshot, identity, revision) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const value = codec.encode(JSON.stringify(snapshot));
  if (value.byteLength + 16 > 256 * 1024) throw new Error('snapshot_too_large');
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(identity.id, revision) }, identity.key, value);
  return { schemaVersion: 1, algorithm: 'AES-GCM', iv: encode64(iv), ciphertext: encode64(new Uint8Array(ciphertext)), revision };
}

export async function decryptSnapshot(envelope, identity) {
  if (envelope?.schemaVersion !== 1 || envelope?.algorithm !== 'AES-GCM' || !Number.isSafeInteger(envelope.revision) || envelope.revision < 1 || envelope.revision >= 1000000) throw new Error('invalid_envelope');
  const iv = decode64(envelope.iv, 12);
  const data = decode64(envelope.ciphertext, 17, 256 * 1024);
  const value = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad(identity.id, envelope.revision) }, identity.key, data);
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(value));
}
