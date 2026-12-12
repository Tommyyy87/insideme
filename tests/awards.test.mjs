import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createPlayer } from "../js/core/players.js";
import { createSession } from "../js/core/scoring.js";
import { computeAwards, wopGespielt, abstimmungMoeglich, ladeEigeneTitel, schreibeEigeneTitel } from "../js/core/awards.js";
import { createStore, memoryBackend } from "../js/core/storage.js";

const TITEL = JSON.parse(readFileSync(new URL("../data/awards.json", import.meta.url), "utf8"));
const P = (id, kleidung = 5) => createPlayer({ id, name: id.toUpperCase(), kleidung });
const mk = (ids = ["a", "b", "c"], stats = {}, extra = {}) => {
  const s = createSession({ spieler: ids.map((i) => P(i)), einstellungen: {} });
  for (const [id, st] of Object.entries(stats)) Object.assign(s.stats[id], st);
  return Object.assign(s, extra);
};
// Spielt eine Wahrheit-oder-Pflicht-Runde vor, damit „Schamlos“ möglich ist.
const wop = (s) => Object.assign(s, { zug: Math.max(s.zug, 1) });
const regel = (r) => TITEL.filter((t) => t.regel === r);
const nur = (regelName, session, stimmen = {}) => computeAwards(session, regel(regelName), stimmen);
const gew = (res) => res.map((r) => r.gewinner);

test("awards.json: genau die 12 Titel der Spec mit eindeutigen IDs und bekannten Regeln", () => {
  assert.equal(TITEL.length, 12);
  assert.equal(new Set(TITEL.map((t) => t.id)).size, 12);
  assert.deepEqual(
    TITEL.map((t) => t.titel),
    [
      "Freizügigste/r", "Die Zwiebel", "Schamlos", "Joker-König/in", "Mutigste/r", "Ehrlichste/r",
      "Hat schon alles gemacht", "Unschuldslamm", "Heißblut",
      "Heißester Kuss des Abends", "Striptease mit Stil", "Verführer/in des Abends",
    ],
  );
  const erlaubt = ["kleidungVerloren", "kleidungUebrig", "nullJoker", "jokerMax", "pflichtMax", "wahrheitMax", "ihnnMax", "ihnnMin", "stufe3Max", "abstimmung"];
  for (const t of TITEL) {
    assert.ok(t.id && t.titel && t.beschreibung, t.id);
    assert.ok(erlaubt.includes(t.regel), `${t.id}: ${t.regel}`);
  }
  assert.equal(TITEL.filter((t) => t.regel === "abstimmung").length, 3);
});

test("Maximum-Regeln: pflichtMax, wahrheitMax, jokerMax, stufe3Max", () => {
  const s = mk(["a", "b", "c"], {
    a: { pflichtPunkte: 3, wahrheitPunkte: 1, jokerGenutzt: 0, stufe3Punkte: 0 },
    b: { pflichtPunkte: 1, wahrheitPunkte: 4, jokerGenutzt: 2, stufe3Punkte: 6 },
    c: { pflichtPunkte: 0, wahrheitPunkte: 0, jokerGenutzt: 1, stufe3Punkte: 3 },
  });
  assert.deepEqual(gew(nur("pflichtMax", s)), [["a"]]);
  assert.deepEqual(gew(nur("wahrheitMax", s)), [["b"]]);
  assert.deepEqual(gew(nur("jokerMax", s)), [["b"]]);
  assert.deepEqual(gew(nur("stufe3Max", s)), [["b"]]);
});

test("Ergebnis trägt titelId, titel und Gewinner-IDs", () => {
  const s = mk(["a", "b"], { a: { pflichtPunkte: 2 } });
  const [r] = nur("pflichtMax", s);
  assert.deepEqual(r, { titelId: "mutigste", titel: "Mutigste/r", gewinner: ["a"] });
});

test("Gleichstand: alle Gewinner; Maximum 0 → Titel entfällt", () => {
  const s = mk(["a", "b", "c"], { a: { pflichtPunkte: 2 }, b: { pflichtPunkte: 2 } });
  assert.deepEqual(gew(nur("pflichtMax", s)), [["a", "b"]]);
  assert.deepEqual(nur("wahrheitMax", s), []);
  assert.deepEqual(nur("jokerMax", s), []);
  assert.deepEqual(nur("stufe3Max", s), []);
});

test("Freizügigste/r: meiste Kleidung verloren; Gleichstand → kleinster ersteNacktZug", () => {
  const s = mk(["a", "b", "c"], {
    a: { kleidungVerloren: 5, ersteNacktZug: 9 },
    b: { kleidungVerloren: 5, ersteNacktZug: 4 },
    c: { kleidungVerloren: 2, ersteNacktZug: null },
  });
  assert.deepEqual(gew(nur("kleidungVerloren", s)), [["b"]]);
});

