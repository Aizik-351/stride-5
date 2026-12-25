// Stride service worker: shows reminder notifications and opens the app when one is tapped.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  // The number on the app icon: sessions left today, sent with each daily reminder (0 clears it).
  const nav = self.navigator;
  const badge = typeof d.badge === 'number' && nav && nav.setAppBadge
    ? (d.badge > 0 ? nav.setAppBadge(d.badge) : nav.clearAppBadge()).catch(() => {}) : Promise.resolve();
  e.waitUntil(badge.then(() => self.registration.showNotification(d.title || 'Stride', {
    body: d.body || 'Time to study.',
    icon: '/icon-192.png',
    badge: '/badge-96.png',   // Android draws this one-colour from its see-through parts: a solid icon shows as a white square
    tag: d.tag || 'stride-daily',   // replaces the previous reminder instead of stacking
    renotify: true,
    requireInteraction: !!d.last,   // the day's last call stays until tapped
    data: { url: '/' },
  })));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if ('focus' in c) return c.focus();
    return self.clients.openWindow('/');
  }));
});

// A fetch handler keeps the app installable on Android.
self.addEventListener('fetch', () => {});
