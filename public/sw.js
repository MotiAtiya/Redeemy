/* Shows reminders and opens the right item on tap. It deliberately caches nothing. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  // Safari shows a declarative message itself and opens its page on tap (server/reminderPush.ts)
  if (event.notification) return;
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { /* shown with the default title */ }
  // iOS withdraws the permission if a push does not show a notification
  event.waitUntil(
    self.registration.showNotification(data.title || 'Redeemy', {
      body: data.body || '',
      tag: data.tag,
      lang: data.lang,
      dir: data.lang === 'he' ? 'rtl' : 'ltr',
      icon: '/icon-192.png',
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin);
  const url = target.origin === self.location.origin ? target.href : self.location.origin;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        try {
          await client.focus();
          if (client.url !== url) await client.navigate(url);
          return;
        } catch { /* not controllable: open a new window instead */ }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
