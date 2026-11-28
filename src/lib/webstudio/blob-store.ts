/**
 * Spark-friendly IndexedDB store for local large media blobs (e.g. uploaded videos
 * or high-res media > 380KB) paired with `idb://<blobId>` asset references.
 */

const DB_NAME = 'craftline-webstudio-blobs';
const STORE_NAME = 'blobs';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open asset store'));
  });
}

export async function putAssetBlob(blobId: string, blob: Blob): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(blob, blobId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save media blob'));
  });
}

export async function getAssetBlob(blobId: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(blobId);
      req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read media blob'));
    });
  } catch {
    return null;
  }
}

export async function deleteAssetBlob(blobId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(blobId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore cleanup failures
  }
}

export async function resolveAssetUrl(urlOrData: string): Promise<string> {
  if (!urlOrData.startsWith('idb://')) return urlOrData;
  const blobId = urlOrData.slice('idb://'.length);
  const blob = await getAssetBlob(blobId);
  if (!blob) return '';
  return URL.createObjectURL(blob);
}

/**
 * Downscales large uploaded bitmap images cleanly via HTMLCanvasElement so assets
 * persist smoothly inside Firestore Spark Plan without requiring Cloud Storage Blaze billing.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDimension = 1600,
  targetMaxBytes = 340_000
): Promise<{ dataUrl: string; width: number; height: number; mimeType: string }> {
  const originalUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid or corrupted image file.'));
      el.src = originalUrl;
    });

    let width = img.naturalWidth || 800;
    let height = img.naturalHeight || 600;
    const scale = Math.min(1, maxDimension / Math.max(width, height));
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to process image canvas.');
    ctx.drawImage(img, 0, 0, width, height);

    const preferPng = file.type === 'image/png' && file.size < 200_000;
    const mimeType = preferPng ? 'image/png' : 'image/webp';
    let quality = 0.86;
    let dataUrl = canvas.toDataURL(mimeType, quality);

    while (dataUrl.length > targetMaxBytes && quality > 0.35) {
      quality -= 0.12;
      dataUrl = canvas.toDataURL('image/webp', quality);
    }

    if (dataUrl.length > targetMaxBytes) {
      // Final smaller pass if still large
      canvas.width = Math.max(1, Math.round(width * 0.65));
      canvas.height = Math.max(1, Math.round(height * 0.65));
      const ctx2 = canvas.getContext('2d');
      if (ctx2) {
        ctx2.drawImage(img, 0, 0, canvas.width, canvas.height);
        dataUrl = canvas.toDataURL('image/webp', 0.72);
        width = canvas.width;
        height = canvas.height;
      }
    }

    return {
      dataUrl,
      width,
      height,
      mimeType: dataUrl.startsWith('data:image/png') ? 'image/png' : 'image/webp',
    };
  } finally {
    URL.revokeObjectURL(originalUrl);
  }
}
