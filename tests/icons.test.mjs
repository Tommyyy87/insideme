import { test } from "node:test";
import assert from "node:assert/strict";

// Minimaler DOM-Stub (wie tests/router.test.mjs): nur createElementNS, setAttribute, append.
function fakeEl(tag) {
  const e = {
    tagName: tag,
    attrs: {},
    children: [],
    setAttribute(k, v) { e.attrs[k] = String(v); },
    getAttribute(k) { return k in e.attrs ? e.attrs[k] : null; },
    append(...k) { e.children.push(...k); },
  };
  return e;
}
globalThis.document = { createElementNS: (_ns, tag) => fakeEl(tag) };

const { icon, SYMBOL_NAMEN } = await import("../js/ui/icons.js");

const ERWARTET = [
  "flame", "hanger", "joker", "gear", "cards", "save", "play", "stop", "pause", "back", "plus", "minus", "check", "close", "edit", "trash",
  "user", "users", "trophy", "timer", "lock", "sparkle", "chevron-down", "chevron-right", "upload", "download", "share", "heart-off", "flag",
];

test("alle vorgesehenen Symbole sind vorhanden", () => {
  assert.deepEqual([...SYMBOL_NAMEN].sort(), [...ERWARTET].sort());
});

test("jedes Symbol liefert ein svg mit viewBox, Kontur in currentColor und Inhalt", () => {
  for (const name of ERWARTET) {
    const s = icon(name);
    assert.equal(s.tagName, "svg", name);
    assert.equal(s.getAttribute("viewBox"), "0 0 24 24", name);
    assert.equal(s.getAttribute("stroke"), "currentColor", name);
    assert.equal(s.getAttribute("fill"), "none", name);
    assert.ok(s.children.length > 0, name);
    assert.equal(s.getAttribute("aria-hidden"), "true", name);
    assert.equal(s.getAttribute("role"), null, name);
  }
});

test("Größe lässt sich setzen", () => {
  const s = icon("flame", { size: 40 });
  assert.equal(s.getAttribute("width"), "40");
  assert.equal(s.getAttribute("height"), "40");
});

test("mit label: role=img und aria-label, kein aria-hidden", () => {
  const s = icon("gear", { label: "Einstellungen" });
  assert.equal(s.getAttribute("role"), "img");
  assert.equal(s.getAttribute("aria-label"), "Einstellungen");
  assert.equal(s.getAttribute("aria-hidden"), null);
});

test("unbekannter Name wirft", () => {
  assert.throws(() => icon("gibts-nicht"), /Unbekanntes Symbol: gibts-nicht/);
});
