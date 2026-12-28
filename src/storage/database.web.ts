import type { Collection, Database, Doc } from './types';

const COLLECTIONS: Collection[] = ['facilities', 'patients', 'cases', 'settings'];

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** The web version is for testing: records stay in this browser and are not encrypted. */
export async function openDatabase(): Promise<Database> {
  const open = indexedDB.open('portable-physician', 1);
  open.onupgradeneeded = () => COLLECTIONS.forEach((c) => open.result.createObjectStore(c, { keyPath: 'id' }));
  const db = await done(open);
  /** Resolves only when the change is committed, not merely accepted. */
  const write = (collection: Collection, change: (store: IDBObjectStore) => void) =>
    new Promise<void>((resolve, reject) => {
      const tx = db.transaction(collection, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
      change(tx.objectStore(collection));
    });
  return {
    encrypted: false,
    all: <T extends Doc>(collection: Collection) => done<T[]>(db.transaction(collection, 'readonly').objectStore(collection).getAll()),
    put: (collection, doc) => write(collection, (store) => store.put(doc)),
    remove: (collection, id) => write(collection, (store) => store.delete(id)),
  };
}
