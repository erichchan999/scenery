// A tiny key-value store in the browser's IndexedDB. Keeps the boards (see
// browserBoards.ts) and remembers the last one opened, to list it first.
//
// The kv* calls fail soft: if IndexedDB is unavailable, nothing is
// remembered. The *Strict calls say so instead, for the boards, where a lost
// write mustn't pass unnoticed. Writes resolve once they're committed.

// The app's old name, kept: renaming the database would lose every board kept in it.
const DB_NAME = "scene-cards";
const STORE = "kv";

let db: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (!db) {
    const opening = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => {
        const d = req.result;
        // Closed by the browser (site data cleared, say): open afresh next time.
        d.onclose = () => {
          if (db === opening) db = null;
        };
        resolve(d);
      };
      req.onerror = () => reject(req.error);
    });
    // A failure isn't kept: the next call tries again.
    opening.catch(() => {
      if (db === opening) db = null;
    });
    db = opening;
  }
  return db;
}

/** One transaction on the store. `run` makes the requests and hands its result to `done`; resolves once committed. */
function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore, done: (value: T) => void) => void): Promise<T> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new DOMException("This browser has no storage for websites.", "NotSupportedError"));
  }
  return open().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        let t: IDBTransaction;
        try {
          t = d.transaction(STORE, mode);
        } catch (e) {
          db = null;
          reject(e);
          return;
        }
        let result: T;
        run(t.objectStore(STORE), (value) => (result = value));
        t.oncomplete = () => resolve(result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error ?? new DOMException("The browser's storage didn't finish the change.", "AbortError"));
      }),
  );
}

export const kvGetStrict = <T>(key: string) =>
  transact<T | undefined>("readonly", (s, done) => {
    const r = s.get(key);
    r.onsuccess = () => done(r.result as T | undefined);
  });

export const kvSetStrict = (key: string, value: unknown) => transact<void>("readwrite", (s) => void s.put(value, key));

export const kvDeleteStrict = (key: string) => transact<void>("readwrite", (s) => void s.delete(key));

/**
 * Read, change and write one value in a single step, so two tabs can't
 * interleave. `change` returns the new value, or an Error to leave the
 * stored one as it is and fail with that error.
 */
export const kvUpdate = <T>(key: string, change: (old: T | undefined) => T | Error) =>
  transact<T | Error>("readwrite", (s, done) => {
    const r = s.get(key);
    r.onsuccess = () => {
      const value = change(r.result as T | undefined);
      if (!(value instanceof Error)) s.put(value, key);
      done(value);
    };
  }).then((value) => {
    if (value instanceof Error) throw value;
    return value;
  });

/** Every value whose key starts with `prefix`. */
export const kvList = <T>(prefix: string) =>
  transact<T[]>("readonly", (s, done) => {
    const r = s.getAll(IDBKeyRange.bound(prefix, `${prefix}￿`));
    r.onsuccess = () => done(r.result as T[]);
  });

export const kvGet = <T>(key: string) => kvGetStrict<T>(key).catch(() => undefined);
export const kvSet = (key: string, value: unknown) => kvSetStrict(key, value).catch(() => undefined);
export const kvDelete = (key: string) => kvDeleteStrict(key).catch(() => undefined);
