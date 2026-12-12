import { test } from "node:test";
import assert from "node:assert/strict";
import { createPlayer } from "../js/core/players.js";
import { createSession, applyResult, adjustClothing, totalPoints, zielNeuErreicht, zielMeldung } from "../js/core/scoring.js";

const deepFreeze = (o) => {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    Object.values(o).forEach(deepFreeze);
  }
  return o;
};
const P = (id, kleidung = 5, extra = {}) => createPlayer({ id, name: id, kleidung, ...extra });
const ein = (extra = {}) => ({ punkteAn: true, jokerProPerson: 3, strafeFrei: false, gemeinsamesKonto: false, ziel: 100, belohnung: "", ...extra });
const mk = (extra = {}, spieler = [P("a"), P("b")]) => createSession({ spieler, einstellungen: ein(extra) });
const card = (extra = {}) => ({ id: "c", art: "pflicht", stufe: 2, typ: "solo", text: "x", timer: null, minSpieler: 1, ...extra });
const erledigt = (s, c = card(), extra = {}) => applyResult(s, { spielerId: "a", card: c, ergebnis: "erledigt", zufallBonus: false, ...extra });

test("createSession: Startwerte und Kopie der Spieler", () => {
  const spieler = [P("a", 4), P("b")];
  const s = createSession({ spieler, einstellungen: ein({ jokerProPerson: 2 }) });
  assert.deepEqual(s.punkte, { a: 0, b: 0 });
  assert.deepEqual(s.joker, { a: 2, b: 2 });
  assert.equal(s.zug, 0);
  assert.equal(s.gemeinsam, null);
  assert.deepEqual(s.stats.a, { pflichtPunkte: 0, wahrheitPunkte: 0, stufe3Punkte: 0, jokerGenutzt: 0, kleidungVerloren: 0, ersteNacktZug: null, ihnnGetroffen: 0, ihnnRunden: 0, getrunken: 0 });
  assert.notEqual(s.spieler[0], spieler[0]);
  spieler[0].kleidung = 9;
  assert.equal(s.spieler[0].kleidung, 4);
});

test("createSession: Standard 3 Joker, gemeinsames Konto", () => {
  const s = createSession({ spieler: [P("a")], einstellungen: { punkteAn: true, gemeinsamesKonto: true, ziel: 50, belohnung: "Pizza" } });
  assert.equal(s.joker.a, 3);
  assert.deepEqual(s.gemeinsam, { ziel: 50, belohnung: "Pizza" });
  const d = createSession({ spieler: [P("a")], einstellungen: { gemeinsamesKonto: true } });
  assert.deepEqual(d.gemeinsam, { ziel: 100, belohnung: "" });
});

test("erledigt: Punkte = Stufe, Statistik pflicht/wahrheit", () => {
  let { session: s } = erledigt(mk(), card({ stufe: 2, art: "pflicht" }));
  assert.equal(s.punkte.a, 2);
  assert.equal(s.stats.a.pflichtPunkte, 2);
  assert.equal(s.stats.a.stufe3Punkte, 0);
  ({ session: s } = erledigt(s, card({ stufe: 3, art: "wahrheit" })));
  assert.equal(s.punkte.a, 5);
  assert.equal(s.stats.a.wahrheitPunkte, 3);
  assert.equal(s.stats.a.stufe3Punkte, 3);
  ({ session: s } = erledigt(s, card({ stufe: 4, art: "pflicht" })));
  assert.equal(s.punkte.a, 9);
  assert.equal(s.stats.a.stufe3Punkte, 7);
  assert.equal(s.zug, 3);
});

test("erledigt: Zufall-Bonus +1 zählt in Punkten und Statistik", () => {
  const { session: s } = erledigt(mk(), card({ stufe: 3, art: "wahrheit" }), { zufallBonus: true });
  assert.equal(s.punkte.a, 4);
  assert.equal(s.stats.a.wahrheitPunkte, 4);
  assert.equal(s.stats.a.stufe3Punkte, 4);
});

test("erledigt: Karten anderer Art (aussage) ändern nur Gesamtpunkte", () => {
  const { session: s } = erledigt(mk(), card({ art: "aussage", stufe: 1 }));
  assert.equal(s.punkte.a, 1);
  assert.equal(s.stats.a.pflichtPunkte, 0);
  assert.equal(s.stats.a.wahrheitPunkte, 0);
});

