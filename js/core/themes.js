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

export function themeVars(theme) {
  return {
    "--c-bg": theme.bg,
    "--c-surface": theme.surface,
    "--c-accent": theme.accent,
    "--c-on-bg": onColor(theme.bg),
    "--c-on-surface": onColor(theme.surface),
    "--c-on-accent": onColor(theme.accent),
  };
}
