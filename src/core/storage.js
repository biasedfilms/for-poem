import { encodeStored, decodeStored } from './binary-storage.js';

export const stores = [
  'preferences','layout','pet','catalog','gameSaves','garden','room','privateNotes','privateJournal',
  'privateCalendar','virtualFiles','privateBlobs','gallery','drawings','music','focusSessions',
  'lettersLocal','publicContent','syncLocal'
];
function request(operation) {
  return new Promise((resolve, reject) => {
    operation.onsuccess = () => resolve(operation.result);
    operation.onerror = () => reject(operation.error);
  });
}
function completed(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Storage transaction aborted'));
    tx.onerror = () => reject(tx.error);
  });
}
export async function openStorage() {
  const memory = new Map(stores.map(name => [name, new Map()]));
  let connection;
  try {
    const operation = indexedDB.open('for-poem', 2);
    operation.onupgradeneeded = () => {
      for (const store of stores) if (!operation.result.objectStoreNames.contains(store)) operation.result.createObjectStore(store);
    };
    connection = await new Promise((resolve, reject) => {
      let abandoned=false;
      operation.onsuccess = () => {if(abandoned)operation.result.close();else resolve(operation.result);};
      operation.onerror = () => reject(operation.error);
      operation.onblocked = () => {abandoned=true;reject(new Error('Database upgrade blocked'));};
    });
    connection.onversionchange = () => connection.close();
  } catch {
    connection = undefined;
  }
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('for-poem-changes');
  const db = {
    persistent: Boolean(connection),
    async get(store, key) {
      const value = connection ? await request(connection.transaction(store).objectStore(store).get(key)) : structuredClone(memory.get(store).get(key));
      return decodeStored(value);
    },
    async set(store, key, value) {
      return db.commit([{ store, key, value }]);
    },
    async remove(store, key) {
      return db.commit([{ store, key, remove: true }]);
    },
    async entries(store) {
      if (!connection) return structuredClone([...memory.get(store)]).map(([key, value]) => [key, decodeStored(value)]);
      const source = connection.transaction(store).objectStore(store);
      const [keys, values] = await Promise.all([request(source.getAllKeys()), request(source.getAll())]);
      return keys.map((key, i) => [key, decodeStored(values[i])]);
    },
    async commit(changes) {
      if (!changes.length) return;
      const encoded = await Promise.all(changes.map(async change => ({ ...change, value: await encodeStored(change.value) })));
      if (connection) {
        const tx = connection.transaction([...new Set(changes.map(item => item.store))], 'readwrite');
        const done = completed(tx);
        try {
          for (const {store, key, value, remove} of encoded) {
            const target = tx.objectStore(store);
            if (remove) target.delete(key);
            else target.put(value, key);
          }
        } catch (error) {
          tx.abort();
          await done.catch(() => {});
          throw error;
        }
        await done;
      } else {
        const staged = structuredClone(encoded);
        for (const {store, key, value, remove} of staged) {
          if (remove) memory.get(store).delete(key);
          else memory.get(store).set(key, value);
        }
      }
      channel?.postMessage([...new Set(changes.map(item => item.store))]);
    },
    async updateStore(store, changes, validate) {
      const encoded = await Promise.all(changes.map(async change => ({ ...change, value: await encodeStored(change.value) })));
      if (!connection) {
        validate(await db.entries(store));
        await db.commit(changes.map(change => ({ ...change, store })));
        return;
      }
      const transaction = connection.transaction(store, 'readwrite');
      const done = completed(transaction);
      const source = transaction.objectStore(store);
      try {
        const [keys, values] = await Promise.all([request(source.getAllKeys()), request(source.getAll())]);
        validate(keys.map((key, index) => [key, decodeStored(values[index])]));
        for (const { key, value, remove } of encoded) {
          if (remove) source.delete(key);
          else source.put(value, key);
        }
      } catch (error) {
        try { transaction.abort(); } catch { /* The failed operation may already have aborted. */ }
        await done.catch(() => {});
        throw error;
      }
      await done;
      channel?.postMessage([store]);
    },
    async compareAndCommit(changes) {
      if (!connection) throw new Error('Persistent storage required');
      if (!changes.length) return;
      const encoded = await Promise.all(changes.map(async change => ({ ...change, value: await encodeStored(change.value) })));
      const tx = connection.transaction([...new Set(changes.map(item => item.store))], 'readwrite');
      const done = completed(tx);
      const serialize = value => JSON.stringify(value, (_key, item) => {
        if (typeof CryptoKey !== 'undefined' && item instanceof CryptoKey) {
          return { type:item.type, extractable:item.extractable, algorithm:item.algorithm, usages:item.usages };
        }
        return item;
      });
      try {
        const existing = await Promise.all(changes.map(({store,key}) => request(tx.objectStore(store).get(key))));
        if (changes.some(({expected},i) => serialize(expected)!==serialize(decodeStored(existing[i])))) throw new Error('device_changed');
        for (const {store,key,value,remove} of encoded) {
          const target=tx.objectStore(store);
          if(remove)target.delete(key);
          else target.put(value,key);
        }
      } catch (error) {
        try { tx.abort(); } catch { /* The transaction can already be aborted. */ }
        await done.catch(()=>{});
        throw error;
      }
      await done;
      channel?.postMessage([...new Set(changes.map(item=>item.store))]);
    },
    subscribe(handler) {
      channel?.addEventListener('message', handler);
      return () => channel?.removeEventListener('message', handler);
    },
    close() {
      connection?.close();
      channel?.close();
    }
  };
  return db;
}
