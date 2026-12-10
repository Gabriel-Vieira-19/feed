/*
  Atualização do app (inclusive o instalado na tela inicial).
  Cada build grava o seu identificador dentro do código (__BUILD_ID__) e em /version.json (veja vite.config.js).
  O app compara os dois: se forem diferentes, saiu versão nova. A conferência acontece quando o app abre, quando
  volta para a frente, quando a internet volta e a cada minuto. Parado (sem câmera nem janela aberta), ele
  se atualiza sozinho; ocupado, só acende o aviso no botão de atualizar, que força a versão nova com um toque.
*/

/* global __BUILD_ID__ */
export const BUILD_ID = typeof __BUILD_ID__ === "string" ? __BUILD_ID__ : "dev";

const JUST_KEY = "feed_just_updated";
const AUTO_KEY = "feed_auto_update_at";

const listeners = new Set();
let available = false;
let checking = null;

function setAvailable(value) {
  if (available === value) return;
  available = value;
  for (const listener of listeners) listener(available);
}

export const updateAvailable = () => available;

/** Chama fn(true/false) agora e sempre que "tem versão nova" mudar. Devolve a função que cancela. */
export function onUpdateAvailable(fn) {
  listeners.add(fn);
  fn(available);
  return () => listeners.delete(fn);
}

const store = {
  get: (area, key) => { try { return window[area].getItem(key); } catch { return null; } },
  set: (area, key, value) => { try { window[area].setItem(key, value); } catch { /* sem armazenamento */ } },
  remove: (area, key) => { try { window[area].removeItem(key); } catch { /* sem armazenamento */ } },
};

async function fetchLatestBuild() {
  const response = await fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`version ${response.status}`);
  const data = await response.json();
  return String(data?.build || "");
}

/** Pergunta ao servidor qual é a versão mais nova. Devolve { ok, available, latest }; ok = false quando não deu para conferir. */
export function checkForUpdate() {
  if (BUILD_ID === "dev") return Promise.resolve({ ok: true, available: false, latest: "dev" });
  if (checking) return checking;
  checking = fetchLatestBuild()
    .then(latest => {
      const isNew = Boolean(latest) && latest !== BUILD_ID;
      setAvailable(isNew);
      return { ok: true, available: isNew, latest };
    })
    .catch(() => ({ ok: false, available, latest: "" }))
    .finally(() => { checking = null; });
  return checking;
}

const withTimeout = (promise, ms) => Promise.race([promise, new Promise(resolve => setTimeout(resolve, ms))]);

/**
 * Força a versão mais nova: confere o service worker, apaga caches e rebaixa a página antes de recarregar.
 * Devolve false (sem recarregar) se não houver como falar com o servidor, para não cair numa tela de "sem internet".
 */
export async function applyUpdate() {
  if (!navigator.onLine) return false;
  try {
    const response = await fetch("/", { cache: "reload" });
    if (!response.ok) return false;
    await fetch(`/version.json?t=${Date.now()}`, { cache: "reload" }).catch(() => {});
  } catch {
    return false;
  }
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) await withTimeout(registration.update(), 2000);
  } catch { /* o service worker não atrapalha a atualização */ }
  try {
    if (window.caches) for (const key of await caches.keys()) await caches.delete(key);
  } catch { /* sem cache para limpar */ }
  store.set("sessionStorage", JUST_KEY, BUILD_ID);
  location.reload();
  return true;
}

/** Depois de recarregar por causa de uma atualização: devolve "updated" (versão mudou), "same" ou null (não foi atualização). */
export function consumeUpdateResult() {
  const before = store.get("sessionStorage", JUST_KEY);
  if (before === null) return null;
  store.remove("sessionStorage", JUST_KEY);
  return before === BUILD_ID ? "same" : "updated";
}

/**
 * Fica de olho em versões novas. busy() diz se a pessoa está no meio de algo (câmera, janela, colagem):
 * nesse caso não recarrega sozinho. Um limite evita recarregar em laço se o servidor ainda estiver entregando a versão antiga.
 */
export function watchForUpdates({ busy = () => false, every = 60_000 } = {}) {
  if (BUILD_ID === "dev") return;
  const check = async () => {
    if (document.hidden) return;
    const result = await checkForUpdate();
    if (!result.available || busy()) return;
    const last = Number(store.get("sessionStorage", AUTO_KEY) || 0);
    if (Date.now() - last < 90_000) return;
    store.set("sessionStorage", AUTO_KEY, String(Date.now()));
    applyUpdate();
  };
  setInterval(check, every);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
  window.addEventListener("pageshow", check);
  window.addEventListener("focus", check);
  window.addEventListener("online", check);
  setTimeout(check, 3000);
}
