import { pushSupported, syncPush } from "./push.js";

/*
  Avisos do app. As preferências ficam neste aparelho e no servidor.
  Os avisos aparecem FORA do app, como notificação do celular (push). Dentro do app não aparece aviso nenhum:
  só uma bolinha em "Meus cliques" quando chegam curtidas novas (feita em main.js).
*/

const KEY = "feed_notify_prefs";
const DEFAULTS = { likes: false, posts: false };

let pushActive = false;

export function getPrefs() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { ...DEFAULTS }; }
}

function savePrefs(prefs) {
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* sem armazenamento */ }
}

export const systemSupported = () => "Notification" in window;
export const systemPermission = () => (systemSupported() ? Notification.permission : "unsupported");
export const isPushActive = () => pushActive;

/** Reenvia a inscrição ao servidor (mantém o push em dia). Chamar ao abrir o app. */
export async function refreshPush(userId) {
  const prefs = getPrefs();
  if (!pushSupported() || !(prefs.likes || prefs.posts) || systemPermission() !== "granted") { pushActive = false; return; }
  try { pushActive = (await syncPush(userId, prefs)).active; } catch { pushActive = false; }
}

/** Liga ou desliga um tipo de aviso. Ao ligar, pede a permissão do sistema (precisa de um toque). */
export async function setPref(kind, enabled, userId) {
  const prefs = getPrefs();
  if (enabled && systemSupported() && Notification.permission === "default") {
    try { await Notification.requestPermission(); } catch { /* sem permissão: o aviso fica só na bolinha */ }
  }
  prefs[kind] = Boolean(enabled);
  savePrefs(prefs);
  let result = { active: false, reason: "unsupported" };
  try { result = await syncPush(userId, prefs); } catch { result = { active: false, reason: "server" }; }
  pushActive = result.active;
  return { prefs, result };
}

/**
 * Recados do service worker, sem nada na tela:
 *   { type: "push", kind }       chegou um aviso (o app só atualiza o feed e a bolinha)
 *   { type: "open-tab", tab }    a pessoa tocou no aviso do celular (abre a aba certa)
 */
export function listenForPush({ onPush = () => {}, onOpenTab = () => {} } = {}) {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("message", event => {
    const data = event.data || {};
    if (data.type === "push") onPush(data.kind);
    else if (data.type === "open-tab") onOpenTab(data.tab);
  });
}

/** Tira da bandeja do celular os avisos já vistos: "likes" ou "posts". */
export async function clearNotifications(kind) {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    const list = (await registration?.getNotifications?.()) || [];
    for (const item of list) {
      const tag = String(item.tag || "");
      if ((kind === "likes" && tag.startsWith("likes")) || (kind === "posts" && tag === "posts")) item.close();
    }
  } catch { /* sem acesso às notificações */ }
}
