// Sichert den laufenden Stand, bevor er überschrieben wird. Scheitert das Sichern, fragt ein Dialog nach.
import { el, button } from "./dom.js";
import { store } from "./store.js";
import { archiviereLaufend, darfLaufendErsetzen } from "../core/saves.js";

/** Zeigt den Dialog; löst mit true nur bei „Trotzdem fortfahren“. */
function frageTrotzdem() {
  return new Promise((resolve) => {
    const overlay = el("div", "dialog-overlay");
    const box = el("div", "panel dialog");
    box.setAttribute("role", "alertdialog");
    box.setAttribute("aria-modal", "true");
    box.append(
      el("h2", "", "Das laufende Spiel konnte nicht gesichert werden"),
      el("p", "", "Wenn du fortfährst, geht der Stand des laufenden Spiels verloren. Erstelle vorher ein Backup oder brich ab."),
    );
    const zu = (wert) => { overlay.remove(); resolve(wert); };
    const abbrechen = button("Abbrechen", () => zu(false), "btn primary big");
    const row = el("div", "row");
    row.append(abbrechen, button("Trotzdem fortfahren", () => zu(true), "btn"));
    box.append(row);
    overlay.append(box);
    document.body.append(overlay);
    abbrechen.focus();
  });
}

/**
 * @returns {Promise<boolean>} true, wenn der laufende Stand ersetzt werden darf
 *   (gesichert, nichts zu sichern oder ausdrücklich bestätigt); false = abbrechen, nichts verändern.
 */
export async function darfSpielErsetzen() {
  const r = archiviereLaufend(store);
  if (darfLaufendErsetzen(r, false)) return true;
  return darfLaufendErsetzen(r, await frageTrotzdem());
}
