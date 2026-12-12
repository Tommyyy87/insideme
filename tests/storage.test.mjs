import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore, memoryBackend } from "../js/core/storage.js";

test("set/get Roundtrip mit Präfix", () => {
  const b = memoryBackend();
  const s = createStore(b);
  assert.equal(s.set("spieler", [{ id: "a" }]), true);
  assert.deepEqual(s.get("spieler", []), [{ id: "a" }]);
  assert.ok(b.getItem("insideme.spieler"));
});

test("get liefert fallback, wenn nichts gespeichert ist", () => {
  assert.equal(createStore(memoryBackend()).get("x", 7), 7);
});

test("set gibt false statt zu werfen (Quota/Privatmodus)", () => {
  const b = { getItem: () => null, setItem() { throw new Error("QuotaExceeded"); }, removeItem() {} };
  assert.equal(createStore(b).set("a", 1), false);
});

test("get mit kaputtem JSON oder werfendem Backend liefert fallback", () => {
  const b = memoryBackend();
  b.setItem("insideme.a", "{kaputt");
  assert.equal(createStore(b).get("a", "fb"), "fb");
  const t = { getItem() { throw new Error("x"); }, setItem() {}, removeItem() { throw new Error("y"); } };
  const s = createStore(t);
  assert.equal(s.get("a", "fb"), "fb");
  assert.doesNotThrow(() => s.remove("a"));
});

test("remove löscht den Schlüssel", () => {
  const s = createStore(memoryBackend());
  s.set("a", 1);
  s.remove("a");
  assert.equal(s.get("a", null), null);
});
