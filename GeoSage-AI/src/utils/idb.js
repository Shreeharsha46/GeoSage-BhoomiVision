import { openDB } from 'idb';

const DB_NAME = 'geosage';
const DB_VERSION = 1;

let dbPromise = null;
function getDB() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('images')) db.createObjectStore('images');
        if (!db.objectStoreNames.contains('reports')) db.createObjectStore('reports', { keyPath: 'id' });
      },
    });
  }
  return dbPromise;
}

/* ---------- images (base64 strings) ---------- */
export async function putImage(key, base64) {
  const db = await getDB();
  await db.put('images', base64, key);
}
export async function getImage(key) {
  const db = await getDB();
  return db.get('images', key);
}
export async function deleteImage(key) {
  const db = await getDB();
  await db.delete('images', key);
}

/* ---------- reports (full pdf blobs) ---------- */
export async function putReport(report) {
  const db = await getDB();
  await db.put('reports', report);
}
export async function getReport(id) {
  const db = await getDB();
  return db.get('reports', id);
}
export async function getAllReports() {
  const db = await getDB();
  return db.getAll('reports');
}
export async function deleteReport(id) {
  const db = await getDB();
  await db.delete('reports', id);
}