test("Freizügigste/r: Gleichstand mit gleichem ersteNacktZug → geteilt; nur einer nackt → der gewinnt", () => {
  const gleich = mk(["a", "b"], { a: { kleidungVerloren: 3, ersteNacktZug: 4 }, b: { kleidungVerloren: 3, ersteNacktZug: 4 } });
  assert.deepEqual(gew(nur("kleidungVerloren", gleich)), [["a", "b"]]);
  const einer = mk(["a", "b"], { a: { kleidungVerloren: 3, ersteNacktZug: null }, b: { kleidungVerloren: 3, ersteNacktZug: 7 } });
  assert.deepEqual(gew(nur("kleidungVerloren", einer)), [["b"]]);
});

test("Freizügigste/r: Gleichstand und niemand nackt → geteilt; niemand hat etwas verloren → entfällt", () => {
  const keiner = mk(["a", "b"], { a: { kleidungVerloren: 2 }, b: { kleidungVerloren: 2 } });
  assert.deepEqual(gew(nur("kleidungVerloren", keiner)), [["a", "b"]]);
  assert.deepEqual(nur("kleidungVerloren", mk()), []);
});

test("Die Zwiebel: meiste Kleidung noch an (aktuelle Spieler); alle gleich → entfällt", () => {
  const s = mk(["a", "b", "c"]);
  s.spieler[0].kleidung = 2;
  s.spieler[1].kleidung = 7;
  s.spieler[2].kleidung = 7;
  assert.deepEqual(gew(nur("kleidungUebrig", s)), [["b", "c"]]);
  assert.deepEqual(nur("kleidungUebrig", mk()), []);
});

test("Schamlos: nur wer 0 Joker nutzte – und nur, wenn Wahrheit oder Pflicht gespielt wurde", () => {
  const s = wop(mk(["a", "b", "c"], { a: { jokerGenutzt: 0 }, b: { jokerGenutzt: 2 }, c: { jokerGenutzt: 0 } }));
  assert.deepEqual(gew(nur("nullJoker", s)), [["a", "c"]]);
});

test("Schamlos: reiner IHNN-Abend (keine WoP-Züge) kürt niemanden", () => {
  // Zwei IHNN-Runden: zug zählt mit, ihnnRunden pro Person ebenfalls – kein WoP-Zug dabei.
  const s = mk(["a", "b"], { a: { ihnnRunden: 2, ihnnGetroffen: 1 }, b: { ihnnRunden: 2 } }, { zug: 2 });
  assert.equal(wopGespielt(s), false);
  assert.deepEqual(nur("nullJoker", s), []);
});

test("wopGespielt: Punkte, Joker oder zusätzliche Züge jenseits der IHNN-Runden zählen", () => {
  assert.equal(wopGespielt(mk()), false);
  assert.equal(wopGespielt(mk(["a"], { a: { pflichtPunkte: 1 } })), true);
  assert.equal(wopGespielt(mk(["a"], { a: { wahrheitPunkte: 1 } })), true);
  assert.equal(wopGespielt(mk(["a"], { a: { jokerGenutzt: 1 } })), true);
  assert.equal(wopGespielt(mk(["a"], { a: { ihnnRunden: 2 } }, { zug: 3 })), true);
  assert.equal(wopGespielt(mk(["a"], { a: { ihnnRunden: 2 } }, { zug: 2 })), false);
  assert.equal(wopGespielt(mk(["a"], {}, { zug: 1 })), true); // z. B. Strafe ohne Punkte
});

test("IHNN: ihnnMax = am häufigsten getroffen (≥ 1); entfällt ohne IHNN-Runden", () => {
  const s = mk(["a", "b", "c"], {
    a: { ihnnRunden: 5, ihnnGetroffen: 4 },
    b: { ihnnRunden: 5, ihnnGetroffen: 1 },
    c: { ihnnRunden: 5, ihnnGetroffen: 4 },
  });
  assert.deepEqual(gew(nur("ihnnMax", s)), [["a", "c"]]);
  assert.deepEqual(nur("ihnnMax", mk()), []);
  assert.deepEqual(nur("ihnnMin", mk()), []);
});

test("IHNN: ihnnMin = am seltensten getroffen, nur wer ≥ 1 Runde hatte; alle gleich → entfällt", () => {
  const s = mk(["a", "b", "c"], {
    a: { ihnnRunden: 5, ihnnGetroffen: 3 },
    b: { ihnnRunden: 5, ihnnGetroffen: 0 },
    c: { ihnnRunden: 0, ihnnGetroffen: 0 },
  });
  assert.deepEqual(gew(nur("ihnnMin", s)), [["b"]]);
  const gleich = mk(["a", "b"], { a: { ihnnRunden: 3, ihnnGetroffen: 1 }, b: { ihnnRunden: 3, ihnnGetroffen: 1 } });
  assert.deepEqual(nur("ihnnMin", gleich), []);
});

const v = (von, fuer) => ({ von, fuer });

test("Abstimmung: meiste Stimmen gewinnt, Gleichstand geteilt", () => {
  const s = mk(["a", "b", "c", "d"]);
  const stimmen = { kuss: [v("a", "c"), v("b", "c"), v("d", "b")], striptease: [v("a", "b"), v("b", "a")] };
  const res = computeAwards(s, regel("abstimmung"), stimmen);
  assert.deepEqual(res.map((r) => [r.titelId, r.gewinner]), [["kuss", ["c"]], ["striptease", ["a", "b"]]]);
});

