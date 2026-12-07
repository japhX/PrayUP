/* Pray Up service worker: shows notifications and opens the feed when tapped.
   (No offline caching yet, so deploys are never stale.) */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function () { /* network as usual; lets browsers offer Install */ });

// Ready for server push later: the backend sends {title, body, url}
self.addEventListener('push', function (e) {
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.title || 'Time to pray', {
    body: d.body || '', icon: '/icons/icon-192.png', data: { url: d.url || '/feed' }
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || '/feed';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if ('focus' in list[i]) { if (list[i].navigate) list[i].navigate(url); return list[i].focus(); } }
    return self.clients.openWindow(url);
  }));
});
