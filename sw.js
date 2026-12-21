// Retire l'ancien cache qui pouvait afficher une version périmée du site.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k.startsWith("budget-deux")).map(k => caches.delete(k)));
  await self.registration.unregister();
})()));
