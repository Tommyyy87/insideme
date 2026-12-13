// Farbschemata (60/30/10) und Kontrastberechnung. Reine Logik, kein DOM-Zugriff.

export const DEFAULT_THEME_ID = "mitternacht";

// bg = 60 %, surface = 30 %, accent = 10 % (nur für klickbare Hauptelemente)
export const THEMES = [
  { id: "mitternacht", name: "Mitternacht", bg: "#0E1A3A", surface: "#F3EDE2", accent: "#FF1F1F" },
  { id: "mandarine", name: "Mandarine", bg: "#EE5001", surface: "#FCFFFF", accent: "#C8FD03" },
  { id: "kohle", name: "Kohle", bg: "#21232E", surface: "#105BFF", accent: "#FE8500" },
  { id: "galaxie", name: "Galaxie", bg: "#F0F0F0", surface: "#573EFF", accent: "#FF6AD3" },
  { id: "aqua", name: "Aqua", bg: "#74FFED", surface: "#171F44", accent: "#FE81D1" },
];

function channel(v) {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG-Kontrastverhältnis (1–21). */
export function contrastRatio(hexA, hexB) {
  const a = luminance(hexA);
  const b = luminance(hexB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Textfarbe mit dem höheren Kontrast auf der Fläche `hex`. */
export function onColor(hex) {
  return contrastRatio("#111111", hex) >= contrastRatio("#FFFFFF", hex) ? "#111111" : "#FFFFFF";
}

function rgb(hex) {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

function toHex([r, g, b]) {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

const rgba = ([r, g, b], a) => `rgba(${r}, ${g}, ${b}, ${a})`;

/** Mischt `over` mit Deckkraft `a` über `under` zu einer deckenden Farbe. */
export function blend(overHex, a, underHex) {
  const o = rgb(overHex);
  const u = rgb(underHex);
  return toHex(o.map((v, i) => v * a + u[i] * (1 - a)));
}

/** Liest "rgba(r, g, b, a)" (wie in derivedVars erzeugt) als {hex, a}. */
export function parseRgba(str) {
  const m = str.match(/^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/);
  if (!m) throw new Error(`Kein rgba-Wert: ${str}`);
  return { hex: toHex([+m[1], +m[2], +m[3]]), a: parseFloat(m[4]) };
}

/** Glasfläche deckend über dem Hintergrund (für Kontrastprüfung und Textfarbe). */
export function glassOverBg(theme) {
  const { hex, a } = parseRgba(derivedVars(theme)["--c-glass"]);
  return blend(hex, a, theme.bg);
}

/**
 * Aus bg/surface/accent abgeleitete Töne: Glasfläche, Glasrand, Schattenfarbe, zwei Farbflecken fürs Hintergrundleuchten und
 * eine gedämpfte Textfarbe. Auf hellen Schemata (dunkler Text) ist das Glas weiß und kräftiger, auf dunklen ein zarter Weißschleier.
 */
export function derivedVars(theme) {
  const dunkelerText = onColor(theme.bg) === "#111111";
  const hell = luminance(theme.bg) > 0.6;
  const glassA = hell ? 0.55 : dunkelerText ? 0.3 : 0.09;
  const glass = rgba([255, 255, 255], glassA);
  const border = dunkelerText ? rgba([17, 17, 17], 0.14) : rgba([255, 255, 255], 0.18);
  const glowA = hell ? 0.5 : 0.42;
  // gedämpfter Text: so weit zum Hintergrund hin gemischt, wie der Kontrast auf bg, Glas UND dem Hintergrundleuchten (Farbflecke
  // voll deckend, auch mit Glas darüber) >= 4.6 bleibt
  const on = onColor(theme.bg);
  const glow2A = hell ? 0.35 : 0.26;
  const grund = [theme.bg, blend(theme.accent, glowA, theme.bg), blend(theme.surface, glow2A, theme.bg)];
  const flaechen = [...grund, ...grund.map((g) => blend("#FFFFFF", glassA, g))];
  let muted = on;
  for (let m = 0.72; m <= 1.0001; m += 0.02) {
    const c = blend(on, Math.min(m, 1), theme.bg);
    if (flaechen.every((f) => contrastRatio(c, f) >= 4.6)) {
      muted = c;
      break;
    }
  }
  // Schattenfarbe: dunkel getönter Hintergrund; auf hellen/mittleren Schemata deutlich schwächer, damit Glas keinen schweren Hof bekommt
  const schattenA = hell ? 0.16 : dunkelerText ? 0.3 : 0.55;
  return {
    "--c-shadow": rgba(rgb(blend("#000000", 0.7, theme.bg)), schattenA),
    "--c-glass": glass,
    "--c-glass-border": border,
    "--c-sheet": blend("#FFFFFF", 0.16, theme.bg), // deckende Fläche für Sheets und Hinweis-Banner
    "--c-glow-1": rgba(rgb(theme.accent), glowA),
    "--c-glow-2": rgba(rgb(theme.surface), glow2A),
    "--c-muted": muted,
  };
}

export function themeVars(theme) {
  return {
    ...derivedVars(theme),
    "--c-bg": theme.bg,
    "--c-surface": theme.surface,
    "--c-accent": theme.accent,
    "--c-on-bg": onColor(theme.bg),
    "--c-on-surface": onColor(theme.surface),
    "--c-on-accent": onColor(theme.accent),
  };
}
