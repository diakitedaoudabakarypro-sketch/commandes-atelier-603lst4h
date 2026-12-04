/* AUT-11 V2.4 · service worker de l'écran cuisine
   Rôle : rendre l'écran installable (Android) et l'ouvrir vite. La page est toujours demandée au serveur d'abord
   (réseau d'abord avec délai max 3 s, copie gardée en secours). Les appels à GitHub (api.github.com, autre site) ne sont jamais interceptés :
   les commandes affichées viennent toujours de GitHub, jamais de ce cache.
   Pour publier une mise à jour : changer VERSION ci-dessous ET VERSION_PAGE dans cuisine/index.html (même valeur) :
   l'écran ouvert compare les deux et se met à jour tout seul (ou propose « Actualiser »). */
var VERSION = "atelier-cuisine-v2-4";
var FICHIERS = ["./", "index.html", "manifest.webmanifest", "../relais-github.js", "../citations.js", "../icons/icon-192.png", "../icons/icon-512.png", "../icons/icon-maskable-512.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(FICHIERS.map(function (u) { return new Request(u, { cache: "reload" }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (cles) {
    return Promise.all(cles.filter(function (k) { return k.indexOf("atelier-cuisine-") === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function reseauAvecDelai(requete, delaiMs) {
  var u = typeof requete === "string" ? requete : requete.url;
  if (typeof AbortController === "undefined") return fetch(u, { cache: "no-cache", credentials: "same-origin" });
  var ctrl = new AbortController(), t = setTimeout(function () { ctrl.abort(); }, delaiMs);
  return fetch(u, { cache: "no-cache", credentials: "same-origin", signal: ctrl.signal }).then(function (rep) { clearTimeout(t); return rep; }, function (err) { clearTimeout(t); throw err; });
}

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.slice(-6) === "/sw.js") {
    e.respondWith(fetch(e.request.url, { cache: "no-store", credentials: "same-origin" }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
    return;
  }
  e.respondWith(reseauAvecDelai(e.request, 3000).then(function (rep) {
    if (rep && rep.ok) { var copie = rep.clone(); caches.open(VERSION).then(function (c) { c.put(e.request, copie); }); }
    return rep;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
});
