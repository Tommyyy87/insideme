// In-App-Rückfrage (statt window.confirm) als Sheet: Fokus im Dialog, Hintergrund inert, Escape/X/Hintergrund = Abbrechen.
import { el, button } from "./dom.js";
import { sheet } from "./layout.js";

/**
 * @param {{titel: string, text?: string, ja: string, nein?: string}} opt
 * @returns {Promise<boolean>} true nur bei der bestätigenden Antwort
 */
export function bestaetige({ titel, text = "", ja, nein = "Abbrechen" }) {
  return new Promise((resolve) => {
    let fertig = false;
    let h = null;
    const zu = (wert) => {
      if (fertig) return;
      fertig = true;
      resolve(wert);
      h?.close();
    };
    const inhalt = el("div", "dialog-sheet");
    if (text) inhalt.append(el("p", "dialog-sheet__text", text));
    const reihe = el("div", "form-sheet__actions");
    // Der sichere Weg (Abbrechen) ist die hervorgehobene Antwort und hat den Fokus.
    reihe.append(button(nein, () => zu(false), "btn btn--primary"), button(ja, () => zu(true), "btn btn--danger"));
    inhalt.append(reihe);
    h = sheet({ title: titel, content: inhalt, role: "alertdialog", onClose: () => zu(false) });
  });
}
