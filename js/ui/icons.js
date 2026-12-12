// Inline-SVG-Linien-Symbole (24 × 24, currentColor). Keine externen Dateien, keine Emoji.
const NS = "http://www.w3.org/2000/svg";

// Jedes Symbol: Liste aus [Tag, Attribute]. Nur Konturen (fill none, Strichstärke kommt vom <svg>).
const p = (d) => ["path", { d }];
const c = (cx, cy, r) => ["circle", { cx, cy, r }];
const r = (x, y, w, h, rx) => ["rect", { x, y, width: w, height: h, rx }];

const SYMBOLE = {
  flame: [p("M12 2.5c.6 3.2-1.2 4.6-3.2 7C7.4 11.2 6.5 12.7 6.5 14.5a5.5 5.5 0 0 0 11 0c0-2-1-3.6-2-4.8-.3 1.3-1 2.2-2 2.6.5-3.4-.2-6.5-1.5-9.3z")],
  hanger: [p("M12 7.5V9L3.6 15.4A1.7 1.7 0 0 0 4.6 18.5h14.8a1.7 1.7 0 0 0 1-3.1L12 9"), p("M9.8 5.4A2.3 2.3 0 1 1 12 7.5")],
  joker: [p("M4.5 17.5 3.5 7l4.2 4L12 4.5 16.3 11l4.2-4-1 10.5z"), p("M4.5 20.5h15")],
  gear: [p("M19.00 10.32L21.51 10.72L21.51 13.28L19.00 13.68L18.14 15.76L19.63 17.82L17.82 19.63L15.76 18.14L13.68 19.00L13.28 21.51L10.72 21.51L10.32 19.00L8.24 18.14L6.18 19.63L4.37 17.82L5.86 15.76L5.00 13.68L2.49 13.28L2.49 10.72L5.00 10.32L5.86 8.24L4.37 6.18L6.18 4.37L8.24 5.86L10.32 5.00L10.72 2.49L13.28 2.49L13.68 5.00L15.76 5.86L17.82 4.37L19.63 6.18L18.14 8.24z"), c(12, 12, 2.8)],
  cards: [r(3.5, 7, 12, 13.5, 2.2), p("M8 4.5h9.5a2.2 2.2 0 0 1 2.2 2.2V16"), p("M9.5 13.8h3M11 12.3v3")],
  save: [p("M5 3.5h11l3.5 3.5v12A1.5 1.5 0 0 1 18 20.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 5 3.5z"), p("M8 3.5v4.2h7V3.5"), p("M7.5 20.5v-6h9v6")],
  play: [p("M8 5.2v13.6a.6.6 0 0 0 .9.5l10.6-6.8a.6.6 0 0 0 0-1L8.9 4.7a.6.6 0 0 0-.9.5z")],
  stop: [r(6, 6, 12, 12, 2.5)],
  pause: [r(6.5, 5, 3.5, 14, 1), r(14, 5, 3.5, 14, 1)],
  back: [p("M15 5l-7 7 7 7")],
  plus: [p("M12 5v14M5 12h14")],
  minus: [p("M5 12h14")],
  check: [p("M5 12.5l4.5 4.5L19 7.5")],
  close: [p("M6 6l12 12M18 6L6 18")],
  edit: [p("M4 20l1-4L16.4 4.6a2 2 0 0 1 2.8 0l.2.2a2 2 0 0 1 0 2.8L8 19z"), p("M14.5 6.5l3 3")],
  trash: [p("M4 7h16M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5")],
  user: [c(12, 8, 3.6), p("M5 20c.5-4 3.5-6 7-6s6.5 2 7 6")],
  users: [c(9, 8.5, 3), p("M3 19.5c.4-3.3 2.7-5 6-5s5.6 1.7 6 5"), c(17, 9.5, 2.4), p("M16.5 14.6c2.6-.2 4.2 1.4 4.5 4.4")],
  flag: [p("M5.5 21V4M5.5 4.5h11.5l-2.3 3.8 2.3 3.7H5.5")],
  trophy: [p("M7.5 4h9v5a4.5 4.5 0 0 1-9 0z"), p("M7.5 6H4.5v1.5a3 3 0 0 0 3 3M16.5 6h3v1.5a3 3 0 0 1-3 3"), p("M12 13.5V17M9.5 17h5v3h-5z")],
  timer: [c(12, 13.5, 7.5), p("M12 13.5V9.5M9.5 3h5M12 3v3")],
  lock: [r(5, 10.5, 14, 9.5, 2.2), p("M8 10.5V8a4 4 0 0 1 8 0v2.5")],
  sparkle: [p("M11 3.5l1.8 5.2 5.2 1.8-5.2 1.8L11 17.5l-1.8-5.2L4 10.5l5.2-1.8z"), p("M18.5 16v4M16.5 18h4")],
  "chevron-down": [p("M6 9.5l6 6 6-6")],
  "chevron-right": [p("M9.5 6l6 6-6 6")],
  upload: [p("M12 15V4M7.5 8.5L12 4l4.5 4.5M4.5 15v3.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V15")],
  download: [p("M12 4v11M7.5 10.5L12 15l4.5-4.5M4.5 15v3.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V15")],
  share: [c(6, 12, 2.5), c(18, 6, 2.5), c(18, 18, 2.5), p("M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6")],
  "heart-off": [p("M10.3 5.9A4.4 4.4 0 0 0 4.5 10c0 5.4 7.5 10 7.5 10s2.6-1.6 4.7-3.8M19 13.2c.3-.9.5-1.8.5-2.7A4.3 4.3 0 0 0 12 7.3"), p("M4 4l16 16")],
};

export const SYMBOL_NAMEN = Object.keys(SYMBOLE);

/**
 * @param {string} name
 * @param {{size?:number,label?:string}} [opts]
 * @returns {SVGElement}
 */
export function icon(name, { size = 24, label } = {}) {
  const teile = SYMBOLE[name];
  if (!teile) throw new Error(`Unbekanntes Symbol: ${name}`);
  const svg = document.createElementNS(NS, "svg");
  const attr = { viewBox: "0 0 24 24", width: String(size), height: String(size), fill: "none", stroke: "currentColor", "stroke-width": "1.75", "stroke-linecap": "round", "stroke-linejoin": "round", focusable: "false" };
  for (const [k, v] of Object.entries(attr)) svg.setAttribute(k, v);
  svg.setAttribute("class", `icon icon-${name}`);
  if (label) {
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label);
  } else {
    svg.setAttribute("aria-hidden", "true");
  }
  for (const [tag, a] of teile) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
    svg.append(e);
  }
  return svg;
}