test("punkteAn false: Punkte bleiben 0, Statistik läuft weiter", () => {
  const s0 = mk({ punkteAn: false });
  const { session: s } = erledigt(s0, card({ stufe: 3, auszieh: { wer: "name", anzahl: 1 } }), { zufallBonus: true });
  assert.equal(s.punkte.a, 0);
  assert.equal(totalPoints(s), 0);
  assert.equal(s.stats.a.pflichtPunkte, 4);
  assert.equal(s.stats.a.stufe3Punkte, 4);
  assert.equal(s.stats.a.kleidungVerloren, 1);
  const g = applyResult(s, { spielerId: "a", card: card(), ergebnis: "gelogen", zufallBonus: false });
  assert.equal(g.session.punkte.a, 0);
});

test("auszieh wer:name trifft spielerId, Minimum 0, kleidungVerloren zählt tatsächliche Teile", () => {
  const s0 = mk({}, [P("a", 2), P("b")]);
  let { session: s } = erledigt(s0, card({ auszieh: { wer: "name", anzahl: 1 } }));
  assert.equal(s.spieler[0].kleidung, 1);
  assert.equal(s.stats.a.kleidungVerloren, 1);
  ({ session: s } = erledigt(s, card({ auszieh: { wer: "name", anzahl: 3 } })));
  assert.equal(s.spieler[0].kleidung, 0);
  assert.equal(s.stats.a.kleidungVerloren, 2);
  assert.equal(s.spieler[1].kleidung, 5);
});

test("auszieh wer:partner trifft partnerId; ohne partnerId keine Änderung", () => {
  const c = card({ typ: "partner", auszieh: { wer: "partner", anzahl: 2 } });
  const { session: s, meldung } = erledigt(mk(), c, { partnerId: "b" });
  assert.equal(s.spieler[1].kleidung, 3);
  assert.equal(s.spieler[0].kleidung, 5);
  assert.equal(s.stats.b.kleidungVerloren, 2);
  assert.equal(s.stats.a.kleidungVerloren, 0);
  assert.match(meldung, /b/);
  const { session: t } = erledigt(mk(), c);
  assert.equal(t.spieler[0].kleidung, 5);
  assert.equal(t.spieler[1].kleidung, 5);
  assert.equal(t.punkte.a, 2);
});

test("ersteNacktZug wird einmalig gesetzt", () => {
  const s0 = mk({}, [P("a", 1), P("b")]);
  let { session: s } = erledigt(s0, card());
  assert.equal(s.stats.a.ersteNacktZug, null);
  ({ session: s } = erledigt(s, card({ auszieh: { wer: "name", anzahl: 1 } })));
  assert.equal(s.spieler[0].kleidung, 0);
  assert.equal(s.stats.a.ersteNacktZug, 2);
  ({ session: s } = erledigt(s, card()));
  assert.equal(s.stats.a.ersteNacktZug, 2);
});

test("ersteNacktZug auch durch Strafe", () => {
  const s0 = mk({}, [P("a", 1), P("b")]);
  const { session: s } = applyResult(s0, { spielerId: "a", card: card(), ergebnis: "strafe", zufallBonus: false });
  assert.equal(s.stats.a.ersteNacktZug, 1);
});

test("joker: 0 Punkte, Joker -1, jokerGenutzt +1, nie Punktabzug", () => {
  const s0 = mk();
  const base = erledigt(s0, card()).session;
  const { session: s, meldung } = applyResult(base, { spielerId: "a", card: card(), ergebnis: "joker", zufallBonus: true });
  assert.equal(s.punkte.a, base.punkte.a);
  assert.equal(s.joker.a, 2);
  assert.equal(s.stats.a.jokerGenutzt, 1);
  assert.equal(s.zug, base.zug + 1);
  assert.equal(s.stats.a.pflichtPunkte, 2);
  assert.equal(typeof meldung, "string");
});

