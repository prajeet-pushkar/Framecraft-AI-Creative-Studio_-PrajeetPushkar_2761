import type { StudioProject, UploadedAsset } from '../types/studio';

const DB_NAME = 'framecraft_studio_db';
const DB_VERSION = 1;
const PROJECTS_STORE = 'projects';
const UPLOADS_STORE = 'uploads';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
        db.createObjectStore(PROJECTS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(UPLOADS_STORE)) {
        db.createObjectStore(UPLOADS_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveProjectToDb(project: StudioProject): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROJECTS_STORE, 'readwrite');
      tx.objectStore(PROJECTS_STORE).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Could not persist project locally:', err);
  }
}

export async function loadProjectsFromDb(): Promise<StudioProject[]> {
  try {
    const db = await openDb();
    return await new Promise<StudioProject[]>((resolve, reject) => {
      const tx = db.transaction(PROJECTS_STORE, 'readonly');
      const req = tx.objectStore(PROJECTS_STORE).getAll();
      req.onsuccess = () => {
        const list = (req.result as StudioProject[]) ?? [];
        list.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function deleteProjectFromDb(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PROJECTS_STORE, 'readwrite');
      tx.objectStore(PROJECTS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Could not delete project locally:', err);
  }
}

export async function saveUploadToDb(asset: UploadedAsset): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(UPLOADS_STORE, 'readwrite');
      tx.objectStore(UPLOADS_STORE).put(asset);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Could not persist upload locally:', err);
  }
}

export async function loadUploadsFromDb(): Promise<UploadedAsset[]> {
  try {
    const db = await openDb();
    return await new Promise<UploadedAsset[]>((resolve, reject) => {
      const tx = db.transaction(UPLOADS_STORE, 'readonly');
      const req = tx.objectStore(UPLOADS_STORE).getAll();
      req.onsuccess = () => {
        const list = (req.result as UploadedAsset[]) ?? [];
        list.sort((a, b) => b.createdAt - a.createdAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function deleteUploadFromDb(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(UPLOADS_STORE, 'readwrite');
      tx.objectStore(UPLOADS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Could not delete upload locally:', err);
  }
}

export function readFileAsUploadedAsset(file: File): Promise<UploadedAsset> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        // Resize overly huge uploads above 1800px so canvas & Gemini Vision stay snappy
        const maxSide = 1800;
        let targetW = img.naturalWidth || 800;
        let targetH = img.naturalHeight || 800;
        let finalDataUrl = rawDataUrl;

        if (Math.max(targetW, targetH) > maxSide) {
          const ratio = maxSide / Math.max(targetW, targetH);
          targetW = Math.round(targetW * ratio);
          targetH = Math.round(targetH * ratio);
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, targetW, targetH);
            const preserveAlpha = file.type === 'image/png' || file.type === 'image/webp';
            finalDataUrl = canvas.toDataURL(
              preserveAlpha ? 'image/png' : 'image/jpeg',
              preserveAlpha ? undefined : 0.9
            );
          }
        }

        resolve({
          id: `upl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          dataUrl: finalDataUrl,
          mimeType: file.type || 'image/png',
          width: targetW,
          height: targetH,
          createdAt: Date.now(),
        });
      };
      img.onerror = () => reject(new Error('Could not decode uploaded image.'));
      img.src = rawDataUrl;
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}
