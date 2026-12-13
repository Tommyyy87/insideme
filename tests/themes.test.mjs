import { test } from "node:test";
import assert from "node:assert/strict";
import { THEMES, DEFAULT_THEME_ID, contrastRatio, onColor, themeVars, derivedVars, glassOverBg, blend, parseRgba } from "../js/core/themes.js";

test("genau 5 Schemata mit den Hex-Werten der Spec", () => {
  assert.equal(THEMES.length, 5);
  const expected = {
    mitternacht: ["#0E1A3A", "#F3EDE2", "#FF1F1F"],
    mandarine: ["#EE5001", "#FCFFFF", "#C8FD03"],
    kohle: ["#21232E", "#105BFF", "#FE8500"],
    galaxie: ["#F0F0F0", "#573EFF", "#FF6AD3"],
    aqua: ["#74FFED", "#171F44", "#FE81D1"],
  };
  for (const [id, [bg, surface, accent]] of Object.entries(expected)) {
    const t = THEMES.find((x) => x.id === id);
    assert.ok(t, id);
    assert.deepEqual([t.bg, t.surface, t.accent], [bg, surface, accent]);
  }
  assert.equal(DEFAULT_THEME_ID, "mitternacht");
});

test("onColor wählt die kontrastreichere Variante", () => {
  assert.equal(onColor("#0E1A3A"), "#FFFFFF");
  assert.equal(onColor("#C8FD03"), "#111111");
});

test("contrastRatio: Schwarz/Weiß = 21", () => {
  assert.ok(Math.abs(contrastRatio("#000000", "#FFFFFF") - 21) < 1e-9);
});

test("onColor erreicht auf bg, surface, accent jedes Schemas Kontrast >= 4.5", () => {
  for (const t of THEMES) {
    for (const k of ["bg", "surface", "accent"]) {
      const r = contrastRatio(onColor(t[k]), t[k]);
      assert.ok(r >= 4.5, `${t.id}.${k}: ${r.toFixed(2)}`);
    }
  }
});

test("themeVars liefert die CSS-Variablen", () => {
  const v = themeVars(THEMES[0]);
  assert.deepEqual(Object.keys(v).sort(), [
    "--c-accent", "--c-bg", "--c-glass", "--c-glass-border", "--c-glow-1", "--c-glow-2", "--c-muted", "--c-on-accent", "--c-on-bg", "--c-on-surface", "--c-shadow", "--c-sheet", "--c-surface",
  ]);
  assert.equal(v["--c-bg"], "#0E1A3A");
  assert.equal(v["--c-on-bg"], "#FFFFFF");
});

test("style.css: :root-Fallbacks entsprechen dem Standard-Schema", async () => {
  const { readFileSync } = await import("node:fs");
  const { THEMES, DEFAULT_THEME_ID, themeVars } = await import("../js/core/themes.js");
  const css = readFileSync(new URL("../css/style.css", import.meta.url), "utf8");
  const root = css.match(/:root\s*\{([^}]*)\}/)[1];
  const erwartet = themeVars(THEMES.find((t) => t.id === DEFAULT_THEME_ID));
  for (const [name, wert] of Object.entries(erwartet)) {
    const m = root.match(new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6}|rgba\\([^)]*\\))`));
    assert.ok(m, `${name} fehlt in :root`);
    assert.equal(m[1].toUpperCase(), wert.toUpperCase(), name);
  }
});

test("derivedVars liefert Glas, Rand, zwei Leuchtflecke und gedämpfte Textfarbe", () => {
  for (const t of THEMES) {
    const d = derivedVars(t);
    assert.deepEqual(Object.keys(d).sort(), ["--c-glass", "--c-glass-border", "--c-glow-1", "--c-glow-2", "--c-muted", "--c-shadow", "--c-sheet"]);
    for (const k of ["--c-glass", "--c-glass-border", "--c-glow-1", "--c-glow-2", "--c-shadow"]) {
      assert.match(d[k], /^rgba\(\d+, \d+, \d+, [\d.]+\)$/, `${t.id} ${k}`);
    }
    assert.match(d["--c-muted"], /^#[0-9A-F]{6}$/, t.id);
  }
});

test("Glasfläche deckend über bg: Text (onColor) hat Kontrast >= 4.5 in allen 5 Schemata", () => {
  for (const t of THEMES) {
    const glas = glassOverBg(t);
    const r = contrastRatio(onColor(glas), glas);
    assert.ok(r >= 4.5, `${t.id} Glas ${glas}: ${r.toFixed(2)}`);
    // die Textfarbe auf Glas ist dieselbe wie auf dem Hintergrund (Bildschirme nutzen --c-on-bg)
    assert.equal(onColor(glas), onColor(t.bg), t.id);
  }
});

test("gedämpfte Textfarbe hat Kontrast >= 4.5 auf bg und auf Glas", () => {
  for (const t of THEMES) {
    const muted = derivedVars(t)["--c-muted"];
    assert.ok(contrastRatio(muted, t.bg) >= 4.5, `${t.id} auf bg`);
    assert.ok(contrastRatio(muted, glassOverBg(t)) >= 4.5, `${t.id} auf Glas`);
  }
});

test("gedämpfte Textfarbe bleibt auch über dem vollen Hintergrundleuchten lesbar (>= 4.5)", () => {
  for (const t of THEMES) {
    const v = derivedVars(t);
    const glas = parseRgba(v["--c-glass"]);
    const g1 = parseRgba(v["--c-glow-1"]);
    const g2 = parseRgba(v["--c-glow-2"]);
    for (const grund of [blend(g1.hex, g1.a, t.bg), blend(g2.hex, g2.a, t.bg)]) {
      assert.ok(contrastRatio(v["--c-muted"], grund) >= 4.5, `${t.id} auf Leuchten`);
      assert.ok(contrastRatio(v["--c-muted"], blend(glas.hex, glas.a, grund)) >= 4.5, `${t.id} auf Leuchten+Glas`);
    }
  }
});

test("blend/parseRgba rechnen Alpha-Mischung korrekt", () => {
  assert.equal(blend("#FFFFFF", 0.5, "#000000"), "#808080");
  assert.deepEqual(parseRgba("rgba(255, 255, 255, 0.09)"), { hex: "#FFFFFF", a: 0.09 });
  assert.throws(() => parseRgba("#fff"));
});

test("Schatten: auf hellen Schemata schwächer als auf dunklen", () => {
  const a = (id) => parseRgba(derivedVars(THEMES.find((t) => t.id === id))["--c-shadow"]).a;
  assert.ok(a("galaxie") < a("mitternacht") && a("aqua") < a("kohle"));
  assert.ok(a("galaxie") <= 0.2 && a("aqua") <= 0.2);
});

test("--c-sheet (Sheets, Update-Banner): deckend, Text (onColor und --c-on-bg) hat Kontrast >= 4.5 in allen 5 Schemata", () => {
  for (const t of THEMES) {
    const sheet = derivedVars(t)["--c-sheet"];
    assert.match(sheet, /^#[0-9A-F]{6}$/, t.id);
    assert.ok(contrastRatio(onColor(sheet), sheet) >= 4.5, `${t.id} onColor`);
    assert.ok(contrastRatio(themeVars(t)["--c-on-bg"], sheet) >= 4.5, `${t.id} on-bg`);
  }
});
