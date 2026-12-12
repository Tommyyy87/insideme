// Spielerleiste: ein Chip je Person (Avatar, Name, Punkte, Kleidung, „nackt“). Tippen auf einen Chip → onWahl(id),
// z. B. für das Kleidungs-Sheet. Der aktive Chip ist hervorgehoben.
import { el } from "../dom.js";
import { icon } from "../icons.js";

export const anfangsbuchstabe = (name) => [...String(name ?? "").trim()][0] ?? "?";

/**
 * @param {object} session
 * @param {{aktivId?:string|null, onWahl?:((id:string)=>void)|null, pop?:Set<string>, schimmer?:Set<string>, zeigePunkte?:boolean, zeigeJoker?:boolean}} opt
 */
export function createPlayerStrip(session, { aktivId = null, onWahl = null, pop = new Set(), schimmer = new Set(), zeigePunkte = true, zeigeJoker = false } = {}) {
  const strip = el("div", "player-strip");
  strip.setAttribute("role", "list");
  for (const p of session.spieler) {
    const item = el("div", "pchip-item");
    item.setAttribute("role", "listitem");
    const chip = el(onWahl ? "button" : "div", `pchip${p.id === aktivId ? " active" : ""}`);
    if (onWahl) {
      chip.type = "button";
      chip.addEventListener("click", () => onWahl(p.id));
    }
    chip.setAttribute("aria-label", `${p.name}: ${p.kleidung} Kleidungsstücke${zeigePunkte ? `, ${session.punkte[p.id] ?? 0} Punkte` : ""}${p.id === aktivId ? ", ist dran" : ""}${onWahl ? ". Antippen, um die Kleidung zu ändern" : ""}`);
    if (p.id === aktivId) chip.setAttribute("aria-current", "true");

    chip.append(el("span", "avatar avatar--s", anfangsbuchstabe(p.name)));
    const main = el("span", "pchip__main");
    const line1 = el("span", "pchip__line");
    line1.append(el("span", "pname", p.name));
    if (zeigePunkte) line1.append(el("span", "ppoints", `${session.punkte[p.id] ?? 0} P.`));
    const line2 = el("span", "pchip__line pchip__meta");
    line2.append(icon("hanger", { size: 16 }), el("span", `cval${pop.has(p.id) ? " pop" : ""}`, String(p.kleidung)));
    if (p.kleidung === 0) line2.append(el("span", `badge badge-nackt${schimmer.has(p.id) ? " shimmer" : ""}`, "nackt"));
    if (zeigeJoker) line2.append(el("span", "pjoker", `Joker ${session.joker[p.id] ?? 0}`));
    main.append(line1, line2);
    chip.append(main);
    item.append(chip);
    strip.append(item);
  }
  return strip;
}
