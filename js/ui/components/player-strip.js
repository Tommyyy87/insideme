// Spielerleiste: Name, Punkte, Kleidungszähler (+/−) und „nackt“-Abzeichen. Auch im Zwischenstand genutzt.
import { el, button } from "../dom.js";

/**
 * @param {object} session
 * @param {{aktivId?:string|null, onKleidung?:((id:string, delta:number)=>void)|null, pop?:Set<string>, schimmer?:Set<string>, zeigePunkte?:boolean, zeigeJoker?:boolean}} opt
 */
export function createPlayerStrip(session, { aktivId = null, onKleidung = null, pop = new Set(), schimmer = new Set(), zeigePunkte = true, zeigeJoker = false } = {}) {
  const strip = el("div", "player-strip");
  strip.setAttribute("role", "list");
  for (const p of session.spieler) {
    const chip = el("div", `pchip${p.id === aktivId ? " active" : ""}`);
    chip.setAttribute("role", "listitem");
    if (p.id === aktivId) chip.setAttribute("aria-current", "true");

    const head = el("div", "pchip-head");
    head.append(el("span", "pname", p.name));
    if (zeigePunkte) head.append(el("span", "ppoints", `${session.punkte[p.id] ?? 0} P.`));
    chip.append(head);

    const cloth = el("div", "cloth");
    if (onKleidung) {
      const minus = button("−", () => onKleidung(p.id, -1), "btn mini");
      minus.setAttribute("aria-label", `${p.name}: ein Kleidungsstück weniger`);
      minus.disabled = p.kleidung <= 0;
      cloth.append(minus);
    }
    const val = el("span", `cval${pop.has(p.id) ? " pop" : ""}`, String(p.kleidung));
    val.setAttribute("aria-label", `${p.kleidung} Kleidungsstücke`);
    cloth.append(val);
    if (onKleidung) {
      const plus = button("+", () => onKleidung(p.id, 1), "btn mini");
      plus.setAttribute("aria-label", `${p.name}: ein Kleidungsstück mehr`);
      plus.disabled = p.kleidung >= 10;
      cloth.append(plus);
    }
    cloth.append(el("span", "clabel", "Teile"));
    if (p.kleidung === 0) cloth.append(el("span", `badge-nackt${schimmer.has(p.id) ? " shimmer" : ""}`, "nackt"));
    chip.append(cloth);
    if (zeigeJoker) chip.append(el("span", "pjoker muted small", `Joker: ${session.joker[p.id] ?? 0}`));
    strip.append(chip);
  }
  return strip;
}
