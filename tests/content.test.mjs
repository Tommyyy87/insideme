import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateCard } from "../js/core/customcards.js";

const lade = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), "utf8"));
const WOP = lade("wahrheit-oder-pflicht");
const IHNN = lade("ich-hab-noch-nie");
const ALLE = [...WOP, ...IHNN];
const stufe = (karten, s) => karten.filter((k) => k.stufe === s);

test("jede mitgelieferte Karte besteht validateCard", () => {
  for (const k of ALLE) assert.deepEqual(validateCard(k), [], k.id);
});

test("IDs eindeutig über beide Dateien, mit Präfix wop- bzw. ihnn-", () => {
  assert.equal(new Set(ALLE.map((k) => k.id)).size, ALLE.length);
  for (const k of WOP) assert.match(k.id, /^wop-/, k.id);
  for (const k of IHNN) assert.match(k.id, /^ihnn-/, k.id);
});

test("Spielarten passen zur Datei, keine Stufe 4", () => {
  for (const k of WOP) assert.ok(["wahrheit", "pflicht"].includes(k.art), k.id);
  for (const k of IHNN) assert.equal(k.art, "aussage", k.id);
  for (const k of ALLE) assert.ok([1, 2, 3].includes(k.stufe), k.id);
});

test("keine doppelten Texte", () => {
  const norm = (t) => t.toLowerCase().replace(/\s+/g, " ").trim();
  assert.equal(new Set(ALLE.map((k) => norm(k.text))).size, ALLE.length);
});

test("Wahrheit oder Pflicht: je Stufe ≥ 45 Karten, je Art ≥ 20", () => {
  for (const s of [1, 2, 3]) {
    const k = stufe(WOP, s);
    assert.ok(k.length >= 45, `Stufe ${s}: ${k.length}`);
    assert.ok(k.filter((c) => c.art === "wahrheit").length >= 20, `Stufe ${s} wahrheit`);
    assert.ok(k.filter((c) => c.art === "pflicht").length >= 20, `Stufe ${s} pflicht`);
  }
});

test("Wahrheit oder Pflicht: Typen gemischt, Timer vorhanden", () => {
  for (const s of [1, 2, 3]) for (const t of ["solo", "partner", "gruppe"]) {
    assert.ok(stufe(WOP, s).some((k) => k.typ === t), `Stufe ${s} ${t}`);
  }
  assert.ok(WOP.filter((k) => k.timer !== null).length >= 15);
  for (const k of WOP.filter((c) => c.typ === "gruppe")) assert.ok(k.minSpieler >= 3, k.id);
});

test("Ausziehen-Karten: Stufe 2 und 3 je ≥ 12 mit wer name und ≥ 6 mit wer partner, Stufe 1 keine", () => {
  for (const s of [2, 3]) {
    const k = stufe(WOP, s);
    assert.ok(k.filter((c) => c.auszieh?.wer === "name").length >= 12, `Stufe ${s} name`);
    assert.ok(k.filter((c) => c.auszieh?.wer === "partner").length >= 6, `Stufe ${s} partner`);
  }
  assert.equal(stufe(WOP, 1).filter((c) => c.auszieh).length, 0);
  for (const k of WOP.filter((c) => c.auszieh)) assert.equal(k.art, "pflicht", k.id);
});

test("mindestens 4 nurNackt-Karten", () => {
  assert.ok(WOP.filter((k) => k.nurNackt === true).length >= 4);
});

test("Ich hab noch nie: je Stufe ≥ 35, nur solo/gruppe, ohne Timer und Platzhalter", () => {
  for (const s of [1, 2, 3]) assert.ok(stufe(IHNN, s).length >= 35, `Stufe ${s}`);
  for (const k of IHNN) {
    assert.ok(["solo", "gruppe"].includes(k.typ), k.id);
    assert.ok(k.text.startsWith("Ich hab noch nie"), k.id);
    assert.equal(k.timer, null, k.id);
    assert.ok(!/\{/.test(k.text), k.id);
    if (k.typ === "gruppe") assert.ok(k.minSpieler >= 3, k.id);
  }
});

test("Platzhalter: {partner} nur bei Partner-Karten oder Ausziehen des Partners, nur bekannte Platzhalter", () => {
  for (const k of ALLE) {
    if (k.text.includes("{partner}")) assert.ok(k.typ === "partner" || k.auszieh?.wer === "partner", k.id);
    if (k.typ === "partner") assert.ok(k.text.includes("{partner}"), k.id);
    for (const m of k.text.match(/\{[^}]*\}/g) ?? []) assert.ok(["{name}", "{partner}", "{zufall}"].includes(m), `${k.id}: ${m}`);
    assert.ok(!/[{}]/.test(k.text.replace(/\{(name|partner|zufall)\}/g, "")), k.id);
  }
});


test("Texte, in denen Kleidung ausgezogen wird, tragen auszieh-Metadaten", () => {
  const AUSZIEHEN = /\bzieh\w*\b[^.]*\baus\b|ausziehen|abstreif\w*|streift\b[^.]*\bab\b|abnehm\w*|nimmt\b[^.]*\bab\b|ablege\w*|\blegt\b[^.]*\bab\b|ablegt|öffnet\b[^.]*kleidungsst/i;
  for (const k of WOP.filter((c) => c.art === "pflicht" && AUSZIEHEN.test(c.text))) assert.ok(k.auszieh, `${k.id}: ${k.text}`);
});

test("keine zwei Texte beginnen mit denselben 40 normalisierten Zeichen", () => {
  const norm = (t) => t.toLowerCase().replace(/[^a-zäöüß0-9{}]+/g, " ").trim().slice(0, 40);
  const seen = new Map();
  for (const k of ALLE) {
    const n = norm(k.text);
    assert.ok(!seen.has(n), `${k.id} und ${seen.get(n)} beginnen gleich`);
    seen.set(n, k.id);
  }
});

test("keine Bewertung von Personen mit Zahlen oder Noten", () => {
  for (const k of ALLE) {
    assert.ok(!/\b(Note|Noten|Wertung|Punkte?) von \d|\d\s*bis\s*\d+|Haltungsnote|bewertet\b[^.]*\bmit\b/i.test(k.text), `${k.id}: ${k.text}`);
  }
});

test("Partnerkarten für zwei Personen sprechen nie von einer Runde, die zuschaut oder zählt", () => {
  for (const k of WOP.filter((c) => c.typ === "partner" && c.minSpieler === 2)) assert.doesNotMatch(k.text, /\b(die|der) Runde\b|\balle\b/i, k.id);
});

test("Fragen nach „wem in der Runde“ brauchen mindestens drei Personen", () => {
  for (const id of ["wop-2-w10", "wop-2-w17", "wop-3-w08"]) assert.ok(WOP.find((k) => k.id === id).minSpieler >= 3, id);
});

test("wop-3-p03 und wop-3-p25: zu zweit spielbar, Metadaten stimmen", () => {
  const p03 = WOP.find((k) => k.id === "wop-3-p03");
  const p25 = WOP.find((k) => k.id === "wop-3-p25");
  assert.equal(p03.minSpieler, 2); assert.equal(p03.nurNackt, true); assert.equal(p03.auszieh, undefined);
  assert.equal(p25.minSpieler, 2); assert.deepEqual(p25.auszieh, { wer: "partner", anzahl: 1 });
  assert.match(p03.text, /\{name\} leise bis zwanzig zählt/);
});
