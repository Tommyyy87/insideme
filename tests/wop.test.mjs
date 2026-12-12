import { test } from "node:test";
import assert from "node:assert/strict";
import { createPlayer } from "../js/core/players.js";
import { createSession } from "../js/core/scoring.js";
import { start, naechsteKarte, abschliessen, setStufe, mehrheitGelogen } from "../js/games/wahrheit-oder-pflicht.js";

const P = (id, kleidung = 5) => createPlayer({ id, name: id.toUpperCase(), kleidung });
const ein = (extra = {}) => ({ punkteAn: true, jokerProPerson: 3, strafeFrei: false, ...extra });
const mkCard = (art, stufe, n = 1) =>
  Array.from({ length: n }, (_, i) => ({ id: `${art}${stufe}-${i}`, art, stufe, typ: "solo", text: `${art} ${stufe} {name}`, timer: null, minSpieler: 2 }));
const alleKarten = [1, 2, 3].flatMap((s) => [...mkCard("wahrheit", s, 20), ...mkCard("pflicht", s, 20)]);
const regeln = (extra = {}) => ({ stufe: 1, autoSteigen: false, nurPartnerAbStufe: null, tempo: "normal", ...extra });
const setup = (n = 3, einExtra = {}, regelnExtra = {}, karten = alleKarten) => {
  const spieler = ["a", "b", "c", "d"].slice(0, n).map((id) => P(id));
  const session = createSession({ spieler, einstellungen: ein(einExtra) });
  const ctx = { karten, regeln: regeln(regelnExtra), rng: () => 0 };
  return { state: start(session, ctx), ctx };
};
const zug = (state, ctx, art = "pflicht", aktion = "erledigt") => {
  const { state: s1 } = naechsteKarte(state, art, ctx);
  return abschliessen(s1, aktion, ctx).state;
};

test("start: Anfangszustand", () => {
  const { state } = setup();
  assert.equal(state.aktivIndex, 0);
  assert.equal(state.aktuelleKarte, null);
  assert.equal(state.stufe, 1);
  assert.deepEqual(state.deckState.gezogen, []);
});

test("reihum: aktivIndex rotiert bei 3 Spielern", () => {
  let { state, ctx } = setup(3);
  const seq = [];
  for (let i = 0; i < 6; i++) {
    state = zug(state, ctx);
    seq.push(state.aktivIndex);
  }
  assert.deepEqual(seq, [1, 2, 0, 1, 2, 0]);
});

test("naechsteKarte liefert Anzeige mit Titel, Text mit Namen, Aktionen", () => {
  const { state, ctx } = setup(3);
  const { anzeige, state: s1 } = naechsteKarte(state, "wahrheit", ctx);
  assert.equal(anzeige.titel, "Wahrheit");
  assert.match(anzeige.text, /^wahrheit 1 A$/);
  assert.equal(anzeige.timer, null);
  assert.deepEqual(anzeige.aktionen, ["erledigt", "joker", "strafe", "gelogen"]);
  assert.ok(s1.aktuelleKarte);
  assert.notEqual(s1, state);
  assert.equal(state.aktuelleKarte, null, "Eingabe bleibt unverändert");
});

test("Pflicht-Karte hat kein „gelogen“", () => {
  const { state, ctx } = setup(3);
  assert.deepEqual(naechsteKarte(state, "pflicht", ctx).anzeige.aktionen, ["erledigt", "joker", "strafe"]);
});

test("Zufall wählt die Art per rng und gibt +1 Bonus", () => {
  let { state, ctx } = setup(3);
  const werte = [0.1, 0.9];
  let i = 0;
  const seq = { ...ctx, rng: () => (i < werte.length ? werte[i++] : 0) };
  let r = naechsteKarte(state, "zufall", seq);
  assert.equal(r.anzeige.titel, "Wahrheit");
  assert.equal(r.anzeige.bonus, true);
  const res = abschliessen(r.state, "erledigt", seq);
  assert.equal(res.state.session.punkte.a, 2); // Stufe 1 + Bonus
  i = 1;
  r = naechsteKarte(res.state, "zufall", seq);
  assert.equal(r.anzeige.titel, "Pflicht");
  assert.equal(r.anzeige.bonus, true);
});

test("Zufall ohne passende Karte der gewürfelten Art nimmt die andere Art", () => {
  const { state, ctx } = setup(3, {}, {}, mkCard("pflicht", 1, 3));
  const r = naechsteKarte(state, "zufall", { ...ctx, rng: () => 0.1 });
  assert.equal(r.anzeige.titel, "Pflicht");
});

test("ohne Zufall kein Bonus", () => {
  const { state, ctx } = setup(3);
  const r = naechsteKarte(state, "pflicht", ctx);
  assert.equal(r.anzeige.bonus, false);
  assert.equal(abschliessen(r.state, "erledigt", ctx).state.session.punkte.a, 1);
});

test("autoSteigen: +1 Stufe nach je 2 vollen Runden, nie über 3", () => {
  let { state, ctx } = setup(2, {}, { autoSteigen: true });
  const stufen = [];
  for (let i = 0; i < 20; i++) {
    state = zug(state, ctx);
    stufen.push(state.stufe);
  }
  assert.deepEqual(stufen.slice(0, 3), [1, 1, 1]);
  assert.equal(stufen[3], 2); // nach 4 Zügen = 2 volle Runden
  assert.equal(stufen[7], 3);
  assert.equal(Math.max(...stufen), 3);
});

