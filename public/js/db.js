// Local storage in IndexedDB. Nothing here ever leaves the device.

const DB_NAME = 'mestolo';
const DB_VERSION = 1;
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

export async function getPhoto(id) {
  const db = await open();
  const rec = await result(db.transaction('photos').objectStore('photos').get(id));
  return rec ? rec.blob : null;
}

export async function getAllPhotos() {
  const db = await open();
  return result(db.transaction('photos').objectStore('photos').getAll());
}

export async function importAll(entries, photos) {
  const db = await open();
  const tx = db.transaction(['entries', 'photos'], 'readwrite');
  for (const p of photos) tx.objectStore('photos').put(p);
  for (const e of entries) tx.objectStore('entries').put(e);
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
