import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateCard, newCard, parseBulk, mergeCardPool, ladeEigene, artenFuerSpiel, hatKartenFuerStufe } from "../js/core/customcards.js";
import { createPlayer } from "../js/core/players.js";
import { drawCard, createDeckState } from "../js/core/deck.js";

const ok = (over = {}) => ({ id: "eigen-1", art: "wahrheit", stufe: 2, typ: "solo", text: "Was war dein peinlichster Moment?", timer: null, minSpieler: 2, ...over });

test("gültige Karte hat keine Fehler; fehlendes aktiv zählt als an", () => {
  assert.deepEqual(validateCard(ok()), []);
  assert.deepEqual(validateCard(ok({ aktiv: false })), []);
});

test("Pflichtfelder und erlaubte Werte", () => {
  assert.notDeepEqual(validateCard(null), []);
  assert.notDeepEqual(validateCard(ok({ art: "quatsch" })), []);
  for (const stufe of [0, 5, 1.5, "2", null]) assert.notDeepEqual(validateCard(ok({ stufe })), [], String(stufe));
  for (const stufe of [1, 2, 3, 4]) assert.deepEqual(validateCard(ok({ stufe })), []);
  assert.notDeepEqual(validateCard(ok({ typ: "duo" })), []);
  assert.notDeepEqual(validateCard(ok({ text: "" })), []);
  assert.notDeepEqual(validateCard(ok({ text: "   " })), []);
  assert.notDeepEqual(validateCard(ok({ text: "x".repeat(301) })), []);
  assert.deepEqual(validateCard(ok({ text: "x".repeat(300) })), []);
  assert.notDeepEqual(validateCard(ok({ aktiv: "ja" })), []);
});

test("Fehlermeldungen sind deutsche Strings", () => {
  const errs = validateCard(ok({ art: "x", text: "" }));
  assert.ok(errs.length >= 2);
  for (const e of errs) assert.equal(typeof e, "string");
});

test("timer: null oder ganze Zahl 5–600; minSpieler 2–10; nurNackt boolean", () => {
  for (const timer of [null, 5, 600, 30]) assert.deepEqual(validateCard(ok({ timer })), []);
  for (const timer of [4, 601, 10.5, "30", undefined]) assert.notDeepEqual(validateCard(ok({ timer })), [], String(timer));
  for (const minSpieler of [2, 10]) assert.deepEqual(validateCard(ok({ minSpieler })), []);
  for (const minSpieler of [1, 11, 2.5, "2"]) assert.notDeepEqual(validateCard(ok({ minSpieler })), []);
  assert.deepEqual(validateCard(ok({ nurNackt: true })), []);
  assert.notDeepEqual(validateCard(ok({ nurNackt: "ja" })), []);
});

test("typ partner braucht {partner}; {partner} braucht typ partner oder auszieh.wer partner", () => {
  assert.notDeepEqual(validateCard(ok({ typ: "partner", text: "Küsst euch" })), []);
  assert.deepEqual(validateCard(ok({ typ: "partner", text: "{name} küsst {partner}" })), []);
  assert.notDeepEqual(validateCard(ok({ typ: "solo", text: "{name} küsst {partner}" })), []);
  assert.notDeepEqual(validateCard(ok({ typ: "gruppe", text: "{partner} kommt" })), []);
  assert.deepEqual(validateCard(ok({ art: "pflicht", typ: "solo", text: "{partner} zieht etwas aus", auszieh: { wer: "partner", anzahl: 1 } })), []);
});

test("auszieh: wer name|partner, anzahl 1–3", () => {
  assert.deepEqual(validateCard(ok({ art: "pflicht", auszieh: { wer: "name", anzahl: 3 } })), []);
  assert.notDeepEqual(validateCard(ok({ art: "pflicht", auszieh: { wer: "alle", anzahl: 1 } })), []);
  for (const anzahl of [0, 4, 1.5, "1"]) assert.notDeepEqual(validateCard(ok({ art: "pflicht", auszieh: { wer: "name", anzahl } })), []);
  assert.notDeepEqual(validateCard(ok({ art: "pflicht", auszieh: "ja" })), []);
});

