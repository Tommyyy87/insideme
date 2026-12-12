import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createStore, memoryBackend } from "../js/core/storage.js";
import { createPlayer } from "../js/core/players.js";
import { createSession } from "../js/core/scoring.js";
import { makeSnapshot, autosave, loadAutosave, clearAutosave, saveNamed, listSaves, renameSave, deleteSave, snapshotState, formatZeit, standardName, archiviereLaufend, darfLaufendErsetzen } from "../js/core/saves.js";
import { ladeSpielDaten, baueKontext, ladeSpielKontext, mergeEinstellungen } from "../js/ui/game-loader.js";

const NOW = new Date(2026, 11, 12, 20, 5, 0);
const mk = (daten = {}) => {
  const s = createStore(memoryBackend(), { now: () => NOW });
  for (const [k, v] of Object.entries(daten)) s.set(k, v);
  return s;
};
const spielerListe = () => ["Anna", "Ben", "Cleo"].map((name, i) => createPlayer({ id: `p${i}`, name, kleidung: 4 }));
const lade = {
  fetchJson: async (pfad) => JSON.parse(await readFile(new URL(`../${pfad.replace(/^\.\//, "")}`, import.meta.url), "utf8")),
  importModul: (pfad) => import(new URL(`../${pfad.replace(/^\.\//, "")}`, import.meta.url).href),
};
const EIN = { stufe: 1, autoSteigen: false, punkteAn: true, jokerProPerson: 3, nurPartnerAbStufe: null, tempo: "normal", strafeFrei: false, kartenModus: "gemischt", ihnnFolge: "trinken", erzaehlAn: true, gemeinsamesKonto: false, ziel: 100, belohnung: "" };

async function spielGestartet(store, spielId = "wahrheit-oder-pflicht", zuege = 2) {
  const { mod, ctx } = await ladeSpielKontext(spielId, EIN, { store, ...lade });
  ctx.rng = () => 0.3;
  const session = createSession({ spieler: spielerListe(), einstellungen: EIN });
  let state = mod.start(session, ctx);
  for (let i = 0; i < zuege; i++) {
    if (spielId === "ich-hab-noch-nie") state = mod.abschliessen(mod.naechsteKarte(state, null, ctx).state, { getroffenIds: ["p1"] }, ctx).state;
    else state = mod.abschliessen(mod.naechsteKarte(state, "pflicht", ctx).state, "erledigt", ctx).state;
  }
  return { state, mod, ctx };
}

test("Snapshot ist JSON-sicher, enthält weder mod noch ctx.karten und kopiert den Zustand", async () => {
  const store = mk();
  const { state } = await spielGestartet(store);
  const snap = makeSnapshot({ spielId: "wahrheit-oder-pflicht", gameState: state, rundenEinstellungen: EIN }, NOW);
  assert.deepEqual(Object.keys(snap).sort(), ["gameState", "rundenEinstellungen", "spielId", "zeit"]);
  assert.equal(snap.zeit, NOW.toISOString());
  assert.deepEqual(JSON.parse(JSON.stringify(snap)), snap);
  assert.ok(!JSON.stringify(snap).includes("karten\":["), "keine Kartenliste");
  assert.notEqual(snap.gameState.session, state.session, "Kopie, keine Referenz");
  state.session.punkte.p0 = 999;
  assert.notEqual(snap.gameState.session.punkte.p0, 999);
});

test("autosave -> loadAutosave Roundtrip; clearAutosave; ungültige Daten -> null", async () => {
  const store = mk();
  const { state } = await spielGestartet(store);
  assert.equal(loadAutosave(store), null);
  assert.equal(autosave(store, { spielId: "wahrheit-oder-pflicht", gameState: state, rundenEinstellungen: EIN }, NOW), true);
  const back = loadAutosave(store);
  assert.equal(back.spielId, "wahrheit-oder-pflicht");
  assert.deepEqual(back.gameState, JSON.parse(JSON.stringify(state)));
  assert.equal(store.get("laufend").zeit, NOW.toISOString());
  clearAutosave(store);
  assert.equal(loadAutosave(store), null);
  store.set("laufend", { spielId: "x", gameState: { session: {} } });
  assert.equal(loadAutosave(store), null);
  store.set("laufend", "müll");
  assert.equal(loadAutosave(store), null);
});

