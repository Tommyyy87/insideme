// Registriert den Service Worker und zeigt „Neue Version verfügbar – neu laden“, sobald eine neue Version wartet.
import { el, button } from "./dom.js";
import { sollNeuLaden, darfPruefen } from "../core/sw-update.js";

let angefordert = false; // true erst, wenn diese Seite den Knopf getippt hat
let schonGeladen = false;

function zeigeBanner(worker) {
  if (document.querySelector(".update-banner")) return;
  const box = el("div", "panel banner banner-fixed update-banner");
  box.setAttribute("role", "status");
  box.append(
    el("strong", "", "Neue Version verfügbar – neu laden"),
    button("Neu laden", () => {
      angefordert = true;
      worker.postMessage({ type: "SKIP_WAITING" });
    }, "btn primary"),
  );
  document.body.append(box);
}

export function registriereServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!sollNeuLaden({ angefordert, schonGeladen })) return;
    schonGeladen = true;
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
      // Lange offene App (iPad-PWA): beim Zurückkehren nach neuer Version suchen, höchstens stündlich; nur Banner, nie automatisch neu laden.
      let letzte = Date.now();
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "visible" || !darfPruefen(letzte, Date.now())) return;
        letzte = Date.now();
        reg.update().catch(() => {});
      });
    })
    .catch((err) => console.warn("Service Worker nicht registriert", err));
}
