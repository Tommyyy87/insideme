import { test } from "node:test";
import assert from "node:assert/strict";
import { createPlayer, validatePlayer, setPair } from "../js/core/players.js";

test("createPlayer setzt Defaults und eindeutige IDs", () => {
  const a = createPlayer({ name: "Anna", geschlecht: "w" });
  const b = createPlayer({ name: "Ben", geschlecht: "m" });
  assert.deepEqual(a.mag, ["m", "w", "d"]);
  assert.equal(a.kleidung, 5);
  assert.equal(a.paarMit, null);
  assert.ok(a.id && a.id !== b.id);
});

test("createPlayer übernimmt Angaben und kopiert mag", () => {
  const mag = ["w"];
  const p = createPlayer({ name: "X", geschlecht: "d", mag, kleidung: 2, id: "fix" });
  mag.push("m");
  assert.deepEqual(p.mag, ["w"]);
  assert.equal(p.kleidung, 2);
  assert.equal(p.id, "fix");
});

test("validatePlayer meldet leeren Namen und Kleidung außerhalb 0–10", () => {
  assert.deepEqual(validatePlayer(createPlayer({ name: "Anna", geschlecht: "w" })), []);
  assert.equal(validatePlayer(createPlayer({ name: "  ", geschlecht: "w" })).length, 1);
  assert.equal(validatePlayer(createPlayer({ name: "A", geschlecht: "w", kleidung: 11 })).length, 1);
  assert.equal(validatePlayer(createPlayer({ name: "A", geschlecht: "w", kleidung: -1 })).length, 1);
  assert.equal(validatePlayer(createPlayer({ name: "A", geschlecht: "w", kleidung: 2.5 })).length, 1);
});

test("validatePlayer meldet ungültiges Geschlecht und leeres mag", () => {
  assert.ok(validatePlayer({ ...createPlayer({ name: "A", geschlecht: "w" }), geschlecht: "x" }).length >= 1);
  assert.ok(validatePlayer({ ...createPlayer({ name: "A", geschlecht: "w" }), mag: [] }).length >= 1);
});

test("setPair setzt beidseitig; neues Paar löst altes", () => {
  const [A, B, C] = ["A", "B", "C"].map((n) => createPlayer({ name: n, geschlecht: "d", id: n }));
  let ps = setPair([A, B, C], "A", "B");
  assert.equal(ps[0].paarMit, "B");
  assert.equal(ps[1].paarMit, "A");
  ps = setPair(ps, "A", "C");
  assert.equal(ps.find((p) => p.id === "A").paarMit, "C");
  assert.equal(ps.find((p) => p.id === "B").paarMit, null);
  assert.equal(ps.find((p) => p.id === "C").paarMit, "A");
});

test("setPair mit null löst Paar, mutiert Eingabe nicht", () => {
  const [A, B] = ["A", "B"].map((n) => createPlayer({ name: n, geschlecht: "d", id: n }));
  const paired = setPair([A, B], "A", "B");
  assert.equal(A.paarMit, null);
  const solo = setPair(paired, "A", null);
  assert.equal(solo[0].paarMit, null);
  assert.equal(solo[1].paarMit, null);
});

test("setPair: Partner, der schon vergeben ist, löst dessen alten Partner", () => {
  const ps0 = ["A", "B", "C"].map((n) => createPlayer({ name: n, geschlecht: "d", id: n }));
  const ps = setPair(setPair(ps0, "B", "C"), "A", "C");
  assert.equal(ps.find((p) => p.id === "B").paarMit, null);
  assert.equal(ps.find((p) => p.id === "C").paarMit, "A");
});

test("setPair ignoriert sich selbst als Partner", () => {
  const ps = ["A"].map((n) => createPlayer({ name: n, geschlecht: "d", id: n }));
  assert.equal(setPair(ps, "A", "A")[0].paarMit, null);
});

import { spielbareSpieler, partnerWarnung } from "../js/core/players.js";

test("createPlayer weitet ein vorhandenes, aber ungültiges mag nie aus", () => {
  assert.deepEqual(createPlayer({ name: "A", geschlecht: "w", mag: ["w", "x", 5] }).mag, ["w"]);
  const leer = createPlayer({ name: "A", geschlecht: "w", mag: ["x"] });
  assert.deepEqual(leer.mag, []);
  assert.equal(validatePlayer(leer).length, 1, "ohne gültigen Eintrag ist der Spieler ungültig");
  assert.deepEqual(createPlayer({ name: "A", geschlecht: "w", mag: [] }).mag, []);
  assert.deepEqual(createPlayer({ name: "A", geschlecht: "w", mag: "m" }).mag, ["m", "w", "d"], "kein Array -> Standard");
  assert.deepEqual(createPlayer({ name: "A", geschlecht: "w" }).mag, ["m", "w", "d"]);
});

test("spielbareSpieler trennt gültige von ungültigen und nennt deren Namen", () => {
  const roh = [
    { id: "1", name: "Anna", geschlecht: "w", mag: ["m"], kleidung: 3 },
    { id: "2", name: "Ben", geschlecht: "m", mag: ["q"], kleidung: 3 },
    { id: "3", name: "  ", geschlecht: "m", mag: ["w"], kleidung: 3 },
    { id: "4", name: "Cy", geschlecht: "m", mag: ["w"], kleidung: 99 },
    42,
  ];
  const { gueltig, verworfen } = spielbareSpieler(roh);
  assert.deepEqual(gueltig.map((p) => p.id), ["1"]);
  assert.deepEqual(verworfen.map((v) => v.name), ["Ben", "Unbenannt", "Cy", "Unbenannt"]);
  assert.ok(verworfen.every((v) => v.fehler.length > 0));
  assert.deepEqual(spielbareSpieler(null), { gueltig: [], verworfen: [] });
});

test("partnerWarnung: nur bei aktivem „nur Partner“ und ohne vollständiges Paar in der Runde", () => {
  const P = (id, paarMit = null) => createPlayer({ id, name: id, paarMit });
  assert.equal(partnerWarnung([P("a"), P("b")], null), null);
  assert.equal(partnerWarnung([P("a", "x"), P("b")], 2), "Niemand hat seinen Partner in der Runde – Partnerkarten fallen ab Stufe 2 weg.");
  assert.match(partnerWarnung([P("a"), P("b")], 3), /ab Stufe 3 weg/);
  assert.equal(partnerWarnung([P("a", "b"), P("b", "a"), P("c")], 2), null);
  assert.equal(partnerWarnung([P("a", "b"), P("c")], 2) === null, false, "Partner b nicht dabei");
});
