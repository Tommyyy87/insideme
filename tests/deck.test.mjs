import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createPlayer } from "../js/core/players.js";
import { TEMPO, createDeckState, drawCard, fillText } from "../js/core/deck.js";

const KARTEN = JSON.parse(readFileSync(new URL("./fixtures/cards.json", import.meta.url)));
const P = (id, geschlecht, mag, extra = {}) => createPlayer({ id, name: id, geschlecht, mag, ...extra });
const regeln = { nurPartnerAbStufe: null, tempo: "normal" };

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const draw = (over) => drawCard({ karten: KARTEN, art: "pflicht", stufe: 1, regeln, deckState: createDeckState(), rng: mulberry32(1), ...over });

const a = P("a", "m", ["m", "w", "d"]);
const b = P("b", "w", ["m", "w", "d"]);
const c = P("c", "d", ["m", "w", "d"]);

test("TEMPO hat genau die drei Gewichte", () => {
  assert.deepEqual(TEMPO, { gemuetlich: 1, normal: 2.5, schnell: 4 });
});

test("createDeckState startet leer", () => {
  assert.deepEqual(createDeckState(), { gezogen: [] });
});

test("Stufen- und Art-Filter", () => {
  for (let i = 0; i < 50; i++) {
    const r = draw({ stufe: 2, aktiv: a, spieler: [a, b, c], rng: mulberry32(i) });
    assert.equal(r.card.stufe, 2);
    assert.equal(r.card.art, "pflicht");
  }
});

test("minSpieler 3 bei 2 Spielern nie", () => {
  for (let i = 0; i < 50; i++) {
    const r = draw({ stufe: 2, aktiv: a, spieler: [a, b], rng: mulberry32(i) });
    assert.notEqual(r.card.id, "p2-gruppe3");
  }
});

test("Ausziehen-Karte nie bei kleidung 0, Stapel dann leer", () => {
  const nackt = P("n", "m", ["m", "w", "d"], { kleidung: 0 });
  assert.equal(draw({ stufe: 2, aktiv: nackt, spieler: [nackt, b] }), null);
});

test("Ausziehen wer=name braucht kleidung >= anzahl", () => {
  const eins = P("e", "m", ["m", "w", "d"], { kleidung: 1 });
  assert.equal(draw({ stufe: 2, aktiv: eins, spieler: [eins, b] }).card.id, "p2-ausziehen");
  const k = [{ ...KARTEN[3], auszieh: { wer: "name", anzahl: 2 } }];
  assert.equal(draw({ karten: k, stufe: 2, aktiv: eins, spieler: [eins, b] }), null);
});

test("nurNackt nur bei kleidung 0", () => {
  const nackt = P("n", "m", ["m", "w", "d"], { kleidung: 0 });
  const bekleidet = P("k", "m", ["m", "w", "d"], { kleidung: 3 });
  const nur = KARTEN.filter((k) => k.id === "p3-nackt");
  assert.equal(draw({ karten: nur, stufe: 3, aktiv: nackt, spieler: [nackt, b] }).card.id, "p3-nackt");
  assert.equal(draw({ karten: nur, stufe: 3, aktiv: bekleidet, spieler: [bekleidet, b] }), null);
});

test("nurNackt ohne aktive Person nie", () => {
  const k = [{ ...KARTEN[7], nurNackt: true }];
  assert.equal(draw({ karten: k, art: "aussage", aktiv: null, spieler: [a, b] }), null);
});

test("Partner-Ausziehen: Partner braucht genug Kleidung", () => {
  const arm = P("arm", "w", ["m", "w", "d"], { kleidung: 1 });
  const reich = P("reich", "w", ["m", "w", "d"], { kleidung: 2 });
  const nur = KARTEN.filter((k) => k.id === "p3-partner-aus");
  assert.equal(draw({ karten: nur, stufe: 3, aktiv: a, spieler: [a, arm] }), null);
  const r = draw({ karten: nur, stufe: 3, aktiv: a, spieler: [a, arm, reich] });
  assert.equal(r.partner.id, "reich");
});

test("Partner respektiert Vorlieben: Solo kommt, Partnerkarte nie", () => {
  const wahl = P("x", "m", ["w"]);
  const mann = P("y", "m", ["m", "w", "d"]);
  for (let i = 0; i < 50; i++) {
    const r = draw({ art: "pflicht", stufe: 1, aktiv: wahl, spieler: [wahl, mann], rng: mulberry32(i) });
    assert.equal(r, null, "Stufe 1 pflicht hat nur Partnerkarte");
    const w = draw({ art: "wahrheit", stufe: 1, aktiv: wahl, spieler: [wahl, mann], rng: mulberry32(i) });
    assert.equal(w.card.typ, "solo");
    assert.equal(w.partner, null);
  }
  const mix = [KARTEN[0], KARTEN[2]];
  const r = draw({ karten: mix.map((k) => ({ ...k, art: "pflicht" })), aktiv: wahl, spieler: [wahl, mann] });
  assert.equal(r.card.typ, "solo");
});

test("Partnerkarte liefert passenden Partner, nie aktive Person", () => {
  for (let i = 0; i < 30; i++) {
    const r = draw({ aktiv: a, spieler: [a, b, c], rng: mulberry32(i) });
    assert.equal(r.card.typ, "partner");
    assert.notEqual(r.partner.id, "a");
    assert.notEqual(r.zufall.id, "a");
  }
});

test("Partnerregel wird beachtet", () => {
  const x = P("x", "m", ["w"], { paarMit: "y" });
  const y = P("y", "w", ["m"], { paarMit: "x" });
  const z = P("z", "w", ["m"]);
  const r = draw({ aktiv: x, spieler: [x, y, z], regeln: { nurPartnerAbStufe: 1, tempo: "normal" } });
  assert.equal(r.partner.id, "y");
});

