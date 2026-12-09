// HMS Mobile Service Worker for Background System Push Notifications
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Background Push Event (Triggers even if Chrome is closed or Doctor is in WhatsApp/TikTok/Facebook)
self.addEventListener('push', (event) => {
  let data = {
    title: '🔔 New Patient Assigned',
    body: 'A patient was checked into your queue by Reception.'
  };

  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.body || 'A new patient is waiting in your queue.',
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    vibrate: [300, 100, 300, 100, 300],
    tag: `hms-push-${Date.now()}`,
    renotify: true,
    requireInteraction: true,
    data: data
  };

  event.waitUntil(self.registration.showNotification(data.title || '🔔 New Patient Assigned', options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes('/doctor') && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow('/doctor');
      }
    })
  );
});