test("ohne autoSteigen bleibt die Stufe", () => {
  let { state, ctx } = setup(2);
  for (let i = 0; i < 12; i++) state = zug(state, ctx);
  assert.equal(state.stufe, 1);
});

test("Joker ohne Joker: Meldung, kein Weiterschalten, Karte bleibt", () => {
  const { state, ctx } = setup(3, { jokerProPerson: 0 });
  const { state: s1 } = naechsteKarte(state, "pflicht", ctx);
  const res = abschliessen(s1, "joker", ctx);
  assert.equal(res.meldung, "Keine Joker mehr");
  assert.equal(res.state.aktivIndex, 0);
  assert.ok(res.state.aktuelleKarte);
  assert.equal(res.state.session, s1.session);
});

test("Joker mit Joker: verbraucht, weiter, 0 Punkte", () => {
  const { state, ctx } = setup(3);
  const s = zug(state, ctx, "pflicht", "joker");
  assert.equal(s.session.joker.a, 2);
  assert.equal(s.session.punkte.a, 0);
  assert.equal(s.aktivIndex, 1);
  assert.equal(s.aktuelleKarte, null);
});

test("Strafe zieht ein Teil aus; strafeWahl trinken bei freier Wahl", () => {
  let { state, ctx } = setup(3);
  let s = zug(state, ctx, "pflicht", "strafe");
  assert.equal(s.session.spieler[0].kleidung, 4);
  ({ state, ctx } = setup(3, { strafeFrei: true }));
  const { state: s1 } = naechsteKarte(state, "pflicht", ctx);
  const res = abschliessen(s1, { ergebnis: "strafe", strafeWahl: "trinken" }, ctx);
  assert.equal(res.state.session.spieler[0].kleidung, 5);
  assert.equal(res.state.session.stats.a.getrunken, 1);
});

test("gelogen: Punkte der Karte minus 1", () => {
  const { state, ctx } = setup(3, {}, { stufe: 3 });
  const s = zug(state, ctx, "wahrheit", "gelogen");
  assert.equal(s.session.punkte.a, 2);
  assert.equal(s.aktivIndex, 1);
});

test("abschliessen ohne offene Karte ändert nichts", () => {
  const { state, ctx } = setup(3);
  const res = abschliessen(state, "erledigt", ctx);
  assert.equal(res.state, state);
});

test("keine passende Karte: anzeige null, Zustand unverändert", () => {
  const { state, ctx } = setup(3, {}, {}, []);
  const r = naechsteKarte(state, "pflicht", ctx);
  assert.equal(r.anzeige, null);
  assert.equal(r.state.aktuelleKarte, null);
  assert.equal(r.state.aktivIndex, 0);
});

test("setStufe ändert die Stufe (1–3, 4 nur wenn erlaubt)", () => {
  const { state } = setup(3);
  assert.equal(setStufe(state, 2).stufe, 2);
  assert.equal(setStufe(state, 4, { stufe4: true }).stufe, 4);
  assert.equal(setStufe(state, 4).stufe, 1);
});

test("Ausziehen-Karte: Kleidung sinkt beim Erledigen", () => {
  const karten = [{ id: "x", art: "pflicht", stufe: 1, typ: "solo", text: "{name} zieht aus", auszieh: { wer: "name", anzahl: 1 }, timer: null, minSpieler: 2 }];
  const { state, ctx } = setup(3, {}, {}, karten);
  const s = zug(state, ctx);
  assert.equal(s.session.spieler[0].kleidung, 4);
});

test("Partner-Karte: Partner kommt aus der Karte und wird verbucht", () => {
  const karten = [{ id: "x", art: "pflicht", stufe: 1, typ: "partner", text: "{name} und {partner}", auszieh: { wer: "partner", anzahl: 1 }, timer: 30, minSpieler: 2 }];
  const { state, ctx } = setup(3, {}, {}, karten);
  const r = naechsteKarte(state, "pflicht", ctx);
  assert.equal(r.anzeige.timer, 30);
  assert.ok(r.anzeige.partnerId);
  const s = abschliessen(r.state, "erledigt", ctx).state;
  const partner = s.session.spieler.find((p) => p.id === r.anzeige.partnerId);
  assert.equal(partner.kleidung, 4);
});

test("mehrheitGelogen: mehr als die Hälfte der anderen Spieler", () => {
  assert.equal(mehrheitGelogen(1, 2), false);
  assert.equal(mehrheitGelogen(2, 2), true);
  assert.equal(mehrheitGelogen(2, 3), true);
  assert.equal(mehrheitGelogen(1, 3), false);
  assert.equal(mehrheitGelogen(2, 4), false);
  assert.equal(mehrheitGelogen(3, 4), true);
  assert.equal(mehrheitGelogen(0, 0), false);
});

test("autoSteigen ab Stufe 4 bleibt auf 4", () => {
  let { state, ctx } = setup(2, {}, { autoSteigen: true, stufe: 4 }, [...alleKarten, ...mkCard("pflicht", 4, 10)]);
  for (let i = 0; i < 12; i++) {
    state = zug(state, ctx);
    assert.equal(state.stufe, 4);
  }
});
