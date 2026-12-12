// Wendet Farbschema und Bewegungs-Einstellung auf <html> an.
import { THEMES, DEFAULT_THEME_ID, themeVars } from "../core/themes.js";

export function applyTheme(id = DEFAULT_THEME_ID) {
  const theme = THEMES.find((t) => t.id === id) || THEMES.find((t) => t.id === DEFAULT_THEME_ID);
  const root = document.documentElement;
  for (const [k, v] of Object.entries(themeVars(theme))) root.style.setProperty(k, v);
  root.dataset.theme = theme.id;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme.bg;
  return theme.id;
}

/** on=true: Animationen an; on=false: Klasse `no-motion` auf <html>. */
export function setMotion(on) {
  document.documentElement.classList.toggle("no-motion", !on);
}

/** Gemeinsame Bewegungsprüfung: false bei Einstellung „Animationen aus“ oder „Bewegung reduzieren“ des Geräts. */
export function bewegungErlaubt() {
  if (document.documentElement.classList.contains("no-motion")) return false;
  return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}
