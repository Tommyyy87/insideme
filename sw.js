// Service Worker: macht die App offline nutzbar.
// Bei jeder Änderung an App-Dateien VERSION erhöhen (hier und in js/version.js), sonst bleibt der alte Cache aktiv.
const VERSION = "v2"; // bei jedem Release hier UND in js/version.js erhöhen, sonst behalten installierte iPads die alten Dateien
const CACHE = `insideme-${VERSION}`;
const DATEIEN = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/animations.css",
  "css/components.css",
  "css/game.css",
  "css/settings.css",
  "css/style.css",
  "css/tokens.css",
  "data/awards.json",
  "data/games.json",
  "data/ich-hab-noch-nie.json",
  "data/wahrheit-oder-pflicht.json",
  "fonts/OFL.txt",
  "fonts/plus-jakarta-sans-latin-wght-normal.woff2",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "js/app.js",
  "js/core/awards.js",
  "js/core/backup.js",
  "js/core/customcards.js",
  "js/core/deck.js",
  "js/core/pin.js",
  "js/core/players.js",
  "js/core/saves.js",
  "js/core/scoring.js",
  "js/core/storage.js",
  "js/core/sw-update.js",
  "js/core/themes.js",
  "js/games/ich-hab-noch-nie.js",
  "js/games/wahrheit-oder-pflicht.js",
  "js/ui/archiv-dialog.js",
  "js/ui/bestaetigen.js",
  "js/ui/components/card.js",
  "js/ui/components/confetti.js",
  "js/ui/components/player-strip.js",
  "js/ui/components/timer.js",
  "js/ui/datei.js",
  "js/ui/dom.js",
  "js/ui/game-loader.js",
  "js/ui/icons.js",
  "js/ui/layout.js",
  "js/ui/play-common.js",
  "js/ui/play-route.js",
  "js/ui/resume.js",
  "js/ui/router.js",
  "js/ui/screens/age-gate.js",
  "js/ui/screens/awards.js",
  "js/ui/screens/custom-cards.js",
  "js/ui/screens/home.js",
  "js/ui/screens/pin-lock.js",
  "js/ui/screens/play-ihnn.js",
  "js/ui/screens/play.js",
  "js/ui/screens/players.js",
  "js/ui/screens/saves.js",
  "js/ui/screens/settings.js",
  "js/ui/screens/setup.js",
  "js/ui/screens/standings.js",
  "js/ui/store.js",
  "js/ui/sw-register.js",
  "js/ui/theme.js",
  "js/ui/titel-form.js",
  "js/version.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(DATEIEN.map((url) => new Request(url, { cache: "reload" })))));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((namen) => Promise.all(namen.filter((n) => n.startsWith("insideme-") && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then((cache) => cache.match(req, { ignoreSearch: true })).then(
      (treffer) =>
        treffer ||
        fetch(req).catch(() => (req.mode === "navigate" ? caches.open(CACHE).then((cache) => cache.match("./index.html")) : Response.error())),
    ),
  );
});
