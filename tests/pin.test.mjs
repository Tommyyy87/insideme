import { test } from "node:test";
import assert from "node:assert/strict";
import { istGueltigePin, pruefeNeuePin } from "../js/core/pin.js";

test("istGueltigePin: genau vier Ziffern als Text", () => {
  assert.equal(istGueltigePin("0000"), true);
  assert.equal(istGueltigePin("1234"), true);
  for (const v of ["123", "12345", "12a4", "", " 123", 1234, null, undefined, "١٢٣٤"]) assert.equal(istGueltigePin(v), false, String(v));
});

test("pruefeNeuePin: Fehlertext oder null", () => {
  assert.equal(pruefeNeuePin("1234", "1234"), null);
  assert.match(pruefeNeuePin("12", "12"), /4 Ziffern/);
  assert.match(pruefeNeuePin("1234", "1235"), /nicht überein/);
});