test("aussage: typ solo oder gruppe, kein auszieh", () => {
  assert.deepEqual(validateCard(ok({ art: "aussage", text: "Ich hab noch nie getanzt." })), []);
  assert.deepEqual(validateCard(ok({ art: "aussage", typ: "gruppe", text: "Ich hab noch nie getanzt." })), []);
  assert.notDeepEqual(validateCard(ok({ art: "aussage", typ: "partner", text: "{partner}" })), []);
  assert.notDeepEqual(validateCard(ok({ art: "aussage", auszieh: { wer: "name", anzahl: 1 } })), []);
});

test("validateCard akzeptiert alle mitgelieferten Karten", () => {
  for (const f of ["wahrheit-oder-pflicht", "ich-hab-noch-nie"]) {
    for (const k of JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), "utf8"))) {
      assert.deepEqual(validateCard(k), [], k.id);
    }
  }
});

test("newCard: Defaults und eindeutige eigen-ID", () => {
  const a = newCard();
  const b = newCard({ text: "Hallo", stufe: 3, typ: "gruppe" });
  assert.match(a.id, /^eigen-./);
  assert.notEqual(a.id, b.id);
  assert.equal(a.stufe, 2);
  assert.equal(a.typ, "solo");
  assert.equal(a.timer, null);
  assert.equal(a.minSpieler, 2);
  assert.equal(a.aktiv, true);
  assert.equal(b.stufe, 3);
  assert.equal(b.typ, "gruppe");
  assert.equal(b.text, "Hallo");
  assert.ok(!("nurNackt" in a) && !("auszieh" in a));
});

test("parseBulk: eine Karte pro nicht-leerer Zeile, getrimmt, # ignoriert", () => {
  const text = "  Erste Frage \n\n   \n# Kommentar\nZweite Frage\r\nDritte";
  const cards = parseBulk(text, { art: "pflicht", stufe: 3 });
  assert.deepEqual(cards.map((c) => c.text), ["Erste Frage", "Zweite Frage", "Dritte"]);
  assert.ok(cards.every((c) => c.art === "pflicht" && c.stufe === 3 && c.aktiv === true));
  assert.equal(new Set(cards.map((c) => c.id)).size, 3);
  assert.deepEqual(parseBulk("", {}), []);
});

test("mergeCardPool: Modi, nur aktive eigene", () => {
  const bundled = [ok({ id: "b1" })];
  const eigene = [ok({ id: "eigen-a" }), ok({ id: "eigen-b", aktiv: false }), ok({ id: "eigen-c", aktiv: true })];
  assert.deepEqual(mergeCardPool(bundled, eigene, "mitgeliefert").map((c) => c.id), ["b1"]);
  assert.deepEqual(mergeCardPool(bundled, eigene, "eigene").map((c) => c.id), ["eigen-a", "eigen-c"]);
  assert.deepEqual(mergeCardPool(bundled, eigene, "gemischt").map((c) => c.id), ["b1", "eigen-a", "eigen-c"]);
  assert.deepEqual(mergeCardPool(bundled, [], "eigene"), []);
  assert.deepEqual(mergeCardPool(bundled, [], "gemischt").map((c) => c.id), ["b1"]);
});

test("ladeEigene: defensiv, verwirft ungültige Einträge", () => {
  assert.deepEqual(ladeEigene(null), []);
  assert.deepEqual(ladeEigene("x"), []);
  assert.deepEqual(ladeEigene({}), []);
  const gut = ok({ id: "eigen-g" });
  const out = ladeEigene([gut, null, 5, ok({ art: "x", id: "eigen-h" }), { id: "eigen-i" }, ok({ id: "eigen-g" })]);
  assert.deepEqual(out.map((c) => c.id), ["eigen-g"]);
  assert.equal(out[0].aktiv, true);
});

