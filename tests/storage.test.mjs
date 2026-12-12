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

import { pickBackend } from "../js/core/storage.js";

test("pickBackend: Zugriff wirft → memory, nicht persistent", () => {
  const r = pickBackend(() => { throw new Error("SecurityError"); });
  assert.equal(r.persistent, false);
  r.backend.setItem("k", "1");
  assert.equal(r.backend.getItem("k"), "1");
});

test("pickBackend: voll → localStorage bleibt, nicht persistent, Daten lesbar", () => {
  const data = { "insideme.spieler": '[{"id":"a"}]' };
  const ls = {
    getItem: (k) => data[k] ?? null,
    setItem() { throw new Error("QuotaExceededError"); },
    removeItem(k) { delete data[k]; },
  };
  const r = pickBackend(() => ls);
  assert.equal(r.persistent, false);
  assert.equal(r.backend, ls);
  assert.deepEqual(createStore(r.backend).get("spieler", []), [{ id: "a" }]);
});

test("pickBackend: alles in Ordnung → localStorage, persistent", () => {
  const m = memoryBackend();
  const r = pickBackend(() => m);
  assert.equal(r.persistent, true);
  assert.equal(r.backend, m);
  assert.equal(m.getItem("insideme.__probe"), null);
});

test("letzteAenderung wird nur bei Nutzdaten-Schlüsseln gesetzt, mit Uhr aus den Optionen", () => {
  const b = memoryBackend();
  const s = createStore(b, { now: () => new Date("2026-12-12T10:00:00Z") });
  for (const k of ["spieler", "gruppen", "eigeneKarten", "eigeneTitel", "rundenEinstellungen", "spielstaende", "theme", "stufe4", "animationen"]) {
    s.remove("letzteAenderung");
    assert.equal(s.set(k, []), true);
    assert.equal(s.get("letzteAenderung", null), "2026-12-12T10:00:00.000Z", k);
  }
  s.remove("letzteAenderung");
  for (const k of ["pin", "ageOk", "laufend", "letztesBackup"]) s.set(k, 1);
  assert.equal(s.get("letzteAenderung", null), null);
});

test("fehlgeschlagenes Schreiben setzt letzteAenderung nicht", () => {
  const b = memoryBackend();
  const kaputt = { ...b, setItem() { throw new Error("Quota"); } };
  const s = createStore(kaputt, { now: () => new Date("2026-12-12T10:00:00Z") });
  assert.equal(s.set("spieler", []), false);
  assert.equal(s.get("letzteAenderung", null), null);
});
