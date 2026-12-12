import { test } from "node:test";
import assert from "node:assert/strict";
import { createPlayer, canPair, eligiblePartners } from "../js/core/players.js";

const P = (id, geschlecht, mag, extra = {}) => createPlayer({ id, name: id, geschlecht, mag, ...extra });
const ids = (list) => list.map((p) => p.id);
const keine = { nurPartnerAbStufe: null };

test("canPair: Person passt nie zu sich selbst", () => {
  const a = P("a", "m", ["m", "w", "d"]);
  assert.equal(canPair(a, a, 1, keine), false);
  assert.equal(canPair(a, { ...a }, 1, keine), false);
});

test("canPair: Vorlieben müssen beidseitig passen", () => {
  const a = P("a", "m", ["w"]);
  const b = P("b", "w", ["m"]);
  const c = P("c", "w", ["w"]);
  const d = P("d", "m", ["w"]);
  assert.equal(canPair(a, b, 1, keine), true);
  assert.equal(canPair(b, a, 1, keine), true);
  assert.equal(canPair(a, c, 1, keine), false, "c mag a nicht");
  assert.equal(canPair(c, a, 1, keine), false, "a mag c's Geschlecht... c mag nur w, a ist m");
  assert.equal(canPair(a, d, 1, keine), false, "a mag keine m");
});

test("canPair: Partnerregel ab Stufe 2", () => {
  const a = P("a", "m", ["w"], { paarMit: "b" });
  const b = P("b", "w", ["m"], { paarMit: "a" });
  const c = P("c", "w", ["m"]);
  const regeln = { nurPartnerAbStufe: 2 };
  assert.equal(canPair(a, c, 1, regeln), true);
  assert.equal(canPair(a, c, 2, regeln), false);
  assert.equal(canPair(a, c, 3, regeln), false);
  assert.equal(canPair(a, b, 2, regeln), true);
  assert.equal(canPair(a, b, 3, regeln), true);
});

test("canPair: Partnerregel gilt auch für Stufe 4", () => {
  const a = P("a", "m", ["w"], { paarMit: "b" });
  const b = P("b", "w", ["m"], { paarMit: "a" });
  const c = P("c", "w", ["m"]);
  const regeln = { nurPartnerAbStufe: 3 };
  assert.equal(canPair(a, c, 2, regeln), true);
  assert.equal(canPair(a, c, 3, regeln), false);
  assert.equal(canPair(a, c, 4, regeln), false);
  assert.equal(canPair(a, b, 4, regeln), true);
  assert.equal(canPair(a, c, 4, keine), true);
});

test("canPair: Paar muss auch Vorlieben erfüllen", () => {
  const a = P("a", "m", ["m"], { paarMit: "b" });
  const b = P("b", "w", ["m"], { paarMit: "a" });
  assert.equal(canPair(a, b, 2, { nurPartnerAbStufe: 2 }), false);
});

test("eligiblePartners: ohne Regel alle passenden, nie aktive Person", () => {
  const a = P("a", "m", ["w", "d"]);
  const b = P("b", "w", ["m"]);
  const c = P("c", "d", ["m", "d"]);
  const d = P("d", "m", ["m"]);
  const e = P("e", "w", ["w"]);
  const alle = [a, b, c, d, e];
  assert.deepEqual(ids(eligiblePartners(a, alle, 1, keine, { brauchtKleidung: false })), ["b", "c"]);
});

test("eligiblePartners: Partnerregel Stufe 2/3 nur Paar", () => {
  const a = P("a", "m", ["w"], { paarMit: "b" });
  const b = P("b", "w", ["m"], { paarMit: "a" });
  const c = P("c", "w", ["m"]);
  const alle = [a, b, c];
  const regeln = { nurPartnerAbStufe: 2 };
  const opt = { brauchtKleidung: false };
  assert.deepEqual(ids(eligiblePartners(a, alle, 1, regeln, opt)), ["b", "c"]);
  assert.deepEqual(ids(eligiblePartners(a, alle, 2, regeln, opt)), ["b"]);
  assert.deepEqual(ids(eligiblePartners(a, alle, 3, regeln, opt)), ["b"]);
  assert.deepEqual(ids(eligiblePartners(a, alle, 4, regeln, opt)), ["b"]);
});

test("eligiblePartners: ohne Paar bei aktiver Regel leer", () => {
  const a = P("a", "m", ["w"]);
  const c = P("c", "w", ["m"]);
  const regeln = { nurPartnerAbStufe: 2 };
  assert.deepEqual(eligiblePartners(a, [a, c], 2, regeln, { brauchtKleidung: false }), []);
  assert.deepEqual(eligiblePartners(a, [a, c], 4, regeln, { brauchtKleidung: false }), []);
});

test("eligiblePartners: brauchtKleidung filtert kleidung 0", () => {
  const a = P("a", "m", ["w"]);
  const b = P("b", "w", ["m"], { kleidung: 0 });
  const c = P("c", "w", ["m"], { kleidung: 2 });
  assert.deepEqual(ids(eligiblePartners(a, [a, b, c], 1, keine, { brauchtKleidung: true })), ["c"]);
  assert.deepEqual(ids(eligiblePartners(a, [a, b, c], 1, keine, { brauchtKleidung: false })), ["b", "c"]);
});

test("eligiblePartners: einzelne Person im Spiel → leer", () => {
  const a = P("a", "m", ["m", "w", "d"]);
  assert.deepEqual(eligiblePartners(a, [a], 1, keine, { brauchtKleidung: false }), []);
});

test("eligiblePartners: verändert Eingaben nicht", () => {
  const a = P("a", "m", ["w"], { paarMit: "b" });
  const b = P("b", "w", ["m"], { paarMit: "a" });
  const alle = [a, b];
  const snap = JSON.stringify(alle);
  const regeln = Object.freeze({ nurPartnerAbStufe: 2 });
  const res = eligiblePartners(a, alle, 2, regeln, { brauchtKleidung: true });
  assert.equal(JSON.stringify(alle), snap);
  assert.notEqual(res, alle);
});