test("joker bei 0 Jokern wird abgelehnt: Session unverändert", () => {
  const s0 = mk({ jokerProPerson: 0 });
  const r = applyResult(s0, { spielerId: "a", card: card(), ergebnis: "joker", zufallBonus: false });
  assert.equal(r.session, s0);
  assert.equal(r.meldung, "Keine Joker mehr");
  assert.equal(r.session.zug, 0);
});

test("strafe: Kleidung -1, sonst trinken", () => {
  const s0 = mk({}, [P("a", 1), P("b")]);
  let r = applyResult(s0, { spielerId: "a", card: card(), ergebnis: "strafe", zufallBonus: false });
  assert.equal(r.session.spieler[0].kleidung, 0);
  assert.equal(r.session.stats.a.kleidungVerloren, 1);
  assert.equal(r.session.stats.a.getrunken, 0);
  assert.equal(r.session.punkte.a, 0);
  r = applyResult(r.session, { spielerId: "a", card: card(), ergebnis: "strafe", zufallBonus: false });
  assert.equal(r.session.spieler[0].kleidung, 0);
  assert.equal(r.session.stats.a.getrunken, 1);
  assert.match(r.meldung, /trinkt/);
});

test("strafe mit strafeFrei: strafeWahl entscheidet", () => {
  const s0 = mk({ strafeFrei: true });
  let r = applyResult(s0, { spielerId: "a", card: card(), ergebnis: "strafe", zufallBonus: false, strafeWahl: "trinken" });
  assert.equal(r.session.spieler[0].kleidung, 5);
  assert.equal(r.session.stats.a.getrunken, 1);
  r = applyResult(s0, { spielerId: "a", card: card(), ergebnis: "strafe", zufallBonus: false, strafeWahl: "kleidung" });
  assert.equal(r.session.spieler[0].kleidung, 4);
  assert.equal(r.session.stats.a.getrunken, 0);
  assert.match(r.meldung, /Teil/);
});

test("strafe mit strafeFrei und Wahl kleidung bei 0 Kleidung: trinken", () => {
  const s0 = mk({ strafeFrei: true }, [P("a", 0), P("b")]);
  const r = applyResult(s0, { spielerId: "a", card: card(), ergebnis: "strafe", zufallBonus: false, strafeWahl: "kleidung" });
  assert.equal(r.session.stats.a.getrunken, 1);
});

test("gelogen: -1 Punkt, nie unter 0, keine Statistik", () => {
  const s0 = mk();
  let { session: s } = applyResult(s0, { spielerId: "a", card: card(), ergebnis: "gelogen", zufallBonus: false });
  assert.equal(s.punkte.a, 0);
  ({ session: s } = erledigt(s, card({ stufe: 3 })));
  const before = s.stats.a;
  ({ session: s } = applyResult(s, { spielerId: "a", card: card(), ergebnis: "gelogen", zufallBonus: false }));
  assert.equal(s.punkte.a, 2);
  assert.deepEqual(s.stats.a, before);
});

test("adjustClothing: Grenzen 0-10, ändert nur diese Person, rein", () => {
  const s0 = mk({}, [P("a", 9), P("b", 1)]);
  assert.equal(adjustClothing(s0, "a", 5).spieler[0].kleidung, 10);
  assert.equal(adjustClothing(s0, "b", -5).spieler[1].kleidung, 0);
  assert.equal(adjustClothing(s0, "a", -2).spieler[0].kleidung, 7);
  assert.equal(adjustClothing(s0, "a", -2).spieler[1].kleidung, 1);
  assert.equal(s0.spieler[0].kleidung, 9);
  assert.equal(adjustClothing(s0, "x", 1).spieler[0].kleidung, 9);
  assert.equal(adjustClothing(s0, "b", -1).stats.b.ersteNacktZug, null);
});

test("totalPoints summiert alle Spieler (mit und ohne gemeinsames Konto)", () => {
  for (const gemeinsamesKonto of [true, false]) {
    let s = mk({ gemeinsamesKonto, ziel: 10, belohnung: "Eis" });
    s = erledigt(s, card({ stufe: 3 })).session;
    s = applyResult(s, { spielerId: "b", card: card({ stufe: 2 }), ergebnis: "erledigt", zufallBonus: false }).session;
    assert.equal(totalPoints(s), 5);
    assert.deepEqual(s.gemeinsam, gemeinsamesKonto ? { ziel: 10, belohnung: "Eis" } : null);
  }
});

