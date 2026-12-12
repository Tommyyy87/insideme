// Registriert den Service Worker und zeigt „Neue Version verfügbar – neu laden“, sobald eine neue Version wartet.
import { el, button } from "./dom.js";

function zeigeBanner(worker) {
  if (document.querySelector(".update-banner")) return;
  const box = el("div", "panel banner banner-fixed update-banner");
  box.setAttribute("role", "status");
  box.append(
    el("strong", "", "Neue Version verfügbar – neu laden"),
    button("Neu laden", () => worker.postMessage({ type: "SKIP_WAITING" }), "btn primary"),
  );
  document.body.append(box);
}

export function registriereServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  let neuGeladen = false;
  const hatteWorker = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hatteWorker || neuGeladen) return; // Erstinstallation übernimmt nur die Kontrolle, kein Neuladen
    neuGeladen = true;
    location.reload();
  });
  navigator.serviceWorker
    .register("./sw.js")
    .then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) zeigeBanner(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const neu = reg.installing;
        neu?.addEventListener("statechange", () => {
          if (neu.state === "installed" && navigator.serviceWorker.controller) zeigeBanner(neu);
        });
      });
    })
    .catch((err) => console.warn("Service Worker nicht registriert", err));
}