test("autosave: fehlgeschlagenes Schreiben gibt false und lässt den alten Stand stehen", async () => {
  const b = memoryBackend();
  const ok = createStore(b, { now: () => NOW });
  const { state } = await spielGestartet(ok);
  autosave(ok, { spielId: "wahrheit-oder-pflicht", gameState: state, rundenEinstellungen: EIN }, NOW);
  const vorher = b.getItem("insideme.laufend");
  const voll = createStore({ ...b, getItem: b.getItem, removeItem: b.removeItem, setItem() { throw new Error("Quota"); } });
  assert.equal(autosave(voll, { spielId: "wahrheit-oder-pflicht", gameState: state, rundenEinstellungen: EIN }, NOW), false);
  assert.equal(b.getItem("insideme.laufend"), vorher);
});

for (const spielId of ["wahrheit-oder-pflicht", "ich-hab-noch-nie"]) {
  test(`Fortsetzen (${spielId}) nutzt die Spieler aus dem Spielstand, auch wenn sie danach gelöscht/geändert wurden`, async () => {
    const store = mk({ spieler: spielerListe() });
    const { state } = await spielGestartet(store, spielId, 2);
    autosave(store, { spielId, gameState: state, rundenEinstellungen: EIN }, NOW);

    // Danach: Ben löschen, Anna umbenennen, Cleo ändern
    store.set("spieler", [{ ...spielerListe()[0], name: "Anna GEÄNDERT", kleidung: 0 }]);

    const snap = loadAutosave(store);
    const { mod, ctx } = await ladeSpielKontext(snap.spielId, snap.rundenEinstellungen, { store, ...lade });
    const resumed = snapshotState(snap);
    assert.deepEqual(resumed.session.spieler.map((p) => p.name), ["Anna", "Ben", "Cleo"]);
    assert.deepEqual(resumed.session.spieler, state.session.spieler);
    assert.deepEqual(resumed.session.punkte, state.session.punkte);
    // Das Spiel läuft mit diesen Spielern weiter
    const next = mod.naechsteKarte(resumed, spielId === "ich-hab-noch-nie" ? null : "pflicht", ctx);
    assert.ok(next.anzeige, "es kommt eine Karte");
    assert.deepEqual(next.state.session.spieler.map((p) => p.id), ["p0", "p1", "p2"]);
    assert.notEqual(resumed, snap.gameState, "snapshotState liefert eine Kopie");
  });
}

test("Fortsetzen: Kartenpool kommt neu aus eigenen Karten, offene Karte bleibt erhalten", async () => {
  const store = mk();
  const { state, mod, ctx } = await spielGestartet(store, "wahrheit-oder-pflicht", 1);
  const offen = mod.naechsteKarte(state, "wahrheit", ctx).state;
  assert.ok(offen.aktuelleKarte);
  const snap = makeSnapshot({ spielId: "wahrheit-oder-pflicht", gameState: offen, rundenEinstellungen: { ...EIN, kartenModus: "eigene" } }, NOW);
  store.set("eigeneKarten", [{ id: "eigen-1", art: "pflicht", stufe: 1, typ: "solo", text: "Eigene {name}", timer: null, minSpieler: 2 }]);
  const k = await ladeSpielKontext(snap.spielId, snap.rundenEinstellungen, { store, ...lade });
  assert.deepEqual(k.ctx.karten.map((c) => c.id), ["eigen-1"]);
  assert.equal(k.ctx.regeln.stufe, 1);
  assert.equal(typeof k.ctx.rng, "function");
  assert.equal(snapshotState(snap).aktuelleKarte.text, offen.aktuelleKarte.text);
});

test("baueKontext: gleiche Pool-Regeln wie im Setup (Modus, aktiv, Arten)", async () => {
  const store = mk({ eigeneKarten: [
    { id: "eigen-a", art: "wahrheit", stufe: 1, typ: "solo", text: "A {name}", timer: null, minSpieler: 2 },
    { id: "eigen-b", art: "aussage", stufe: 1, typ: "gruppe", text: "B", timer: null, minSpieler: 2 },
    { id: "eigen-c", art: "wahrheit", stufe: 1, typ: "solo", text: "C {name}", timer: null, minSpieler: 2, aktiv: false },
    { kaputt: true },
  ] });
  const daten = await ladeSpielDaten("wahrheit-oder-pflicht", lade);
  const ids = (m) => baueKontext(daten, { ...EIN, kartenModus: m }, { store }).ctx.karten.map((k) => k.id);
  assert.deepEqual(ids("eigene"), ["eigen-a"]);
  assert.ok(ids("gemischt").includes("eigen-a") && !ids("gemischt").includes("eigen-b") && !ids("gemischt").includes("eigen-c"));
  assert.ok(!ids("mitgeliefert").includes("eigen-a"));
  await assert.rejects(ladeSpielKontext("gibt-es-nicht", EIN, { store, ...lade }), /Unbekanntes Spiel/);
});

