import { toast } from "../ui/toast.js";

/*
  Avisos do app. As preferências ficam neste aparelho. Os avisos chegam enquanto o app está aberto
  (como um aviso na tela) ou em segundo plano (notificação do sistema). Com o app totalmente fechado
  não chega nada, porque isso exigiria um servidor de push.
*/

const KEY = "feed_notify_prefs";
const DEFAULTS = { likes: false, posts: false };

export function getPrefs() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { ...DEFAULTS }; }
}

function savePrefs(prefs) {
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* sem armazenamento */ }
}

export const systemSupported = () => "Notification" in window;
export const systemPermission = () => (systemSupported() ? Notification.permission : "unsupported");

let registration = null;
async function getRegistration() {
  if (registration) return registration;
  if (!("serviceWorker" in navigator)) return null;
  try {
    registration = await navigator.serviceWorker.register("/sw.js");
    return registration;
  } catch {
    return null;
  }
}

/** Liga ou desliga um tipo de aviso. Ao ligar, pede a permissão do sistema (precisa de um toque). */
export async function setPref(kind, enabled) {
  const prefs = getPrefs();
  if (enabled && systemSupported() && Notification.permission === "default") {
    try { await Notification.requestPermission(); } catch { /* segue só com avisos na tela */ }
  }
  if (enabled) getRegistration();
  prefs[kind] = Boolean(enabled);
  savePrefs(prefs);
  return prefs;
}

export async function notify(kind, title, body) {
  if (!getPrefs()[kind]) return;
  if (!document.hidden) {
    toast(`${title}: ${body}`);
    return;
  }
  if (systemPermission() !== "granted") return;
  const reg = await getRegistration();
  try {
    if (reg?.showNotification) await reg.showNotification(title, { body, icon: "/favicon.svg", tag: `feed-${kind}`, renotify: true });
    else new Notification(title, { body, icon: "/favicon.svg" });
  } catch { /* o sistema recusou */ }
}
