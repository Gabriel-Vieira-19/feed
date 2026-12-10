// Service worker: recebe os avisos push e abre o app na aba certa ao tocar neles.
// (O "fetch" abaixo não guarda nada em cache: alguns navegadores só oferecem "adicionar à tela inicial" com ele.)
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

// Safari/iPhone exige uma notificação visível para TODO push, mesmo com o app aberto: sem isso cancela os avisos.
// Nos outros navegadores, com o app à vista, não mostramos nada por cima do app.
const ua = self.navigator?.userAgent || "";
const alwaysShow = /AppleWebKit/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg\/|Android/.test(ua);

const kindOf = tag => (String(tag || "").startsWith("likes") ? "likes" : "posts");

self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "Novidade na festa", body: event.data?.text() || "" }; }
  const title = data.title || "Novidade na festa";
  const kind = kindOf(data.tag);
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // O app aberto só atualiza o feed e a bolinha das curtidas, sem nada na tela.
    for (const client of clients) client.postMessage({ type: "push", kind });
    const visible = clients.some(client => client.visibilityState === "visible");
    if (visible && !alwaysShow) return;
    await self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.tag || "posts",
      renotify: true,
      data: { kind },
    });
  })());
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const tab = event.notification.data?.kind === "likes" || String(event.notification.tag || "").startsWith("likes") ? "mine" : "feed";
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of list) {
      if ("focus" in client) {
        await client.focus();
        client.postMessage({ type: "open-tab", tab });
        return;
      }
    }
    await self.clients.openWindow(`/?tab=${tab}`);
  })());
});
