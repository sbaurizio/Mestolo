// Local storage in IndexedDB. Nothing here ever leaves the device.

const DB_NAME = 'mestolo';
// v2 adds 'dishes': per-dish links and photos saved from the edit screen.
const DB_VERSION = 2;
let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
      if (!db.objectStoreNames.contains('dishes')) db.createObjectStore('dishes', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('aborted'));
  });
}

function result(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllEntries() {
  const db = await open();
  return result(db.transaction('entries').objectStore('entries').getAll());
}

// Saves an entry together with its new photos in one transaction.
export async function addEntry(entry, photos) {
  const db = await open();
  const tx = db.transaction(['entries', 'photos'], 'readwrite');
  for (const p of photos) tx.objectStore('photos').put({ id: p.id, blob: p.blob });
  tx.objectStore('entries').put(entry);
  return done(tx);
}

export async function deleteEntry(entry) {
  const db = await open();
  const tx = db.transaction(['entries', 'photos'], 'readwrite');
  tx.objectStore('entries').delete(entry.id);
  for (const id of entry.photoIds || []) tx.objectStore('photos').delete(id);
  return done(tx);
}

export async function getAllDishMetas() {
  const db = await open();
  return result(db.transaction('dishes').objectStore('dishes').getAll());
}

// Applies an edit or a deletion in one transaction: changed entries, the dish meta,
// photos to add and photos to delete.
export async function saveDishChanges({ putEntries = [], deleteEntryIds = [], putMeta = null, deleteMetaKeys = [], addPhotos = [], deletePhotoIds = [] }) {
  const db = await open();
  const tx = db.transaction(['entries', 'photos', 'dishes'], 'readwrite');
  for (const p of addPhotos) tx.objectStore('photos').put({ id: p.id, blob: p.blob });
  for (const id of deletePhotoIds) tx.objectStore('photos').delete(id);
  for (const e of putEntries) tx.objectStore('entries').put(e);
  for (const id of deleteEntryIds) tx.objectStore('entries').delete(id);
  for (const key of deleteMetaKeys) tx.objectStore('dishes').delete(key);
  if (putMeta) tx.objectStore('dishes').put(putMeta);
  return done(tx);
}

export async function getPhoto(id) {
  const db = await open();
  const rec = await result(db.transaction('photos').objectStore('photos').get(id));
  return rec ? rec.blob : null;
}

export async function getAllPhotos() {
  const db = await open();
  return result(db.transaction('photos').objectStore('photos').getAll());
}

export async function importAll(entries, photos, metas = []) {
  const db = await open();
  const tx = db.transaction(['entries', 'photos', 'dishes'], 'readwrite');
  for (const p of photos) tx.objectStore('photos').put(p);
  for (const e of entries) tx.objectStore('entries').put(e);
  for (const m of metas) tx.objectStore('dishes').put(m);
  return done(tx);
}

export async function getSetting(key, fallback) {
  const db = await open();
  const v = await result(db.transaction('settings').objectStore('settings').get(key));
  return v === undefined ? fallback : v;
}

export async function setSetting(key, value) {
  const db = await open();
  const tx = db.transaction('settings', 'readwrite');
  tx.objectStore('settings').put(value, key);
  return done(tx);
}