test("Abstimmung: Selbststimmen zählen nicht; nur Selbststimmen oder keine Stimmen → Titel entfällt", () => {
  const s = mk(["a", "b", "c"]);
  const stimmen = { kuss: [v("a", "a"), v("b", "b")], striptease: [v("a", "a"), v("a", "b")] };
  const res = computeAwards(s, regel("abstimmung"), stimmen);
  assert.deepEqual(res.map((r) => [r.titelId, r.gewinner]), [["striptease", ["b"]]]);
  assert.deepEqual(computeAwards(s, regel("abstimmung"), {}), []);
  assert.deepEqual(computeAwards(s, regel("abstimmung")), []);
});

test("Abstimmung: unbekannte Personen und Mehrfachstimmen derselben Person werden ignoriert", () => {
  const s = mk(["a", "b", "c"]);
  const stimmen = { kuss: [v("a", "b"), v("a", "c"), v("a", "c"), v("x", "c"), v("b", "zzz")] };
  const res = computeAwards(s, regel("abstimmung"), stimmen);
  assert.deepEqual(res.map((r) => r.gewinner), [["b"]]); // erste Stimme von „a“ zählt
});

test("Eigene Titel werden wie gebündelte Abstimmungstitel gewertet; Reihenfolge der Titelliste bleibt", () => {
  const s = wop(mk(["a", "b", "c"], { a: { pflichtPunkte: 1 } }));
  const eigene = [{ id: "eigen-1", titel: "Bester Tänzer", beschreibung: "", regel: "abstimmung" }];
  const res = computeAwards(s, [...TITEL, ...eigene], { "eigen-1": [v("a", "b")] });
  assert.deepEqual(res.map((r) => r.titelId), ["schamlos", "mutigste", "eigen-1"]);
});

test("computeAwards verändert die Session nicht", () => {
  const s = wop(mk(["a", "b"], { a: { pflichtPunkte: 1 } }));
  const kopie = JSON.stringify(s);
  computeAwards(s, TITEL, {});
  assert.equal(JSON.stringify(s), kopie);
});

test("zu zweit gibt es keine Abstimmungstitel, auch nicht mit Stimmen", () => {
  const s = mk(["a", "b"]);
  const stimmen = { "kuscheln": [{ von: "a", fuer: "b" }] };
  const titel = [{ id: "kuscheln", titel: "Kuschler", regel: "abstimmung" }, { id: "x", titel: "Joker-König", regel: "jokerMax" }];
  s.stats.a.jokerGenutzt = 2;
  assert.equal(abstimmungMoeglich(s), false);
  assert.deepEqual(computeAwards(s, titel, stimmen).map((r) => r.titelId), ["x"]);
  assert.equal(abstimmungMoeglich(mk(["a", "b", "c"])), true);
  assert.deepEqual(computeAwards(mk(["a", "b", "c"]), titel, { kuscheln: [{ von: "a", fuer: "b" }] }).map((r) => r.titelId), ["kuscheln"]);
});

test("eigene Titel: ungültige Einträge bleiben beim Schreiben erhalten, eigener Loader für beide Bildschirme", () => {
  const s = createStore(memoryBackend());
  const ok = { id: "eigen-1", titel: "Tänzer", beschreibung: "", regel: "abstimmung" };
  const kaputt = [{ id: 5, titel: "x" }, "müll", null, { titel: "ohne id" }];
  s.set("eigeneTitel", [ok, ...kaputt]);
  const g = ladeEigeneTitel(s);
  assert.deepEqual(g.gueltig, [ok]);
  assert.deepEqual(g.ungueltig, kaputt);
  const neu = { id: "eigen-2", titel: "Neu", beschreibung: "", regel: "abstimmung" };
  assert.equal(schreibeEigeneTitel(s, { gueltig: [...g.gueltig, neu], ungueltig: g.ungueltig }), true);
  assert.deepEqual(s.get("eigeneTitel"), [ok, neu, ...kaputt]);
  schreibeEigeneTitel(s, { gueltig: [neu], ungueltig: g.ungueltig }); // „ok“ entfernt
  assert.deepEqual(s.get("eigeneTitel"), [neu, ...kaputt]);
});

test("eigene Titel: fehlender oder beschädigter Speicher", () => {
  assert.deepEqual(ladeEigeneTitel(createStore(memoryBackend())), { gueltig: [], ungueltig: [] });
  const s = createStore(memoryBackend());
  s.set("eigeneTitel", { komisch: true });
  const g = ladeEigeneTitel(s);
  assert.deepEqual(g.ungueltig, [{ komisch: true }], "kein Datenverlust");
  schreibeEigeneTitel(s, { gueltig: [{ id: "eigen-1", titel: "A" }], ungueltig: g.ungueltig });
  assert.deepEqual(s.get("eigeneTitel"), [{ id: "eigen-1", titel: "A" }, { komisch: true }]);
});
