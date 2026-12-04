/* AUT-05 V7.0 · service worker de l'application « Commandes du soir »
   Rôle : garder la page et les icônes dans le téléphone pour que l'application s'ouvre SANS internet,
   tout en récupérant automatiquement les nouvelles versions dès l'ouverture lorsqu'internet est disponible.
   Il ne touche jamais aux commandes : elles sont dans le stockage de l'application (localStorage + IndexedDB), pas dans ce cache.
   Les liens WhatsApp (wa.me), GitHub (api.github.com) et tout ce qui vient d'un autre site ne sont jamais interceptés.
   Stratégie V7.0 : réseau d'abord (délai max 3 s) pour le code applicatif afin de servir directement la dernière version à l'ouverture,
   avec repli transparent sur le cache hors ligne ou réseau lent ; cache d'abord pour les affiches (noms empreintés).
   Pour publier une mise à jour : changer VERSION ci-dessous ET VERSION_PAGE dans index.html (même valeur). */
var VERSION = "atelier-commandes-v7-0-1";
var FICHIERS = ["./", "index.html", "relais-github.js", "messages-envois.js", "affiches.js", "citations.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "wave/carte-wave.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(FICHIERS.map(function (u) { return new Request(u, { cache: "reload" }); }));   // toujours la version du serveur, jamais une copie ancienne
  }).then(function () { return self.skipWaiting(); }));
});

/* Affiches (V6.6) : cache à part, « atelier-affiches-v1 », gardé d'une version à l'autre (les images ne sont pas retéléchargées à chaque mise à jour).
   Le nom de chaque image contient son empreinte : une affiche refaite a un nouveau nom. À l'activation, les images qui ne sont plus dans affiches.js sont retirées. */
var CACHE_AFFICHES = "atelier-affiches-v1";
try { importScripts("affiches.js"); } catch (e) {}

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.open(CACHE_AFFICHES).then(function (c) {
    var liste = self.AFFICHES || [], garder = {}; if (!liste.length) return;   // liste illisible : on ne retire rien
    liste.forEach(function (a) { garder[a.img] = garder[a.mini] = 1; });
    var rel = function (u) { var p = new URL(u).pathname; return p.slice(p.lastIndexOf("/affiches/") + 1); };   // « affiches/… » comme dans affiches.js
    return c.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return !garder[rel(k.url)]; }).map(function (k) { return c.delete(k); })); });
  }).catch(function () {}));
  e.waitUntil(caches.keys().then(function (cles) {   // seulement les anciens caches de cette application : ceux de l'écran cuisine ne sont pas touchés
    return Promise.all(cles.filter(function (k) { return k.indexOf("atelier-commandes-") === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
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
  if (url.pathname.indexOf("/affiches/") >= 0) {   // affiche : copie du téléphone d'abord, sinon réseau (et on la garde)
    e.respondWith(caches.open(CACHE_AFFICHES).then(function (c) {
      return c.match(e.request, { ignoreSearch: true }).then(function (r) {
        return r || fetch(e.request).then(function (rep) { if (rep && rep.ok) c.put(e.request, rep.clone()); return rep; });
      });
    }));
    return;
  }
  if (url.pathname.slice(-6) === "/sw.js" || url.pathname === "/sw.js") {   // sw.js jamais servi depuis le cache SW
    e.respondWith(fetch(e.request.url, { cache: "no-store", credentials: "same-origin" }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
    return;
  }
  // Réseau d'abord (délai max 3 s) pour garantir la version à jour à l'ouverture, repli transparent sur le cache hors ligne
  e.respondWith(reseauAvecDelai(e.request, 3000).then(function (rep) {
    if (rep && rep.ok) { var copie = rep.clone(); caches.open(VERSION).then(function (c) { c.put(e.request, copie); }); }
    return rep;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
});
