"use strict";

// Al publicar otra versión, cambiar la versión y las rutas junto con index.html.
// El alcance y el nombre de caché aíslan esta app de otros proyectos en GitHub Pages.
const root = self.registration.scope;
const prefix = "luces-c3:" + root + ":";
const cacheName = prefix + "v5";
const resources = [
    "index.html",
    "styles.css?v=5",
    "app.js?v=5",
    "install.js?v=5",
    "manifest.webmanifest",
    "icon-192.png",
    "icon-512.png"
].map((file) => new URL(file, root).href);

self.addEventListener("install", (event) => {
    // Esperar el cierre normal de la versión anterior sin interrumpir una sesión BLE.
    event.waitUntil((async () => {
        const cache = await caches.open(cacheName);
        await cache.addAll(resources.map((url) => new Request(url, { cache: "reload" })));
    })());
});

self.addEventListener("activate", (event) => {
    event.waitUntil((async () => {
        for (const key of await caches.keys()) {
            if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
        }
        await self.clients.claim();
    })());
});

self.addEventListener("fetch", (event) => {
    if (event.request.method !== "GET") return;
    const url = new URL(event.request.url);
    if (event.request.mode === "navigate") url.search = "";
    const key = url.href === root ? resources[0] : url.href;
    if (!resources.includes(key)) return;

    event.respondWith((async () => {
        const cache = await caches.open(cacheName);
        return (await cache.match(key)) || fetch(event.request);
    })());
});
