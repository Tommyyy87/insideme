// Sheet „Eigener Titel“ (Preisverleihung): von der Preisverleihung und von Eigene Karten benutzt.
import { el, button } from "./dom.js";
import { sheet } from "./layout.js";

export const TITEL_MAX = 40;
export const BESCHREIBUNG_MAX = 80;

/** @param {{onSpeichern:(t:{id:string,titel:string,beschreibung:string,regel:"abstimmung"})=>void}} opt */
export function oeffneTitelSheet({ onSpeichern }) {
  let dlg = null;
  const form = el("form", "form-sheet");
  form.noValidate = true;
  const f1 = el("label", "field");
  const i1 = el("input", "input");
  i1.type = "text";
  i1.maxLength = TITEL_MAX;
  i1.placeholder = "z. B. Beste Tanzeinlage";
  i1.autocomplete = "off";
  f1.append(el("span", "label", "Eigener Titel"), i1);
  const f2 = el("label", "field");
  const i2 = el("input", "input");
  i2.type = "text";
  i2.maxLength = BESCHREIBUNG_MAX;
  i2.autocomplete = "off";
  f2.append(el("span", "label", "Beschreibung (optional)"), i2);
  const fehler = el("p", "form-error");
  fehler.setAttribute("role", "alert");
  const ok = button("Titel hinzufügen", () => {}, "btn btn--primary");
  ok.type = "submit";
  const aktionen = el("div", "form-sheet__actions");
  aktionen.append(ok);
  form.append(f1, f2, fehler, aktionen);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = i1.value.trim();
    if (!name) {
      fehler.textContent = "Bitte einen Titel eingeben.";
      i1.focus();
      return;
    }
    dlg.close();
    onSpeichern({ id: `eigen-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, titel: name, beschreibung: i2.value.trim(), regel: "abstimmung" });
  });
  dlg = sheet({ title: "Eigener Titel", content: form });
  return dlg;
}
