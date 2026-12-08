// Service worker: recebe os avisos push e abre o app ao tocar neles.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

// Sem cache: só existe porque alguns navegadores exigem um "fetch" para oferecer a instalação do app.
self.addEventListener("fetch", () => {});

self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "Novidade na festa", body: event.data?.text() || "" }; }
  const title = data.title || "Novidade na festa";
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // App aberto e à vista: mostra o aviso dentro do app, sem notificação do sistema por cima.
    const visible = clients.find(client => client.visibilityState === "visible");
    if (visible) {
      visible.postMessage({ type: "push", title, body: data.body || "" });
      return;
    }
    await self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.tag || "feed",
      renotify: true,
      data: { url: data.url || "/" },
    });
  })());
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = event.notification.data?.url || "/";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const client of list) if ("focus" in client) return client.focus();
    return self.clients.openWindow(url);
  }));
});
