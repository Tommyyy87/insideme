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
