/* Shoot Day service worker: the app opens with no signal, map tiles are served cache-first. */
var VERSION = 'v11';                /* bump this whenever the app files change */
var SHELL = 'shell-' + VERSION;
var VIEWED = 'tiles-viewed';       /* tiles seen while browsing the map, capped */
var SAVED = 'tiles-saved';         /* tiles from "Download this area for offline", kept until removed */
var VIEWED_CAP = 3000, TRIM_TO = 2500;   /* about 50 MB of satellite tiles */
var ASSETS = ['./', 'index.html', 'manifest.webmanifest',
  'fonts/jost.woff2', 'fonts/newsreader.woff2', 'fonts/newsreader-italic.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/crest.jpg'];
var TILE_HOSTS = ['server.arcgisonline.com', 'services.arcgisonline.com', 'tile.openstreetmap.org'];
var puts = 0;

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(SHELL).then(function (c) {
    /* cache: 'reload' skips the browser's own HTTP cache so a new version is really new */
    return c.addAll(ASSETS.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (k) {
      if (k.indexOf('shell-') === 0 && k !== SHELL) return caches.delete(k);
    }));
  }).then(function () { return self.clients.claim(); }));
});

/* Keep the browsing cache to a sensible size. Keys come back oldest first. */
function trim() {
  return caches.open(VIEWED).then(function (c) {
    return c.keys().then(function (keys) {
      if (keys.length <= VIEWED_CAP) return;
      return Promise.all(keys.slice(0, keys.length - TRIM_TO).map(function (k) { return c.delete(k); }));
    });
  });
}

/* Map tiles: cache first, then network. Anything fetched is kept for next time. */
function tile(req) {
  return caches.match(req.url).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) {
      if (res.ok) {
        var copy = res.clone();
        caches.open(VIEWED).then(function (c) { return c.put(req.url, copy); }).then(function () {
          if (++puts % 100 === 0) return trim();
        }).catch(function () {});
      }
      return res;
    });
  });
}

/* App files: answer from the cache at once, refresh in the background. */
function shell(req) {
  return caches.open(SHELL).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res.ok) c.put(req, res.clone());
        return res;
      });
      if (hit) { net.catch(function () {}); return hit; }
      return net;
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (TILE_HOSTS.some(function (h) { return url.hostname === h || url.hostname.endsWith('.' + h); })) { e.respondWith(tile(req)); return; }
  if (url.origin === self.location.origin) {
    e.respondWith(shell(req).catch(function () {
      if (req.mode === 'navigate') return caches.match('index.html');
      return Response.error();
    }));
  }
});
