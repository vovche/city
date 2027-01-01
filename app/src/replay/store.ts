// Clips in IndexedDB: the list apart from the data, so listing reads no recordings. Where the
// browser refuses storage or it is full, clips live in memory until the page is closed.
import { budgetOf, makeRoom } from './retention';
import type { ClipMeta } from './types';

export interface Backend {
  list(): Promise<ClipMeta[]>;
  read(id: string): Promise<Uint8Array | null>;
  put(meta: ClipMeta, data: Uint8Array): Promise<void>;
  setMeta(meta: ClipMeta): Promise<void>;
  remove(ids: readonly string[]): Promise<void>;
}

export function memoryBackend(): Backend {
  const metas = new Map<string, ClipMeta>();
  const datas = new Map<string, Uint8Array>();
  return {
    list: async () => [...metas.values()],
    read: async id => datas.get(id) ?? null,
    async put(meta, data) {
      metas.set(meta.id, meta);
      datas.set(meta.id, data);
    },
    async setMeta(meta) {
      metas.set(meta.id, meta);
    },
    async remove(ids) {
      for (const id of ids) {
        metas.delete(id);
        datas.delete(id);
      }
    },
  };
}

export const DB_NAME = 'bell.replays';
const DB_VERSION = 1;

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const committed = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
  });

export async function idbBackend(factory: IDBFactory, name = DB_NAME): Promise<Backend> {
  const opening = factory.open(name, DB_VERSION);
  opening.onupgradeneeded = () => {
    opening.result.createObjectStore('meta', { keyPath: 'id' });
    opening.result.createObjectStore('data');
  };
  const db = await done(opening);
  // Another tab with a newer release may want to upgrade: let it.
  db.onversionchange = () => db.close();
  const write = (): IDBTransaction => db.transaction(['meta', 'data'], 'readwrite');
  return {
    list: () => done(db.transaction('meta').objectStore('meta').getAll() as IDBRequest<ClipMeta[]>),
    async read(id) {
      const found = await done(db.transaction('data').objectStore('data').get(id));
      return found ? new Uint8Array(found as ArrayBuffer) : null;
    },
    async put(meta, data) {
      const tx = write();
      tx.objectStore('meta').put(meta);
      tx.objectStore('data').put(data.slice().buffer, meta.id);
      await committed(tx);
    },
    async setMeta(meta) {
      const tx = write();
      tx.objectStore('meta').put(meta);
      await committed(tx);
    },
    async remove(ids) {
      const tx = write();
      for (const id of ids) {
        tx.objectStore('meta').delete(id);
        tx.objectStore('data').delete(id);
      }
      await committed(tx);
    },
  };
}

export interface ReplayStore extends Backend {
  /** False: clips vanish with the page. */
  readonly persistent: boolean;
  /** Evicts as retention says; false when only starred clips are left and there is no room. */
  add(meta: ClipMeta, data: Uint8Array): Promise<boolean>;
}

export async function createReplayStore(
  open: () => Promise<Backend>,
  quota: () => Promise<number | undefined> = async () => undefined,
): Promise<ReplayStore> {
  let backend: Backend;
  let persistent = true;
  try {
    backend = await open();
    await backend.list();
  } catch (error) {
    console.warn(`replays: storage refused: ${String(error)}`);
    backend = memoryBackend();
    persistent = false;
  }
  const budget = budgetOf(await quota().catch(() => undefined));

  /** Moves what can still be read into memory, after the disk refused to take more. */
  const fallBack = async (): Promise<void> => {
    const memory = memoryBackend();
    for (const meta of await backend.list().catch(() => [])) {
      const data = await backend.read(meta.id).catch(() => null);
      if (data) await memory.put(meta, data);
    }
    backend = memory;
    persistent = false;
  };

  const add = async (meta: ClipMeta, data: Uint8Array): Promise<boolean> => {
    const room = makeRoom(await backend.list(), data.length, budget);
    if (!room.fits) return false;
    await backend.remove(room.evict);
    for (;;) {
      try {
        await backend.put(meta, data);
        return true;
      } catch (error) {
        const old = (await backend.list())
          .filter(known => !known.starred)
          .sort((a, b) => a.created - b.created)[0];
        if (old) await backend.remove([old.id]);
        else if (persistent) {
          console.warn(`replays: storage full: ${String(error)}`);
          await fallBack();
        } else return false;
      }
    }
  };

  return {
    get persistent() {
      return persistent;
    },
    add,
    list: () => backend.list(),
    read: id => backend.read(id),
    put: (meta, data) => backend.put(meta, data),
    setMeta: meta => backend.setMeta(meta),
    remove: ids => backend.remove(ids),
  };
}
