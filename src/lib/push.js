import { getSupabase } from "./supabase.js";

/*
  Notificações push de verdade: chegam com o app fechado.
  O aparelho se inscreve (Push API) e a inscrição vai para a tabela push_subscriptions, com as
  preferências de cada pessoa. Quem envia é a função push-notify, chamada pelo banco.
*/

// Chave pública (pode ficar no código; a privada fica só no banco).
const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY || "BLXnhQrYtdqCR3JUdIktc9xH_nUTPeV_JrVvCHDj0b5cMPkqAZt2kNVsEVBnX-VW1zSTp-svmgL-KvzTqxwmrUM";

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;

function keyToBytes(base64url) {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, char => char.charCodeAt(0));
}

async function registration() {
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

export async function currentSubscription() {
  if (!pushSupported()) return null;
  try {
    const reg = await registration();
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

/** Sincroniza as preferências com o servidor. Liga ou desliga a inscrição conforme precisar. */
export async function syncPush(userId, prefs) {
  if (!pushSupported()) return { active: false, reason: "unsupported" };
  const wants = Boolean(prefs.likes || prefs.posts);
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();

  if (!wants) {
    if (sub) {
      await getSupabase().from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
      await sub.unsubscribe().catch(() => {});
    }
    return { active: false, reason: "off" };
  }

  if (Notification.permission !== "granted") return { active: false, reason: Notification.permission === "denied" ? "denied" : "default" };
  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(VAPID_PUBLIC_KEY) });
    } catch {
      return { active: false, reason: "subscribe-failed" };
    }
  }
  const json = sub.toJSON();
  const { error } = await getSupabase().from("push_subscriptions").upsert({
    endpoint: sub.endpoint,
    user_id: userId,
    p256dh: json.keys.p256dh,
    auth: json.keys.auth,
    likes: Boolean(prefs.likes),
    posts: Boolean(prefs.posts),
    updated_at: new Date().toISOString(),
  }, { onConflict: "endpoint" });
  if (error) return { active: false, reason: "server" };
  return { active: true, reason: "ok" };
}
