// Spielkarte mit Austeil- und Umdreh-Animation (CSS in animations.css/game.css).
import { el } from "../dom.js";
import { icon } from "../icons.js";

const STUFEN = { 1: "Warm-up", 2: "Flirt", 3: "Heiß", 4: "Ohne Grenzen" };
export const stufeName = (s) => STUFEN[s] ?? `Stufe ${s}`;

/** Stufen-Flammen: `stufe` leuchtende Flammen, bis mindestens drei Plätze (leere sind gedämpft). */
export function flammen(stufe, { size = 18 } = {}) {
  const n = Math.max(1, Math.min(4, Number(stufe) || 1));
  const box = el("span", "flames");
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", `Stufe ${stufe}: ${stufeName(stufe)}`);
  box.title = stufeName(stufe);
  for (let i = 0; i < Math.max(3, n); i++) {
    const f = icon("flame", { size });
    f.classList.add(i < n ? "flame--an" : "flame--aus");
    box.append(f);
  }
  return box;
}

/** Textlängen-Stufe für die Schriftgröße (CSS: .game-card[data-laenge]). */
export function laengeVon(text) {
  const n = [...String(text ?? "")].length;
  return n <= 50 ? "kurz" : n <= 110 ? "mittel" : n <= 200 ? "lang" : "sehr-lang";
}

function rueckseite(kopf, mitte, fuss) {
  const face = el("div", "card-face card-front");
  const marke = el("span", "cover-brand", "insideme");
  const plate = el("div", "cover-plate");
  plate.append(...mitte);
  face.append(marke, plate, fuss);
  return face;
}

/**
 * Kartenstapel für „jemand ist dran“: nur die Rückseite, kein Umdrehen.
 * @returns {HTMLElement}
 */
export function createDeck({ name, text }) {
  const wrap = el("div", "game-card deck card-deal");
  const inner = el("div", "card-inner");
  const titel = el("span", "cover-name", name);
  const sub = el("span", "cover-sub", text);
  inner.append(rueckseite(null, [titel, sub], el("span", "cover-hint", "")));
  wrap.append(inner);
  return wrap;
}

/**
 * @param {{titel:string,text:string,stufe:number,bonus?:boolean,hinweise?:string[],aufgedeckt?:boolean,animiert?:boolean,fuss?:HTMLElement|null}} opt
 * @returns {{el:HTMLElement, flip:()=>void, istUmgedreht:()=>boolean}}
 */
export function createCard({ titel, text, stufe, bonus = false, hinweise = [], aufgedeckt = false, animiert = true, fuss = null }) {
  const wrap = el("div", `flip game-card${animiert ? " card-deal" : ""}${aufgedeckt ? " flipped" : ""}`);
  wrap.dataset.laenge = laengeVon(text);
  const inner = el("div", "card-inner");

  const front = rueckseite(
    null,
    [el("span", "cover-title", titel), flammen(stufe, { size: 26 })],
    el("span", "cover-hint", "Tippen zum Aufdecken"),
  );

  const back = el("div", "card-face card-back");
  back.setAttribute("aria-live", "polite");
  const head = el("div", "card-head");
  head.append(el("span", "pill", titel));
  if (bonus) {
    const b = el("span", "pill pill-bonus");
    b.append(icon("sparkle", { size: 14 }), document.createTextNode("Zufall +1"));
    head.append(b);
  }
  const fl = flammen(stufe);
  fl.classList.add("card-head__level");
  head.append(fl);
  const body = el("div", "card-body");
  body.append(el("p", "card-text", text));
  back.append(head, body);
  if (hinweise.length || fuss) {
    const foot = el("div", "card-foot");
    for (const h of hinweise) {
      const t = el("span", "card-tag");
      t.append(icon("hanger", { size: 16 }), document.createTextNode(h));
      foot.append(t);
    }
    if (fuss) {
      fuss.addEventListener("click", (e) => e.stopPropagation()); // Tippen auf den Timer dreht die Karte nicht um
      foot.append(fuss);
    }
    back.append(foot);
  }

  inner.append(front, back);
  wrap.append(inner);

  const flip = () => {
    if (wrap.classList.contains("flipped")) return;
    wrap.classList.add("flipped", "flipping");
  };
  wrap.addEventListener("click", flip);
  return { el: wrap, flip, istUmgedreht: () => wrap.classList.contains("flipped") };
}
