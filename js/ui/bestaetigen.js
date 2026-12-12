// Einfache In-App-Bestätigung (statt window.confirm). Löst mit true nur bei der bestätigenden Antwort.
import { el, button } from "./dom.js";

/**
 * @param {{titel: string, text?: string, ja: string, nein?: string}} opt
 * @returns {Promise<boolean>}
 */
export function bestaetige({ titel, text = "", ja, nein = "Abbrechen" }) {
  return new Promise((resolve) => {
    const overlay = el("div", "dialog-overlay");
    const box = el("div", "panel dialog");
    box.setAttribute("role", "alertdialog");
    box.setAttribute("aria-modal", "true");
    box.append(el("h2", "", titel));
    if (text) box.append(el("p", "", text));
    const zu = (wert) => { overlay.remove(); resolve(wert); };
    const abbrechen = button(nein, () => zu(false), "btn primary big");
    const row = el("div", "row");
    row.append(abbrechen, button(ja, () => zu(true), "btn"));
    box.append(row);
    overlay.append(box);
    document.body.append(overlay);
    abbrechen.focus();
  });
}
