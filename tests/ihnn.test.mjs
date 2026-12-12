import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createPlayer } from "../js/core/players.js";
import { createSession } from "../js/core/scoring.js";
import { start, naechsteKarte, abschliessen, resolveRound, bestaetigeErzaehlung, setStufe } from "../js/games/ich-hab-noch-nie.js";

const P = (id, kleidung = 3) => createPlayer({ id, name: id.toUpperCase(), kleidung });
const mk = (n = 3, kleidungen = [], einExtra = {}) => {
  const spieler = ["a", "b", "c", "d"].slice(0, n).map((id, i) => P(id, kleidungen[i] ?? 3));
  return createSession({ spieler, einstellungen: { punkteAn: true, ...einExtra } });
};
const opt = (extra = {}) => ({ folge: "trinken", erzaehlAn: false, runde: 1, ...extra });
const kleidung = (s, id) => s.spieler.find((p) => p.id === id).kleidung;

test("trinken: getrunken und Treffer gezählt, Kleidung unverändert", () => {
  const s0 = mk();
  const { session: s, erzaehler } = resolveRound(s0, ["a", "b"], opt(), () => 0.9);
  assert.equal(erzaehler, null);
  assert.equal(s.stats.a.getrunken, 1);
  assert.equal(s.stats.b.getrunken, 1);
  assert.equal(s.stats.c.getrunken, 0);
  assert.equal(kleidung(s, "a"), 3);
  assert.equal(s.stats.a.ihnnGetroffen, 1);
  assert.equal(s.stats.c.ihnnGetroffen, 0);
});

test("ihnnRunden zählt für alle, auch ohne Treffer; zug +1; Eingabe unverändert", () => {
  const s0 = mk();
  const { session: s } = resolveRound(s0, [], opt(), () => 0);
  assert.deepEqual(["a", "b", "c"].map((id) => s.stats[id].ihnnRunden), [1, 1, 1]);
  assert.equal(s.zug, 1);
  assert.equal(s0.zug, 0);
  assert.equal(s0.stats.a.ihnnRunden, 0);
});

test("ausziehen: Kleidung sinkt, kleidungVerloren zählt, kein Trinken", () => {
  const { session: s } = resolveRound(mk(), ["a"], opt({ folge: "ausziehen" }), () => 0.9);
  assert.equal(kleidung(s, "a"), 2);
  assert.equal(s.stats.a.kleidungVerloren, 1);
  assert.equal(s.stats.a.getrunken, 0);
});

test("ausziehen bei 0 Kleidung wird zu trinken", () => {
  const { session: s } = resolveRound(mk(3, [0, 3, 3]), ["a", "b"], opt({ folge: "ausziehen" }), () => 0.9);
  assert.equal(kleidung(s, "a"), 0);
  assert.equal(s.stats.a.getrunken, 1);
  assert.equal(s.stats.a.kleidungVerloren, 0);
  assert.equal(kleidung(s, "b"), 2);
  assert.equal(s.stats.b.getrunken, 0);
});

test("ausziehen bis 0 setzt ersteNacktZug wie scoring (zug nach Erhöhung)", () => {
  const s0 = mk(3, [1, 3, 3]);
  const { session: s } = resolveRound(s0, ["a"], opt({ folge: "ausziehen" }), () => 0.9);
  assert.equal(kleidung(s, "a"), 0);
  assert.equal(s.stats.a.ersteNacktZug, 1);
  const { session: s2 } = resolveRound(s, ["b"], opt({ folge: "ausziehen", runde: 2 }), () => 0.9);
  assert.equal(s2.stats.a.ersteNacktZug, 1);
  assert.equal(s2.stats.b.ersteNacktZug, null);
});

test("abwechselnd: gerade Runde ausziehen, ungerade trinken", () => {
  const ungerade = resolveRound(mk(), ["a"], opt({ folge: "abwechselnd", runde: 1 }), () => 0.9).session;
  assert.equal(ungerade.stats.a.getrunken, 1);
  assert.equal(kleidung(ungerade, "a"), 3);
  const gerade = resolveRound(mk(), ["a"], opt({ folge: "abwechselnd", runde: 2 }), () => 0.9).session;
  assert.equal(gerade.stats.a.getrunken, 0);
  assert.equal(kleidung(gerade, "a"), 2);
});