test("mergeEinstellungen kommt aus dem Loader (Stufe 4 nur mit Freischaltung)", () => {
  assert.equal(mergeEinstellungen({ stufe: 4 }, false).stufe, 3);
});

test("saveNamed / listSaves / renameSave / deleteSave", async () => {
  const store = mk();
  const { state } = await spielGestartet(store);
  const snap = makeSnapshot({ spielId: "wahrheit-oder-pflicht", gameState: state, rundenEinstellungen: EIN }, NOW);
  let n = 0;
  const e1 = saveNamed(store, "  Freitag  ", snap, NOW, () => `s${++n}`);
  assert.equal(e1.id, "s1");
  assert.equal(e1.name, "Freitag");
  const e2 = saveNamed(store, "", snap, new Date(2026, 11, 13, 9, 0), () => `s${++n}`);
  assert.equal(e2.name, standardName("wahrheit-oder-pflicht", new Date(2026, 11, 13, 9, 0)));
  const liste = listSaves(store);
  assert.deepEqual(liste.map((x) => x.id), ["s2", "s1"], "neueste zuerst");
  assert.deepEqual(liste[0].spielerNamen, ["Anna", "Ben", "Cleo"]);
  assert.equal(liste[0].spielId, "wahrheit-oder-pflicht");
  assert.equal(renameSave(store, "s1", "  Neu  "), true);
  assert.equal(listSaves(store).find((x) => x.id === "s1").name, "Neu");
  assert.equal(renameSave(store, "s1", "   "), false, "leerer Name abgelehnt");
  assert.equal(renameSave(store, "gibtsnicht", "x"), false);
  assert.deepEqual(snapshotState(listSaves(store).find((x) => x.id === "s1")), JSON.parse(JSON.stringify(state)));
  assert.equal(deleteSave(store, "s1"), true);
  assert.deepEqual(listSaves(store).map((x) => x.id), ["s2"]);
  assert.equal(deleteSave(store, "s1"), false);
  assert.equal(store.get("letzteAenderung"), NOW.toISOString(), "Spielstände zählen als Änderung");
});

test("Spielstände: ungültige Einträge und Nicht-Array bleiben unangetastet", async () => {
  const store = mk({ spielstaende: [{ id: "alt", name: "alt" }, "müll", { id: "s5", name: "ok", zeit: NOW.toISOString(), spielId: "x", gameState: { session: { spieler: [{ id: "a", name: "A" }] } } }] });
  const snap = makeSnapshot({ spielId: "x", gameState: { session: { spieler: [{ id: "a", name: "A" }] } }, rundenEinstellungen: EIN }, NOW);
  assert.deepEqual(listSaves(store).map((x) => x.id), ["s5"], "ungültige werden nicht angezeigt");
  saveNamed(store, "neu", snap, NOW, () => "s6");
  deleteSave(store, "s5");
  const roh = store.get("spielstaende");
  assert.equal(roh.length, 3, "ungültige Rohdaten bleiben erhalten");
  assert.ok(roh.includes("müll"));
  const kaputt = mk({ spielstaende: "kaputt" });
  assert.equal(saveNamed(kaputt, "x", snap, NOW), null);
  assert.equal(kaputt.get("spielstaende"), "kaputt");
  assert.equal(deleteSave(kaputt, "x"), false);
  assert.equal(renameSave(kaputt, "x", "y"), false);
});

test("saveNamed: Speichern schlägt fehl -> null, Liste unverändert", async () => {
  const b = memoryBackend();
  const ok = createStore(b, { now: () => NOW });
  const snap = makeSnapshot({ spielId: "x", gameState: { session: { spieler: [{ id: "a", name: "A" }] } }, rundenEinstellungen: EIN }, NOW);
  saveNamed(ok, "eins", snap, NOW, () => "s1");
  const voll = createStore({ ...b, getItem: b.getItem, removeItem: b.removeItem, setItem() { throw new Error("Quota"); } });
  assert.equal(saveNamed(voll, "zwei", snap, NOW, () => "s2"), null);
  assert.deepEqual(listSaves(ok).map((x) => x.id), ["s1"]);
});