test("aussage ohne aktive Person: zufall aus allen", () => {
  const r = draw({ art: "aussage", aktiv: null, spieler: [a, b] });
  assert.equal(r.card.id, "a1");
  assert.equal(r.partner, null);
  assert.ok(["a", "b"].includes(r.zufall.id));
  assert.ok(r.text.includes(r.zufall.name));
});

test("keine Wiederholung bevor Stapel durch, dann Reset", () => {
  const ds = createDeckState();
  const seen = [];
  for (let i = 0; i < 2; i++) seen.push(draw({ art: "wahrheit", aktiv: a, spieler: [a, b], deckState: ds, rng: mulberry32(i) }).card.id);
  assert.equal(new Set(seen).size, 2);
  assert.deepEqual([...ds.gezogen].sort(), ["w1-solo", "w1-solo2"]);
  const dritte = draw({ art: "wahrheit", aktiv: a, spieler: [a, b], deckState: ds });
  assert.ok(dritte);
  assert.deepEqual(ds.gezogen, [dritte.card.id], "nur Karten dieser art/stufe zurückgesetzt");
});

test("Reset entfernt nur Karten der aktuellen art+stufe", () => {
  const ds = { gezogen: ["w1-solo", "w1-solo2", "p2-ausziehen"] };
  draw({ art: "wahrheit", aktiv: a, spieler: [a, b], deckState: ds });
  assert.ok(ds.gezogen.includes("p2-ausziehen"));
});

test("leerer Pool und fehlende Treffer liefern null", () => {
  assert.equal(draw({ karten: [], aktiv: a, spieler: [a, b] }), null);
  assert.equal(draw({ stufe: 4, aktiv: a, spieler: [a, b] }), null);
});

test("Spieler passt zu niemandem: Gruppen-/Solokarten kommen weiter", () => {
  const wahl = P("x", "m", ["d"]);
  const karten = [
    { ...KARTEN[2], id: "pk", stufe: 2 },
    { ...KARTEN[4], id: "gk", minSpieler: 2 },
  ];
  for (let i = 0; i < 30; i++) {
    const r = draw({ karten, stufe: 2, aktiv: wahl, spieler: [wahl, b], rng: mulberry32(i) });
    assert.equal(r.card.id, "gk");
    assert.equal(r.partner, null);
  }
});

test("Tempo gewichtet nur Ausziehen-Karten", () => {
  const anteil = (tempo) => {
    const rng = mulberry32(42);
    let n = 0;
    for (let i = 0; i < 1000; i++) {
      const r = drawCard({ karten: KARTEN, art: "pflicht", stufe: 2, aktiv: a, spieler: [a, b, c], regeln: { nurPartnerAbStufe: null, tempo }, deckState: createDeckState(), rng });
      if (r.card.auszieh) n++;
    }
    return n;
  };
  const langsam = anteil("gemuetlich");
  const schnell = anteil("schnell");
  assert.ok(schnell > langsam + 100, `${schnell} vs ${langsam}`);
  assert.ok(Math.abs(langsam / 1000 - 0.5) < 0.06, "gemuetlich: Gewicht 1 vs 1");
  assert.ok(Math.abs(schnell / 1000 - 0.8) < 0.06, "schnell: 4 vs 1");
});

test("{zufall} mit nur einer Person wird nie gezogen", () => {
  const k = [{ ...KARTEN[7], minSpieler: 1, art: "wahrheit", typ: "solo" }];
  assert.equal(draw({ karten: k, art: "wahrheit", aktiv: a, spieler: [a] }), null);
  assert.equal(draw({ karten: k, art: "wahrheit", aktiv: null, spieler: [a] }).zufall.id, "a");
});

test("{name} ohne aktive Person wird nie gezogen", () => {
  const k = [{ ...KARTEN[7], text: "{name} trinkt.", minSpieler: 1 }];
  assert.equal(draw({ karten: k, art: "aussage", aktiv: null, spieler: [a, b] }), null);
});

test("{partner} auf Gruppenkarte folgt der Partner-Eignung", () => {
  const k = [{ ...KARTEN[4], text: "{name} flüstert {partner} etwas zu.", minSpieler: 2 }];
  const wahl = P("x", "m", ["w"]);
  const mann = P("y", "m", ["m", "w", "d"]);
  assert.equal(draw({ karten: k, stufe: 2, aktiv: wahl, spieler: [wahl, mann] }), null);
  const r = draw({ karten: k, stufe: 2, aktiv: wahl, spieler: [wahl, mann, b] });
  assert.equal(r.partner.id, "b");
  assert.ok(!/\{/.test(r.text));
  assert.equal(draw({ karten: k, art: "pflicht", stufe: 2, aktiv: null, spieler: [a, b] }), null);
});

test("Reset greift nur, wenn er helfen kann", () => {
  const wahl = P("x", "m", ["d"]);
  const mann = P("y", "m", ["m", "w", "d"]);
  const ds = { gezogen: ["p1-partner", "p2-ausziehen"] };
  const karten = [KARTEN[2], KARTEN[3]];
  assert.equal(draw({ karten, art: "pflicht", stufe: 1, aktiv: wahl, spieler: [wahl, mann], deckState: ds }), null);
  assert.deepEqual(ds.gezogen, ["p1-partner", "p2-ausziehen"]);
});

test("fillText ersetzt alle Platzhalter", () => {
  const erwartet = "A und B und C und A";
  const text = "{name} und {partner} und {zufall} und {name}";
  assert.equal(fillText(text, { name: "A", partner: "B", zufall: "C" }), erwartet);
  assert.equal(fillText(text, { name: { name: "A" }, partner: { name: "B" }, zufall: { name: "C" } }), erwartet);
});