test("Reinheit: eingefrorene Eingaben werden nie verändert", () => {
  const s0 = deepFreeze(mk({ strafeFrei: true }, [P("a", 1), P("b")]));
  const c = deepFreeze(card({ auszieh: { wer: "partner", anzahl: 1 } }));
  for (const ergebnis of ["erledigt", "joker", "strafe", "gelogen"]) {
    const r = applyResult(s0, { spielerId: "a", partnerId: "b", card: c, ergebnis, zufallBonus: true, strafeWahl: "kleidung" });
    assert.notEqual(r.session, s0);
  }
  adjustClothing(s0, "a", 1);
  const r = applyResult(deepFreeze(mk({ jokerProPerson: 0 })), { spielerId: "a", card: c, ergebnis: "joker", zufallBonus: false });
  assert.equal(r.meldung, "Keine Joker mehr");
});

test("Meldungen sind kurze deutsche Texte", () => {
  const s0 = mk({}, [P("Anna", 3), P("b")]);
  const m = (ergebnis, c = card(), extra = {}) =>
    applyResult(s0, { spielerId: "Anna", card: c, ergebnis, zufallBonus: false, ...extra }).meldung;
  assert.equal(m("erledigt", card({ stufe: 2 })), "Anna bekommt 2 Punkte");
  assert.equal(m("erledigt", card({ auszieh: { wer: "name", anzahl: 1 } })), "Anna bekommt 2 Punkte, Anna zieht ein Teil aus");
  assert.equal(m("strafe", card(), { strafeWahl: "x" }), "Anna zieht ein Teil aus");
  assert.equal(m("gelogen"), "Anna hat gelogen", "ohne Punkte wird nichts abgezogen");
});

test("gelogen: „verliert einen Punkt“ nur, wenn wirklich ein Punkt abgezogen wurde", () => {
  const mitPunkt = applyResult(mk(), { spielerId: "a", card: card({ stufe: 2 }), ergebnis: "erledigt", zufallBonus: false }).session;
  assert.equal(applyResult(mitPunkt, { spielerId: "a", card: card(), ergebnis: "gelogen", zufallBonus: false }).meldung, "a verliert einen Punkt");
  assert.equal(applyResult(mk(), { spielerId: "a", card: card(), ergebnis: "gelogen", zufallBonus: false }).meldung, "a hat gelogen");
  const aus = mk({ punkteAn: false });
  assert.equal(applyResult(aus, { spielerId: "a", card: card(), ergebnis: "gelogen", zufallBonus: false }).meldung, "a hat gelogen");
});

test("zielNeuErreicht: nur beim Überschreiten des gemeinsamen Ziels", () => {
  const s0 = mk({ gemeinsamesKonto: true, ziel: 4, belohnung: "Pizza" });
  const s1 = applyResult(s0, { spielerId: "a", card: card({ stufe: 3 }), ergebnis: "erledigt", zufallBonus: false }).session; // 3
  const s2 = applyResult(s1, { spielerId: "b", card: card({ stufe: 2 }), ergebnis: "erledigt", zufallBonus: false }).session; // 5
  const s3 = applyResult(s2, { spielerId: "b", card: card({ stufe: 2 }), ergebnis: "erledigt", zufallBonus: false }).session; // 7
  assert.equal(zielNeuErreicht(s0, s1), false);
  assert.equal(zielNeuErreicht(s1, s2), true);
  assert.equal(zielNeuErreicht(s2, s3), false, "schon erreicht");
  assert.equal(zielMeldung(s2), "Geschafft! Belohnung: Pizza");
  const ohneBelohnung = mk({ gemeinsamesKonto: true, ziel: 1, belohnung: "  " });
  assert.equal(zielMeldung(ohneBelohnung), "Geschafft! Das Ziel ist erreicht.");
  const einzeln = mk({ ziel: 1 });
  assert.equal(zielNeuErreicht(einzeln, applyResult(einzeln, { spielerId: "a", card: card(), ergebnis: "erledigt", zufallBonus: false }).session), false, "ohne gemeinsames Konto nie");
});