test("artenFuerSpiel und hatKartenFuerStufe", () => {
  assert.deepEqual(artenFuerSpiel("wahrheit-oder-pflicht"), ["wahrheit", "pflicht"]);
  assert.deepEqual(artenFuerSpiel("ich-hab-noch-nie"), ["aussage"]);
  assert.deepEqual(artenFuerSpiel("unbekannt"), []);
  const pool = [ok({ stufe: 2 }), ok({ id: "x", stufe: 4 })];
  assert.equal(hatKartenFuerStufe(pool, 2), true);
  assert.equal(hatKartenFuerStufe(pool, 3), false);
  assert.equal(hatKartenFuerStufe(pool, 4), true);
});

test("eigene Stufe-4-Karte wird von drawCard gezogen", () => {
  const spieler = [{ id: "1", name: "Anna", kleidung: 3 }, { id: "2", name: "Ben", kleidung: 3 }];
  const karten = mergeCardPool([], [newCard({ stufe: 4, text: "{name}, nenn eine Fantasie." })], "eigene");
  const r = drawCard({ karten, art: "wahrheit", stufe: 4, aktiv: spieler[0], spieler, regeln: {}, deckState: createDeckState(), rng: () => 0.1 });
  assert.equal(r.text, "Anna, nenn eine Fantasie.");
});

import { trenneEigene } from "../js/core/customcards.js";

test("trenneEigene: ungültige Einträge bleiben erhalten (Roh-Objekte unverändert)", () => {
  const kaputt = { id: "eigen-x", art: "zukunft", stufe: 9, text: "?" };
  const { gueltig, ungueltig } = trenneEigene([ok({ id: "eigen-1" }), kaputt, 5, ok({ id: "eigen-1" })]);
  assert.deepEqual(gueltig.map((c) => c.id), ["eigen-1"]);
  assert.equal(ungueltig.length, 3);
  assert.ok(ungueltig.includes(kaputt));
});

test("Speichern nach Umschalten behält ungültige Einträge", () => {
  const kaputt = { id: "eigen-x", art: "zukunft" };
  let { gueltig, ungueltig } = trenneEigene([ok({ id: "eigen-1" }), kaputt]);
  gueltig = gueltig.map((k) => (k.id === "eigen-1" ? { ...k, aktiv: false } : k));
  const gespeichert = JSON.parse(JSON.stringify([...gueltig, ...ungueltig]));
  assert.deepEqual(gespeichert.find((k) => k.id === "eigen-x"), kaputt);
  assert.equal(gespeichert.find((k) => k.id === "eigen-1").aktiv, false);
});

test("eigene Karten folgen den drawCard-Regeln", () => {
  const anna = createPlayer({ id: "1", name: "Anna", geschlecht: "w", kleidung: 3 });
  const ben = createPlayer({ id: "2", name: "Ben", geschlecht: "m", kleidung: 3 });
  const zieh = (card, spieler, aktiv, stufe = 2) =>
    drawCard({ karten: [card], art: card.art, stufe, aktiv, spieler, regeln: {}, deckState: createDeckState(), rng: () => 0.1 });
  const partner = newCard({ typ: "partner", text: "{name} küsst {partner}" });
  assert.equal(zieh(partner, [anna], anna), null);
  assert.ok(zieh(partner, [anna, ben], anna));
  const ausz = newCard({ art: "pflicht", typ: "partner", text: "{partner} zieht etwas aus", auszieh: { wer: "partner", anzahl: 2 } });
  assert.equal(zieh(ausz, [anna, { ...ben, kleidung: 1 }], anna), null);
  assert.ok(zieh(ausz, [anna, ben], anna));
  const nackt = newCard({ nurNackt: true, text: "{name}, nackt-Frage" });
  assert.equal(zieh(nackt, [anna, ben], anna), null);
  assert.ok(zieh(nackt, [{ ...anna, kleidung: 0 }, ben], { ...anna, kleidung: 0 }));
});