test("formatZeit und standardName", () => {
  assert.equal(formatZeit(new Date(2026, 0, 5, 7, 3).toISOString()), "05.01., 07:03");
  assert.equal(formatZeit("kaputt"), "");
  assert.equal(standardName("ich-hab-noch-nie", new Date(2026, 11, 2)), "Ich hab noch nie 02.12.");
  assert.equal(standardName("wahrheit-oder-pflicht", new Date(2026, 11, 2)), "Wahrheit oder Pflicht 02.12.");
});

test("archiviereLaufend sichert den alten Stand vor dem Überschreiben, nie doppelt", async () => {
  const store = mk();
  assert.equal(archiviereLaufend(store), "keiner");
  const { state } = await spielGestartet(store);
  autosave(store, { spielId: "wahrheit-oder-pflicht", gameState: state, rundenEinstellungen: EIN }, NOW);
  let n = 0;
  assert.equal(archiviereLaufend(store, () => `a${++n}`), "gesichert");
  assert.equal(archiviereLaufend(store, () => `a${++n}`), "vorhanden");
  const liste = listSaves(store);
  assert.equal(liste.length, 1);
  assert.match(liste[0].name, /^Automatisch gesichert: Wahrheit oder Pflicht 12\.12\., 20:05$/);
  assert.deepEqual(snapshotState(liste[0]), JSON.parse(JSON.stringify(state)));
  assert.deepEqual(loadAutosave(store).gameState, JSON.parse(JSON.stringify(state)), "laufend bleibt bis zum Überschreiben");
  store.set("spielstaende", "kaputt");
  assert.equal(archiviereLaufend(store), "fehler");
  assert.equal(store.get("spielstaende"), "kaputt");
});

test("darfLaufendErsetzen: bei Archiv-Fehler nie ohne ausdrückliche Bestätigung", () => {
  assert.equal(darfLaufendErsetzen("fehler", false), false);
  assert.equal(darfLaufendErsetzen("fehler", undefined), false);
  assert.equal(darfLaufendErsetzen("fehler", true), true);
  for (const r of ["keiner", "gesichert", "vorhanden"]) {
    assert.equal(darfLaufendErsetzen(r, false), true, r);
  }
  assert.equal(darfLaufendErsetzen("unbekannt", false), false, "unbekanntes Ergebnis ist kein Freibrief");
});

test("archiviereLaufend: kein neuer Auto-Eintrag bei identischem Inhalt, höchstens 10 automatische, benannte bleiben", async () => {
  const store = mk();
  const { state } = await spielGestartet(store);
  const named = saveNamed(store, "Mein Abend", makeSnapshot({ spielId: "wahrheit-oder-pflicht", gameState: state, rundenEinstellungen: EIN }, NOW), NOW, () => "named1");
  let n = 0;
  // gleicher Inhalt, andere Zeit -> kein zweiter Eintrag
  autosave(store, { spielId: "wahrheit-oder-pflicht", gameState: state, rundenEinstellungen: EIN }, new Date(2026, 11, 12, 21, 0));
  assert.equal(archiviereLaufend(store, () => `a${++n}`), "gesichert");
  autosave(store, { spielId: "wahrheit-oder-pflicht", gameState: state, rundenEinstellungen: EIN }, new Date(2026, 11, 12, 21, 5));
  assert.equal(archiviereLaufend(store, () => `a${++n}`), "vorhanden");
  assert.equal(listSaves(store).length, 2);
  // 14 verschiedene Stände archivieren
  for (let i = 0; i < 14; i++) {
    const gs = JSON.parse(JSON.stringify(state));
    gs.session.zug = 100 + i;
    autosave(store, { spielId: "wahrheit-oder-pflicht", gameState: gs, rundenEinstellungen: EIN }, new Date(2026, 11, 13, 8, i));
    assert.notEqual(archiviereLaufend(store, () => `b${++n}`), "fehler");
  }
  const roh = store.get("spielstaende");
  const auto = roh.filter((e) => e.auto === true);
  assert.equal(auto.length, 10);
  assert.ok(roh.some((e) => e.id === named.id), "benannter Spielstand bleibt");
  assert.ok(auto.some((e) => e.gameState.session.zug === 113), "neuester bleibt");
  assert.ok(!auto.some((e) => e.gameState.session.zug === 100), "ältester fliegt raus");
});
