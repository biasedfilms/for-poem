import { requestJSON } from './http.js';
import { decryptSnapshot, encryptSnapshot, makeSyncIdentity, openSyncRecovery } from './sync-crypto.js';
import { changesForSnapshot, collectSnapshot, mergeSnapshots, sameSnapshotValue, validateSnapshot } from './sync-snapshot.js';

const store = 'syncLocal';
const key = 'vault';
const mayRetry = (error) => error instanceof TypeError || [429, 503].includes(error?.status);
const legalChoice = (value) => value === 'device' || value === 'cloud';

export function createSync(db, { fetcher, onApplied = () => {}, onStatus = () => {} } = {}) {
  let ongoing = Promise.resolve();
  let requests;
  let pendingPair;
  let retryDelay = 30000;
  let nextAttempt = 0;

  function serialized(callback) {
    const run = () => globalThis.navigator?.locks?.request
      ? globalThis.navigator.locks.request('for-poem-sync', callback)
      : callback();
    const result = ongoing.then(run);
    ongoing = result.catch(() => {});
    return result;
  }

  function call(identity, method, options = {}) {
    const path = method === 'POST' ? '/api/sync/vault' : `/api/sync/vault/${identity.id}`;
    return requestJSON(path, { method, fetcher, capability: identity.capability, signal: requests?.signal, ...options });
  }

  async function fetchCloud(identity) {
    const value = await call(identity, 'GET');
    if (!Number.isInteger(value.revision) || value.revision !== value.envelope?.revision) throw new Error('invalid_envelope');
    return { snapshot: validateSnapshot(await decryptSnapshot(value.envelope, identity)), revision: value.revision };
  }

  async function apply(oldState, state, local, snapshot) {
    const changes = await changesForSnapshot(db, local, snapshot);
    if (!sameSnapshotValue(local, await collectSnapshot(db))) throw new Error('device_changed');
    const receipt = { store, key, value: state, expected: oldState };
    if (db.compareAndCommit) await db.compareAndCommit([...changes, receipt]);
    else await db.commit([...changes, receipt]);
    if (changes.length) onApplied(snapshot);
  }

  async function reconcile(state, cloud, prefer, oldState) {
    const local = await collectSnapshot(db);
    const previous = state.base;
    const merged = mergeSnapshots(local, cloud.snapshot, previous, prefer);
    if (merged.conflicts.length && !legalChoice(prefer)) {
      return { status: 'conflict', conflicts: merged.conflicts };
    }
    let version = cloud.revision;
    if (!sameSnapshotValue(merged.snapshot, cloud.snapshot)) {
      const body = await encryptSnapshot(validateSnapshot(merged.snapshot), state, cloud.revision + 1);
      ({ revision: version } = await call(state, 'PUT', { body, revision: cloud.revision }));
    }
    await apply(oldState, { ...state, base: merged.snapshot, revision: version, enabled: true }, local, merged.snapshot);
    return { status: 'synced', conflicts: [], revision: version };
  }

  function operation(callback) {
    return serialized(async () => {
      const controller = new AbortController();
      requests = controller;
      try {
        return await callback();
      } finally {
        if (requests === controller) requests = undefined;
      }
    });
  }

  const sync = {
    async status() {
      const state = await db.get(store, key);
      return { enabled: Boolean(state?.enabled), paired: Boolean(state?.id), revision: state?.revision ?? 0 };
    },

    enable() {
      return operation(async () => {
        if (!db.persistent || !globalThis.crypto?.subtle) throw new Error('sync_storage_unavailable');
        if ((await db.get(store, key))?.id) throw new Error('already_paired');
        const { recovery, ...identity } = await makeSyncIdentity();
        const snapshot = validateSnapshot(await collectSnapshot(db));
        const envelope = await encryptSnapshot(snapshot, identity, 1);
        const body = { id: identity.id, envelope };
        let created = false;
        try {
          try {
            await call(identity, 'POST', { body });
          } catch (error) {
            if (!(error instanceof TypeError) || requests?.signal.aborted) throw error;
            await call(identity, 'POST', { body });
          }
          created = true;
          await db.set(store, key, { ...identity, enabled: true, revision: 1, base: snapshot });
        } catch (error) {
          if (created) await call(identity, 'DELETE', { body: { confirm: true } }).catch(() => {});
          throw error;
        }
        nextAttempt = Date.now() + retryDelay;
        return recovery;
      });
    },

    pair(recovery) {
      return operation(async () => {
        if (!db.persistent || !globalThis.crypto?.subtle) throw new Error('sync_storage_unavailable');
        if ((await db.get(store, key))?.id) throw new Error('already_paired');
        pendingPair = undefined;
        const identity = await openSyncRecovery(recovery);
        const cloud = await fetchCloud(identity);
        const local = await collectSnapshot(db);
        const { conflicts } = mergeSnapshots(local, cloud.snapshot, null);
        const preview = {
          summary: Object.keys(cloud.snapshot).filter((field) => field !== 'schemaVersion'),
          conflicts,
        };
        pendingPair = { preview, identity, cloud, local };
        return preview;
      });
    },

    acceptPair(preview, { prefer } = {}) {
      return operation(async () => {
        if (!pendingPair || pendingPair.preview !== preview || (await db.get(store, key))?.id) throw new Error('pair_again');
        const pending = pendingPair;
        if (!sameSnapshotValue(pending.local, await collectSnapshot(db))) {
          pendingPair = undefined;
          throw new Error('device_changed');
        }
        const result = await reconcile({ ...pending.identity, enabled: true }, pending.cloud, prefer, undefined);
        if (result.status === 'synced') pendingPair = undefined;
        return result;
      });
    },

    sync({ prefer } = {}) {
      return operation(async () => {
        const state = await db.get(store, key);
        if (!state?.enabled) return { status: 'paused', conflicts: [] };
        const cloud = await fetchCloud(state);
        try {
          const result = await reconcile(state, cloud, prefer, state);
          nextAttempt = Date.now() + retryDelay;
          return result;
        } catch (error) {
          if (error?.code === 'revision_conflict') return { status: 'conflict', conflicts: ['vault'] };
          throw error;
        }
      });
    },

    disable() {
      requests?.abort();
      pendingPair = undefined;
      return serialized(async () => {
        const state = await db.get(store, key);
        if (state?.id) await db.set(store, key, { ...state, enabled: false });
      });
    },

    resume() {
      return serialized(async () => {
        const state = await db.get(store, key);
        if (!state?.id) throw new Error('not_paired');
        await db.set(store, key, { ...state, enabled: true });
        nextAttempt = 0;
      });
    },

    deleteRemote() {
      return operation(async () => {
        const state = await db.get(store, key);
        if (!state?.id) throw new Error('not_paired');
        try {
          await call(state, 'DELETE', { body: { confirm: true } });
        } catch (error) {
          if (error?.status !== 404) throw error;
        }
        await db.remove(store, key);
        pendingPair = undefined;
      });
    },

    watch() {
      if (typeof globalThis.addEventListener !== 'function') return () => {};
      let busy = false;
      let retry;
      const queue = () => {
        if (busy || Date.now() < nextAttempt || globalThis.navigator?.onLine === false || globalThis.document?.visibilityState === 'hidden') return;
        busy = true;
        clearTimeout(retry);
        sync.sync().then((result) => {
          retryDelay = 30000;
          onStatus(result);
        }).catch((error) => {
          if (error?.name === 'AbortError') return;
          if (mayRetry(error)) {
            retryDelay = Math.min(retryDelay * 2, 15 * 60000);
            nextAttempt = Date.now() + retryDelay;
            retry = setTimeout(queue, retryDelay + 20);
          }
          onStatus({ status: 'error', code: error?.code ?? error?.message });
        }).finally(() => { busy = false; });
      };
      const online = () => { nextAttempt = 0; queue(); };
      globalThis.addEventListener('online', online);
      globalThis.addEventListener('focus', queue);
      queue();
      return () => {
        clearTimeout(retry);
        globalThis.removeEventListener('online', online);
        globalThis.removeEventListener('focus', queue);
      };
    },
  };
  return sync;
}