test("unbekannte und doppelte IDs werden ignoriert", () => {
  const { session: s } = resolveRound(mk(), ["a", "a", "zzz"], opt(), () => 0.9);
  assert.equal(s.stats.a.ihnnGetroffen, 1);
  assert.equal(s.stats.a.getrunken, 1);
});

test("Erzähl: nur aus Getroffenen, nur bei rng < 0.2", () => {
  const an = opt({ erzaehlAn: true });
  const treffer = resolveRound(mk(), ["b", "c"], an, () => 0);
  assert.equal(treffer.erzaehler, "b");
  const seq = [0.1, 0.99];
  const zweiter = resolveRound(mk(), ["b", "c"], an, () => seq.shift());
  assert.equal(zweiter.erzaehler, "c");
  assert.equal(resolveRound(mk(), ["b", "c"], an, () => 0.2).erzaehler, null);
  assert.equal(resolveRound(mk(), ["b", "c"], opt({ erzaehlAn: false }), () => 0).erzaehler, null);
});

test("keine Getroffenen: kein Erzähler", () => {
  assert.equal(resolveRound(mk(), [], opt({ erzaehlAn: true }), () => 0).erzaehler, null);
});

test("bestaetigeErzaehlung: +2 Punkte, rein", () => {
  const s0 = mk();
  const s = bestaetigeErzaehlung(s0, "b");
  assert.equal(s.punkte.b, 2);
  assert.equal(s0.punkte.b, 0);
  assert.equal(bestaetigeErzaehlung(s, "b").punkte.b, 4);
});

test("bestaetigeErzaehlung: Punkte aus -> unverändert; unbekannte ID -> unverändert", () => {
  const aus = mk(3, [], { punkteAn: false });
  assert.equal(bestaetigeErzaehlung(aus, "b").punkte.b, 0);
  const s = mk();
  assert.equal(bestaetigeErzaehlung(s, "nix"), s);
});

// ---- Spiel-Schnittstelle ----
const karten = [1, 2, 3].flatMap((st) =>
  Array.from({ length: 4 }, (_, i) => ({ id: `i${st}-${i}`, art: "aussage", stufe: st, typ: "solo", text: `Ich hab noch nie ${st}-${i}`, timer: null, minSpieler: 2 })),
);
const setup = (n = 3, regelnExtra = {}, kk = karten) => {
  const ctx = { karten: kk, regeln: { stufe: 1, autoSteigen: false, ihnnFolge: "trinken", erzaehlAn: false, ...regelnExtra }, rng: () => 0 };
  return { state: start(mk(n), ctx), ctx };
};

test("start: Anfangszustand", () => {
  const { state } = setup();
  assert.equal(state.aktuelleKarte, null);
  assert.equal(state.stufe, 1);
  assert.equal(state.aussagen, 0);
  assert.equal(state.runden, 0);
});

test("naechsteKarte zieht Aussage der Stufe; wiederholter Aufruf liefert dieselbe", () => {
  const { state, ctx } = setup();
  const r = naechsteKarte(state, null, ctx);
  assert.ok(r.anzeige.text.startsWith("Ich hab noch nie"));
  assert.equal(r.anzeige.stufe, 1);
  assert.equal(r.anzeige.titel, "Ich hab noch nie");
  assert.equal(naechsteKarte(r.state, null, ctx).anzeige.text, r.anzeige.text);
});

test("naechsteKarte: keine Karte -> anzeige null", () => {
  const { state, ctx } = setup(3, {}, []);
  const r = naechsteKarte(state, null, ctx);
  assert.equal(r.anzeige, null);
  assert.equal(r.state, state);
});

