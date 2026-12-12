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

import { pinVergessen } from "../js/core/pin.js";
import { createStore, memoryBackend } from "../js/core/storage.js";

test("pinVergessen entfernt nur PIN und Altersbestätigung, Daten bleiben", () => {
  const s = createStore(memoryBackend());
  const daten = { spieler: [{ id: "p1", name: "Anna" }], gruppen: [{ name: "G" }], eigeneKarten: [{ id: "e1" }], spielstaende: [{ id: "s1" }], laufend: { spielId: "x" }, theme: "kohle", rundenEinstellungen: { stufe: 2 } };
  for (const [k, v] of Object.entries(daten)) s.set(k, v);
  s.set("pin", "1234");
  s.set("ageOk", 1);
  pinVergessen(s);
  assert.equal(s.get("pin", null), null);
  assert.equal(s.get("ageOk", null), null);
  for (const [k, v] of Object.entries(daten)) assert.deepEqual(s.get(k), v, k);
});
