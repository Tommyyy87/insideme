import { test } from "node:test";
import assert from "node:assert/strict";
import { sollNeuLaden, darfPruefen } from "../js/core/sw-update.js";

test("sollNeuLaden: nur nach eigenem Tippen, nie doppelt", () => {
  assert.equal(sollNeuLaden({ angefordert: false, schonGeladen: false }), false, "anderer Tab hat getippt");
  assert.equal(sollNeuLaden({ angefordert: true, schonGeladen: false }), true);
  assert.equal(sollNeuLaden({ angefordert: true, schonGeladen: true }), false);
  assert.equal(sollNeuLaden({}), false);
});

test("darfPruefen: höchstens einmal pro Stunde", () => {
  assert.equal(darfPruefen(null, 1000), true);
  assert.equal(darfPruefen(0, 3_599_999), false);
  assert.equal(darfPruefen(0, 3_600_000), true);
});
