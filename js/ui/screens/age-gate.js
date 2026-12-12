import { registerScreen, go } from "../router.js";

import { store } from "../store.js";
import { startZiel } from "./pin-lock.js";

export const AGE_KEY = "ageOk";

export function isAgeOk() {
  return Boolean(store.get(AGE_KEY, false));
}

registerScreen("age-gate", (root) => {
  const s = document.createElement("section");
  s.className = "screen center";
  s.innerHTML = `
    <div class="glass gate-card">
      <span class="icon-disc icon-disc--xl gate-badge" aria-hidden="true">18+</span>
      <h1>Nur für Erwachsene</h1>
      <p class="gate-text">Alle Mitspielenden sind mindestens 18 Jahre alt.</p>
      <button class="btn btn--primary big gate-confirm" type="button">Bestätigen</button>
    </div>`;
  s.querySelector("button").addEventListener("click", () => {
    store.set(AGE_KEY, 1); // schlägt Speichern fehl, gilt die Bestätigung nur für diese Sitzung
    go(startZiel());
  });
  root.append(s);
});
