import { registerScreen, go } from "../router.js";

export const AGE_KEY = "insideme.ageOk";

export function isAgeOk() {
  try {
    return localStorage.getItem(AGE_KEY) === "1";
  } catch {
    return false;
  }
}

registerScreen("age-gate", (root) => {
  const s = document.createElement("section");
  s.className = "screen center";
  s.innerHTML = `
    <div class="panel narrow">
      <h1>Nur für Erwachsene</h1>
      <p>Alle Mitspielenden sind mindestens 18 Jahre alt.</p>
      <button class="btn primary" type="button">Bestätigen</button>
    </div>`;
  s.querySelector("button").addEventListener("click", () => {
    try {
      localStorage.setItem(AGE_KEY, "1");
    } catch {
      /* Speichern nicht möglich – Bestätigung gilt nur für diese Sitzung */
    }
    go("home");
  });
  root.append(s);
});
