import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";

const lies = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const sonder = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const FARBNAMEN = "white|black|red|green|blue|yellow|orange|purple|pink|gray|grey|silver|maroon|navy|teal|aqua|lime|olive|fuchsia|cyan|magenta|brown|gold|coral|crimson|indigo|ivory|khaki|lavender|salmon|tan|violet|beige";

test("alle CSS-Dateien: keine Farbliterale (Hex, Farbfunktionen, Farbnamen); erlaubt: transparent, currentColor, mask(-image) und --c-*-Fallbacks in style.css :root", () => {
  const dateien = readdirSync(new URL("../css/", import.meta.url)).filter((f) => f.endsWith(".css"));
  assert.ok(dateien.length >= 6);
  for (const d of dateien) {
    let css = sonder(lies(`css/${d}`));
    css = css.replace(/(-webkit-)?mask(-image)?\s*:[^;}]*;?/g, ""); // Verlaufsmasken brauchen eine Volltonfarbe
    css = css.replace(/url\([^)]*\)/g, "url()").replace(/"[^"]*"/g, '""'); // Pfade und Texte sind keine Farben
    if (d === "style.css") css = css.replace(/:root\s*\{[^}]*\}/, ""); // Standardschema als Rückfall bis themes.js greift (Test in themes.test.mjs)
    assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, `${d}: Hex-Farbe`);
    assert.doesNotMatch(css, /\b(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\(/, `${d}: Farbfunktion`);
    // Farbnamen nur als Wert (nach : , oder Leerzeichen innerhalb einer Deklaration), nicht in white-space o. ä.
    const namen = [...css.matchAll(new RegExp(`(?<![\\w-])(${FARBNAMEN})(?![\\w-])`, "g"))].map((m) => m[1]);
    assert.deepEqual(namen, [], `${d}: Farbname`);
  }
});

test("index.html lädt tokens.css vor components.css vor style.css", () => {
  const html = lies("index.html");
  const i = (n) => html.indexOf(`css/${n}.css`);
  assert.ok(i("tokens") > -1 && i("components") > -1 && i("style") > -1);
  assert.ok(i("tokens") < i("components"));
  assert.ok(i("components") < i("style"));
});

test("Schrift und Lizenz liegen im Repo, @font-face mit font-display: swap", () => {
  const woff = "fonts/plus-jakarta-sans-latin-wght-normal.woff2";
  assert.ok(existsSync(new URL(`../${woff}`, import.meta.url)));
  assert.ok(statSync(new URL(`../${woff}`, import.meta.url)).size > 10000);
  const lizenz = lies("fonts/OFL.txt");
  assert.match(lizenz, /SIL OPEN FONT LICENSE/i);
  const tokens = lies("css/tokens.css");
  assert.match(tokens, /@font-face[^}]*font-display:\s*swap/);
  assert.ok(tokens.includes(woff.replace("fonts/", "../fonts/")));
});

test("Tokens: Abstände, Radien, Schriftgrößen (clamp), Schatten, Unschärfe", () => {
  const t = lies("css/tokens.css");
  for (let i = 1; i <= 8; i++) assert.match(t, new RegExp(`--space-${i}:`));
  for (const r of ["s", "m", "l", "xl"]) assert.match(t, new RegExp(`--radius-${r}:`));
  for (const f of ["xs", "sm", "md", "lg", "xl", "xxl"]) assert.match(t, new RegExp(`--fs-${f}:\\s*clamp\\(`));
  for (const n of ["--shadow-1:", "--shadow-2:", "--blur:"]) assert.ok(t.includes(n), n);
});

test("components.css definiert die vorgesehenen Klassen", () => {
  const c = lies("css/components.css");
  for (const k of [".glass", ".btn", ".btn--primary", ".btn--ghost", ".btn--danger", ".btn--icon", ".seg", ".switch", ".stepper", ".list-row", ".avatar", ".chip", ".footer-bar", ".sheet", ".hint", ".badge"]) {
    assert.ok(new RegExp(`(^|[\\s,}])${k.replace(".", "\\.")}[\\s,.{:\\[]`, "m").test(c), k);
  }
});

test("Mindestgrößen: Bedienflächen >= 44 px über --touch", () => {
  const t = lies("css/tokens.css");
  assert.match(t, /--touch:\s*clamp\(2\.875rem/); // 2.875rem = 46 px
});

test("Hintergrundleuchten: langsam (>= 30 s), nur transform, bei Bewegung aus statisch", () => {
  const a = sonder(lies("css/animations.css"));
  const m = a.match(/body::before\s*\{[^}]*animation:[^;]*?([\d.]+)s/);
  assert.ok(m, "body::before-Animation fehlt");
  assert.ok(parseFloat(m[1]) >= 30, `Dauer ${m[1]} s`);
  const kf = a.match(/@keyframes glow-drift\s*\{([\s\S]*?)\n\}/)[1];
  assert.doesNotMatch(kf, /(left|top|width|height|margin|filter|background)\s*:/);
  assert.match(a, /html\.no-motion \*::before[^{]*\{\s*animation:\s*none/);
  assert.match(a, /prefers-reduced-motion: reduce\)\s*\{\s*\*,\s*\*::before/);
});

test("Dateien des Design-Systems stehen im Service Worker", () => {
  const sw = lies("sw.js");
  for (const f of ["css/tokens.css", "css/components.css", "fonts/OFL.txt", "fonts/plus-jakarta-sans-latin-wght-normal.woff2", "js/ui/icons.js", "js/ui/layout.js"]) {
    assert.ok(sw.includes(`"${f}"`), f);
  }
});

test("--c-on-surface wird nirgends umgedeutet (feste Flächen behalten ihre Textfarbe)", () => {
  for (const f of ["css/style.css", "css/components.css", "css/game.css", "css/settings.css"]) {
    const css = sonder(lies(f)).replace(/:root\s*\{[^}]*\}/, "");
    assert.doesNotMatch(css, /--c-on-surface\s*:/, f);
  }
});

test("Hinweisfeld (.hint-bar) und Panel/Kachel teilen die Glas-Deklarationen aus components.css", () => {
  const c = lies("css/components.css");
  assert.match(c, /\.hint--box,\s*\.hint-bar\s*\{/);
  assert.match(c, /\.glass,\s*\.panel,\s*\.tile\s*\{/);
  const s = sonder(lies("css/style.css"));
  assert.doesNotMatch(s, /\.hint-bar\s*\{/);
  assert.doesNotMatch(s, /\.panel\s*\{[^}]*backdrop-filter/);
});
