// Spielkarte mit Umdreh-Animation (CSS in animations.css/game.css).
import { el } from "../dom.js";

const STUFEN = { 1: "Warm-up", 2: "Flirt", 3: "Heiß", 4: "Ohne Grenzen" };
export const stufeName = (s) => STUFEN[s] ?? `Stufe ${s}`;

/**
 * @param {{titel:string,text:string,stufe:number,bonus?:boolean,hinweise?:string[],aufgedeckt?:boolean,animiert?:boolean}} opt
 * @returns {{el:HTMLElement, flip:()=>void, istUmgedreht:()=>boolean}}
 */
export function createCard({ titel, text, stufe, bonus = false, hinweise = [], aufgedeckt = false, animiert = true }) {
  const wrap = el("div", `flip game-card${animiert ? " deal-in" : ""}${aufgedeckt ? " flipped" : ""}`);
  const inner = el("div", "card-inner");

  const front = el("div", "card-face card-front");
  front.append(el("span", "cover-mark", "?"), el("span", "cover-title", titel), el("span", "cover-hint", "Tippen zum Aufdecken"));

  const back = el("div", "card-face card-back");
  back.setAttribute("aria-live", "polite");
  const head = el("div", "card-head");
  head.append(el("span", "pill", titel));
  const dots = el("span", "level", `${"●".repeat(Math.min(stufe, 4))}${"○".repeat(Math.max(0, 3 - stufe))}`);
  dots.setAttribute("aria-label", `Stufe ${stufe}: ${stufeName(stufe)}`);
  dots.title = stufeName(stufe);
  head.append(dots);
  if (bonus) head.prepend(el("span", "pill pill-bonus", "Zufall +1"));
  const body = el("p", "card-text", text);
  back.append(head, body);
  if (hinweise.length) {
    const tags = el("div", "card-tags");
    hinweise.forEach((h) => tags.append(el("span", "pill pill-soft", h)));
    back.append(tags);
  }

  inner.append(front, back);
  wrap.append(inner);

  const flip = () => wrap.classList.add("flipped");
  wrap.addEventListener("click", flip);
  return { el: wrap, flip, istUmgedreht: () => wrap.classList.contains("flipped") };
}
