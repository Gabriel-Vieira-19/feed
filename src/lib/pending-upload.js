// Guarda a captura ainda não publicada no IndexedDB, para sobreviver a recarga da página
// ou queda de internet. É só uma camada extra de recuperação: se falhar, o app segue normal.

const DB_NAME = "feed-festa-local";
const STORE_NAME = "pending-capture";
const RECORD_KEY = "current";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

function openDb() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB indisponível."));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Falha ao abrir armazenamento local."));
  });
}

async function withStore(mode, callback) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const store = tx.objectStore(STORE_NAME);
      tx.onerror = () => reject(tx.error || new Error("Falha no armazenamento local."));
      const request = callback(store);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Falha no armazenamento local."));
    });
  } finally {
    db.close();
  }
}

/** meta: { mediaType, durationMs, uploadGroupId, width, height } */
export async function savePendingCapture(file, meta = {}) {
  if (!file) return false;
  try {
    await withStore("readwrite", store => store.put({
      blob: file,
      name: file.name || `captura-${Date.now()}`,
      type: file.type || "application/octet-stream",
      meta,
      savedAt: Date.now(),
    }, RECORD_KEY));
    return true;
  } catch {
    return false;
  }
}

/** Devolve { file, meta } ou null. */
export async function loadPendingCapture() {
  try {
    const record = await withStore("readonly", store => store.get(RECORD_KEY));
    if (!record?.blob || !record?.savedAt) return null;
    if (Date.now() - Number(record.savedAt) > MAX_AGE_MS) {
      await clearPendingCapture();
      return null;
    }
    const file = new File([record.blob], record.name || "captura", {
      type: record.type || record.blob.type || "application/octet-stream",
      lastModified: Number(record.savedAt),
    });
    return { file, meta: record.meta || {} };
  } catch {
    return null;
  }
}

export async function clearPendingCapture() {
  try {
    await withStore("readwrite", store => store.delete(RECORD_KEY));
  } catch {
    // Camada extra de recuperação apenas.
  }
}

export async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist();
  } catch {
    // Não bloqueia o aplicativo caso o navegador negue persistência.
  }
}
