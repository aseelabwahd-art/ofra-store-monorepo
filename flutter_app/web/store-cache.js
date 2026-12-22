'use strict';

// Only static Flutter files are eligible. Never cache APIs, user routes or OAuth URLs.
const scope = self.registration.scope;
const cacheName = 'ofra-shell-v1:' + scope;
const files = new Set(['', 'index.html', 'flutter_bootstrap.js', 'main.dart.js',
  'assets/AssetManifest.bin.json', 'assets/FontManifest.json']);
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope) ||
      request.headers.has('authorization') || request.headers.has('range')) return;
  const path = request.url.slice(scope.length);
  if (!files.has(path) && !/^assets\/(fonts|packages)\/[\w./-]+\.(ttf|otf|woff2)$/.test(path)) return;
  event.respondWith(readStatic(request));
});

async function readStatic(request) {
  let cache, saved;
  try {
    cache = await caches.open(cacheName);
    saved = await cache.match(request);
  } catch {
    return fetch(request);
  }
  const headers = new Headers(request.headers);
  const tag = saved?.headers.get('etag');
  const modified = saved?.headers.get('last-modified');
  if (tag) headers.set('If-None-Match', tag);
  else if (modified) headers.set('If-Modified-Since', modified);
  let response;
  try {
    response = await fetch(request, {headers, cache: 'no-store'});
  } catch (error) {
    if (saved) return saved;
    throw error;
  }
  if (saved && (response.status === 304 || response.status >= 500)) return saved;
  if (response.status === 200 && !response.redirected) {
    // Let Flutter consume the response while the second stream is persisted.
    cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}
