import { Slide } from '../types/presentation';

export interface StoredPresentation {
  updatedAt: number;
  slides: Slide[];
}

const DB_NAME = 'mishkipops_db';
const STORE_NAME = 'presentation';
const RECORD_KEY = 'current';
const LEGACY_LOCAL_KEY = 'mishkipops_presentation_v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadLocalPresentation(): Promise<StoredPresentation | null> {
  try {
    const db = await openDb();
    const record = await new Promise<StoredPresentation | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => resolve(req.result as StoredPresentation | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (record && Array.isArray(record.slides) && record.slides.length > 0) {
      return record;
    }
  } catch {
    // fallback to localStorage
  }

  try {
    const raw = localStorage.getItem(LEGACY_LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return { updatedAt: 1, slides: parsed as Slide[] };
      }
      if (parsed && Array.isArray(parsed.slides) && parsed.slides.length > 0) {
        return parsed as StoredPresentation;
      }
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export async function saveLocalPresentation(
  updatedAt: number,
  slides: Slide[]
): Promise<void> {
  const payload: StoredPresentation = { updatedAt, slides };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(payload, RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // fallback to localStorage if IndexedDB unavailable
  }

  try {
    localStorage.setItem(LEGACY_LOCAL_KEY, JSON.stringify(payload));
  } catch {
    // localStorage 5MB quota exceeded when storing large Base64 images; IndexedDB already saved it
  }
}

export async function fetchPublishedPresentation(): Promise<StoredPresentation | null> {
  for (const endpoint of ['/api/presentation', '/saved-slides.json']) {
    try {
      const res = await fetch(endpoint, { cache: 'no-store' });
      if (!res.ok) continue;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) continue;
      const data = (await res.json()) as Partial<StoredPresentation>;
      if (data && Array.isArray(data.slides) && data.slides.length > 0) {
        return {
          updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 1,
          slides: data.slides as Slide[],
        };
      }
    } catch {
      // try next endpoint
    }
  }
  return null;
}

export async function syncPresentationToServer(
  updatedAt: number,
  slides: Slide[]
): Promise<boolean> {
  try {
    const res = await fetch('/api/presentation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ updatedAt, slides }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
