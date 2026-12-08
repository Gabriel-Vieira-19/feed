/*
  Rascunhos: fotos e colagens guardadas só neste aparelho (IndexedDB), ligadas ao "Meus cliques".
  Servem para usar depois em colagens ou publicar quando quiser. Nada disso vai para o feed ou o Drive
  até a pessoa tocar em Publicar.
*/

const DB_NAME = "feed-festa-rascunhos";
const STORE = "drafts";
const MAX_ITEMS = 60;

function openDb() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("Armazenamento local indisponível."));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Falha ao abrir o armazenamento local."));
  });
}

async function run(mode, fn) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const store = tx.objectStore(STORE);
      let result;
      const request = fn(store);
      if (request) request.onsuccess = () => { result = request.result; };
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error || new Error("Falha no armazenamento local."));
      tx.onabort = () => reject(tx.error || new Error("Armazenamento local cheio ou indisponível."));
    });
  } finally {
    db.close();
  }
}

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

/** kind: "foto" | "colagem" | "boomerang". Devolve o rascunho salvo ou null se o aparelho não deixou. */
export async function saveDraft(blob, { kind = "foto", width = null, height = null, durationMs = null } = {}) {
  try {
    const draft = { id: newId(), blob, kind, width, height, durationMs, createdAt: Date.now() };
    await run("readwrite", store => store.put(draft));
    pruneDrafts().catch(() => {});
    return draft;
  } catch (error) {
    console.warn("Rascunho não salvo:", error);
    return null;
  }
}

export async function listDrafts() {
  try {
    const all = (await run("readonly", store => store.getAll())) || [];
    return all.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function deleteDraft(id) {
  try { await run("readwrite", store => store.delete(id)); } catch { /* nada a apagar */ }
}

async function pruneDrafts() {
  const all = await listDrafts();
  for (const old of all.slice(MAX_ITEMS)) await deleteDraft(old.id);
}
