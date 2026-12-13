// Keeps Scenery opening when you're offline.
//
// Every request goes to the network first, so when you're online you always
// get the latest version; each answer is kept, and used only when the
// network can't be reached. Your boards aren't involved: they stay in the
// browser's storage and your own files, and are never sent anywhere.

const CACHE = "scenery";
const SHELL = ["./", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        // Any page of the site, offline: the app.
        if (request.mode === "navigate") return (await caches.match("./")) ?? Response.error();
        return Response.error();
      }),
  );
});
