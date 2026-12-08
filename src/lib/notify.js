import { toast } from "../ui/toast.js";
import { pushSupported, syncPush } from "./push.js";

/*
  Avisos do app. As preferências ficam neste aparelho e no servidor (para o push chegar com o app fechado).
  Se o aparelho não suporta push, o app ainda avisa na tela enquanto está aberto, no máximo um aviso
  por publicação a cada 5 minutos, para curtir e descurtir sem parar não encher a tela.
*/

const KEY = "feed_notify_prefs";
const DEFAULTS = { likes: false, posts: false };
const COOLDOWN_MS = 5 * 60 * 1000;

let pushActive = false;
const lastShown = new Map();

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
    try { await Notification.requestPermission(); } catch { /* segue só com avisos na tela */ }
  }
  prefs[kind] = Boolean(enabled);
  savePrefs(prefs);
  let result = { active: false, reason: "unsupported" };
  try { result = await syncPush(userId, prefs); } catch { result = { active: false, reason: "server" }; }
  pushActive = result.active;
  return { prefs, result };
}

/** Aviso dentro do app (quando o push não está ativo). key evita repetir o mesmo aviso. */
export function notify(kind, title, body, key = `${kind}`) {
  if (pushActive || !getPrefs()[kind] || document.hidden) return;
  const now = Date.now();
  if (now - (lastShown.get(key) || 0) < COOLDOWN_MS) return;
  lastShown.set(key, now);
  toast(`${title}: ${body}`);
}

/** Aviso push que chegou com o app aberto: o service worker repassa e mostramos na tela. */
export function listenForPush() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("message", event => {
    if (event.data?.type === "push") toast(`${event.data.title}: ${event.data.body}`);
  });
}