test("abschliessen: wertet Runde aus, setzt Karte zurück, zählt Aussagen", () => {
  const { state, ctx } = setup();
  const { state: s1 } = naechsteKarte(state, null, ctx);
  const r = abschliessen(s1, { getroffenIds: ["a", "c"] }, ctx);
  assert.equal(r.state.aktuelleKarte, null);
  assert.equal(r.state.aussagen, 1);
  assert.equal(r.state.session.stats.a.getrunken, 1);
  assert.equal(r.state.session.stats.b.ihnnRunden, 1);
  assert.equal(r.erzaehler, null);
  assert.match(r.meldung, /A und C trinken/);
});

test("abschliessen ohne offene Karte ändert nichts", () => {
  const { state, ctx } = setup();
  assert.equal(abschliessen(state, { getroffenIds: ["a"] }, ctx).state, state);
});

test("abschliessen nutzt ihnnFolge aus ctx und abwechselnd nach Aussage-Nummer", () => {
  const { state, ctx } = setup(3, { ihnnFolge: "abwechselnd" });
  let s = naechsteKarte(state, null, ctx).state;
  s = abschliessen(s, { getroffenIds: ["a"] }, ctx).state; // Aussage 1: trinken
  assert.equal(s.session.stats.a.getrunken, 1);
  s = naechsteKarte(s, null, ctx).state;
  s = abschliessen(s, { getroffenIds: ["a"] }, ctx).state; // Aussage 2: ausziehen
  assert.equal(kleidung(s.session, "a"), 2);
});

test("abschliessen liefert Erzähler bei erzaehlAn", () => {
  const { state, ctx } = setup(3, { erzaehlAn: true });
  const s = naechsteKarte(state, null, ctx).state;
  assert.equal(abschliessen(s, { getroffenIds: ["b"] }, ctx).erzaehler, "b");
});

test("autoSteigen: +1 Stufe nach 2 vollen Runden (je Spieleranzahl Aussagen), Deckel 3", () => {
  const { state, ctx } = setup(2, { autoSteigen: true });
  let s = state;
  const stufen = [];
  for (let i = 0; i < 12; i++) {
    s = naechsteKarte(s, null, ctx).state;
    s = abschliessen(s, { getroffenIds: [] }, ctx).state;
    stufen.push(s.stufe);
  }
  assert.deepEqual(stufen, [1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3]);
});

test("ohne autoSteigen bleibt die Stufe", () => {
  const { state, ctx } = setup(2);
  let s = state;
  for (let i = 0; i < 8; i++) {
    s = abschliessen(naechsteKarte(s, null, ctx).state, { getroffenIds: [] }, ctx).state;
  }
  assert.equal(s.stufe, 1);
});

test("setStufe wie bei Wahrheit oder Pflicht", () => {
  const { state } = setup();
  assert.equal(setStufe(state, 2).stufe, 2);
  assert.equal(setStufe(state, 4).stufe, 1);
  assert.equal(setStufe(state, 4, { stufe4: true }).stufe, 4);
});

// ---- Kartendaten ----
test("data/ich-hab-noch-nie.json: Testkarten gültig", () => {
  const k = JSON.parse(readFileSync(new URL("../data/ich-hab-noch-nie.json", import.meta.url), "utf8"));
  assert.ok(k.length >= 10);
  assert.equal(new Set(k.map((c) => c.id)).size, k.length);
  for (const c of k) {
    assert.equal(c.art, "aussage");
    assert.ok([1, 2, 3].includes(c.stufe));
    assert.ok(["solo", "gruppe"].includes(c.typ));
    assert.ok(c.text.startsWith("Ich hab noch nie"));
    assert.equal(c.timer, null);
    assert.ok(c.minSpieler >= 2);
  }
  assert.ok(k.some((c) => c.minSpieler >= 3));
  for (const st of [1, 2, 3]) assert.ok(k.some((c) => c.stufe === st));
});

test("ungültige ihnnFolge fällt auf trinken zurück", () => {
  const { state, ctx } = setup(3, { ihnnFolge: "quatsch" });
  const s = abschliessen(naechsteKarte(state, null, ctx).state, { getroffenIds: ["a"] }, ctx).state;
  assert.equal(s.session.stats.a.getrunken, 1);
  assert.equal(kleidung(s.session, "a"), 3);
});
