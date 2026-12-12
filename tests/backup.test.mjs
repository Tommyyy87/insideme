import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore, memoryBackend } from "../js/core/storage.js";
import { createBackup, backupFilename, parseBackup, applyBackup, needsReminder, markBackupDone, exportPack, parsePack, importPack } from "../js/core/backup.js";

const NOW = new Date("2026-12-12T10:00:00Z");
const mk = (daten = {}) => {
  const b = memoryBackend();
  const s = createStore(b, { now: () => NOW });
  for (const [k, v] of Object.entries(daten)) s.set(k, v);
  return { s, b };
};
const alles = () => ({
  spieler: [{ id: "p1", name: "Anna" }, { id: "p2", name: "Ben" }],
  gruppen: [{ name: "Freunde", spielerIds: ["p1", "p2"] }],
  rundenEinstellungen: { stufe: 2, tempo: "schnell" },
  theme: "kohle",
  stufe4: true,
  animationen: false,
  eigeneKarten: [{ id: "eigen-1", art: "wahrheit", stufe: 2, typ: "solo", text: "Hi", timer: null, minSpieler: 2 }, { kaputt: true }, "müll"],
  eigeneTitel: [{ id: "eigen-t1", titel: "Tänzer", beschreibung: "", regel: "abstimmung" }],
  spielstaende: [{ id: "s1", name: "Abend", zeit: "2026-12-01T20:00:00.000Z", spielId: "x", gameState: { session: { spieler: [] } } }],
  ageOk: 1,
});

test("createBackup: Format, Schlüssel exakt, einstellungen gesammelt, ageOk nie dabei", () => {
  const { s } = mk(alles());
  const bk = createBackup(s, NOW);
  assert.equal(bk.format, "insideme-backup");
  assert.equal(bk.version, 1);
  assert.equal(bk.erstellt, NOW.toISOString());
  assert.deepEqual(Object.keys(bk.daten).sort(), ["eigeneKarten", "eigeneTitel", "einstellungen", "gruppen", "spieler", "spielstaende"]);
  assert.deepEqual(bk.daten.einstellungen, { rundenEinstellungen: { stufe: 2, tempo: "schnell" }, theme: "kohle", stufe4: true, animationen: false });
  assert.equal(bk.daten.eigeneKarten.length, 3, "ungültige Einträge bleiben");
  assert.ok(!JSON.stringify(bk).includes("ageOk"));
});

test("createBackup auf leerem Speicher: leere Listen, leere einstellungen", () => {
  const bk = createBackup(mk().s, NOW);
  assert.deepEqual(bk.daten, { spieler: [], gruppen: [], einstellungen: {}, eigeneKarten: [], eigeneTitel: [], spielstaende: [] });
});

test("backupFilename", () => {
  assert.equal(backupFilename(new Date(2026, 0, 5, 12)), "insideme-backup-2026-01-05.json");
});

test("Roundtrip create -> parse -> apply(ersetzen) ergibt gleiche Daten", () => {
  const quelle = mk(alles()).s;
  const text = JSON.stringify(createBackup(quelle, NOW));
  const p = parseBackup(text);
  assert.equal(p.ok, true);
  assert.deepEqual(p.vorschau, { spieler: 2, karten: 3, spielstaende: 1 });
  const ziel = mk({ spieler: [{ id: "alt", name: "Alt" }], theme: "aqua", stufe4: false, pin: "1234" }).s;
  const r = applyBackup(ziel, p.backup, "ersetzen");
  assert.equal(r.ok, true);
  assert.deepEqual(createBackup(ziel, NOW).daten, createBackup(quelle, NOW).daten);
  assert.equal(ziel.get("pin", null), "1234", "die lokale PIN bleibt auch beim Ersetzen unverändert");
  assert.equal(ziel.get("ageOk", null), null);
});

test("ersetzen berührt ageOk und laufend nicht", () => {
  const ziel = mk({ ageOk: 1, laufend: { spielId: "x" }, spieler: [] }).s;
  applyBackup(ziel, parseBackup(JSON.stringify(createBackup(mk(alles()).s, NOW))).backup, "ersetzen");
  assert.equal(ziel.get("ageOk", null), 1);
  assert.deepEqual(ziel.get("laufend", null), { spielId: "x" });
});

test("zusammenfuehren: lokale Einträge mit anderen ids bleiben, Backup gewinnt bei gleicher id", () => {
  const lokal = mk({
    spieler: [{ id: "p1", name: "Anna ALT" }, { id: "p9", name: "Lokal" }],
    gruppen: [{ name: "Freunde", spielerIds: ["p9"] }, { name: "Nur lokal", spielerIds: [] }],
    eigeneKarten: [{ id: "eigen-1", text: "lokal alt" }, { id: "eigen-9", text: "nur lokal" }, 42],
    eigeneTitel: [{ id: "eigen-t9", titel: "Lokal", regel: "abstimmung" }],
    spielstaende: [{ id: "s1", name: "alt" }, { id: "s9", name: "lokal" }],
    theme: "aqua",
    rundenEinstellungen: { stufe: 1, ziel: 50 },
    pin: "1234",
  }).s;
  const bk = parseBackup(JSON.stringify(createBackup(mk(alles()).s, NOW))).backup;
  const r = applyBackup(lokal, bk, "zusammenfuehren");
  assert.equal(r.ok, true);
  assert.deepEqual(lokal.get("spieler").map((p) => [p.id, p.name]), [["p1", "Anna"], ["p9", "Lokal"], ["p2", "Ben"]]);
  assert.deepEqual(lokal.get("gruppen").map((g) => g.name).sort(), ["Freunde", "Nur lokal"]);
  assert.deepEqual(lokal.get("gruppen").find((g) => g.name === "Freunde").spielerIds, ["p1", "p2"]);
  const karten = lokal.get("eigeneKarten");
  assert.equal(karten.find((k) => k.id === "eigen-1").text, "Hi");
  assert.ok(karten.some((k) => k.id === "eigen-9"));
  assert.ok(karten.includes(42), "ungültiger lokaler Eintrag bleibt");
  assert.ok(karten.some((k) => k && k.kaputt === true), "ungültiger Backup-Eintrag bleibt");
  assert.ok(karten.includes("müll"));
  assert.deepEqual(lokal.get("eigeneTitel").map((t) => t.id).sort(), ["eigen-t1", "eigen-t9"]);
  assert.deepEqual(lokal.get("spielstaende").map((x) => [x.id, x.name]).sort(), [["s1", "Abend"], ["s9", "lokal"]]);
  assert.equal(lokal.get("theme"), "kohle", "Backup überschreibt");
  assert.deepEqual(lokal.get("rundenEinstellungen"), { stufe: 2, tempo: "schnell" });
  assert.equal(lokal.get("pin"), "1234", "nicht im Backup -> bleibt");
});

test("zusammenfuehren zweimal hintereinander erzeugt keine Dubletten (auch ungültige Einträge)", () => {
  const lokal = mk(alles()).s;
  const bk = parseBackup(JSON.stringify(createBackup(lokal, NOW))).backup;
  applyBackup(lokal, bk, "zusammenfuehren");
  applyBackup(lokal, bk, "zusammenfuehren");
  assert.equal(lokal.get("eigeneKarten").length, 3);
  assert.equal(lokal.get("spieler").length, 2);
});

test("parseBackup: kaputtes JSON, falsches Format, falsche/neue Version, daten kein Objekt -> deutsche Meldung", () => {
  const gut = createBackup(mk().s, NOW);
  const faelle = [
    "{kaputt",
    "",
    "null",
    "[]",
    JSON.stringify({ ...gut, format: "etwas-anderes" }),
    JSON.stringify({ ...gut, format: undefined }),
    JSON.stringify({ ...gut, version: 2 }),
    JSON.stringify({ ...gut, version: "1" }),
    JSON.stringify({ ...gut, version: undefined }),
    JSON.stringify({ ...gut, daten: null }),
    JSON.stringify({ ...gut, daten: [] }),
    JSON.stringify({ ...gut, daten: "x" }),
    JSON.stringify({ ...gut, daten: { ...gut.daten, spieler: "nein" } }),
    JSON.stringify({ ...gut, daten: { ...gut.daten, einstellungen: [] } }),
  ];
  for (const f of faelle) {
    const r = parseBackup(f);
    assert.equal(r.ok, false, f);
    assert.equal(typeof r.fehler, "string");
    assert.ok(r.fehler.length > 10);
  }
  assert.match(parseBackup("{kaputt").fehler, /JSON|Datei/);
  assert.match(parseBackup(JSON.stringify({ ...gut, version: 2 })).fehler, /Version/);
  assert.equal(parseBackup(123).ok, false);
  assert.equal(parseBackup(undefined).ok, false);
});

test("fehlerhaftes Backup: applyBackup ändert den Speicher nicht (alles oder nichts)", () => {
  const { s, b } = mk(alles());
  const vorher = JSON.stringify([...Array(1)].map(() => Object.fromEntries(["spieler", "gruppen", "eigeneKarten", "eigeneTitel", "spielstaende", "theme", "rundenEinstellungen", "letzteAenderung"].map((k) => [k, b.getItem(`insideme.${k}`)]))));
  const schlecht = { format: "insideme-backup", version: 1, erstellt: "x", daten: { spieler: [{ id: "neu", name: "X" }], gruppen: [], einstellungen: { theme: 5 }, eigeneKarten: "kaputt", eigeneTitel: [], spielstaende: [] } };
  for (const modus of ["ersetzen", "zusammenfuehren"]) {
    const r = applyBackup(s, schlecht, modus);
    assert.equal(r.ok, false);
    assert.equal(typeof r.fehler, "string");
  }
  assert.equal(applyBackup(s, null, "ersetzen").ok, false);
  assert.equal(applyBackup(s, createBackup(s, NOW), "unbekannt").ok, false);
  const nachher = JSON.stringify([...Array(1)].map(() => Object.fromEntries(["spieler", "gruppen", "eigeneKarten", "eigeneTitel", "spielstaende", "theme", "rundenEinstellungen", "letzteAenderung"].map((k) => [k, b.getItem(`insideme.${k}`)]))));
  assert.equal(nachher, vorher);
});

test("Schreibfehler mitten im Anwenden: alles wird zurückgerollt", () => {
  const b = memoryBackend();
  const s0 = createStore(b, { now: () => NOW });
  for (const [k, v] of Object.entries(alles())) s0.set(k, v);
  let n = 0;
  const flaky = { ...b, getItem: b.getItem, removeItem: b.removeItem, setItem(k, v) { n += 1; if (n === 3) throw new Error("Quota"); b.setItem(k, v); } };
  const s = createStore(flaky, { now: () => NOW });
  const snap = (k) => b.getItem(`insideme.${k}`);
  const vorher = ["spieler", "gruppen", "eigeneKarten", "eigeneTitel", "spielstaende", "theme", "stufe4", "rundenEinstellungen"].map(snap);
  const neu = { format: "insideme-backup", version: 1, erstellt: "x", daten: { spieler: [{ id: "n", name: "N" }], gruppen: [], einstellungen: { theme: "aqua" }, eigeneKarten: [], eigeneTitel: [], spielstaende: [] } };
  n = 0;
  const r = applyBackup(s, neu, "ersetzen");
  assert.equal(r.ok, false);
  assert.match(r.fehler, /Speicher/);
  assert.deepEqual(["spieler", "gruppen", "eigeneKarten", "eigeneTitel", "spielstaende", "theme", "stufe4", "rundenEinstellungen"].map(snap), vorher);
});

test("needsReminder: Grenzfälle", () => {
  const now = new Date("2026-12-12T12:00:00Z");
  const vor = (tage) => new Date(now.getTime() - tage * 86400000).toISOString();
  assert.equal(needsReminder(vor(13), vor(1), now), false);
  assert.equal(needsReminder(vor(14), vor(1), now), false, "genau 14 Tage ist nicht mehr als 14");
  assert.equal(needsReminder(vor(15), vor(1), now), true);
  assert.equal(needsReminder(vor(30), null, now), false, "keine Änderung");
  assert.equal(needsReminder(vor(30), vor(31), now), false, "Änderung vor dem Backup");
  assert.equal(needsReminder(vor(30), vor(30), now), false, "gleichzeitig");
  assert.equal(needsReminder(null, vor(1), now), true, "nie gesichert, es gibt Daten");
  assert.equal(needsReminder(null, null, now), false);
  assert.equal(needsReminder("quatsch", vor(1), now), true);
  assert.equal(needsReminder(vor(30), "quatsch", now), false);
});

test("markBackupDone setzt letztesBackup", () => {
  const { s } = mk();
  markBackupDone(s, NOW);
  assert.equal(s.get("letztesBackup"), NOW.toISOString());
});

test("exportPack / parsePack", () => {
  const karten = [{ id: "eigen-1", art: "wahrheit", stufe: 2, typ: "solo", text: "Hallo {name}", timer: null, minSpieler: 2, aktiv: true }];
  const pack = exportPack(karten, "Mein Paket");
  assert.deepEqual(pack, { format: "insideme-pack", version: 1, name: "Mein Paket", karten });
  const r = parsePack(JSON.stringify(pack));
  assert.equal(r.ok, true);
  assert.equal(r.pack.name, "Mein Paket");
  assert.equal(r.pack.karten.length, 1);
  assert.equal(r.ungueltig, 0);
  for (const f of ["{x", "[]", JSON.stringify({ ...pack, format: "insideme-backup" }), JSON.stringify({ ...pack, version: 9 }), JSON.stringify({ ...pack, karten: {} })]) {
    const e = parsePack(f);
    assert.equal(e.ok, false, f);
    assert.equal(typeof e.fehler, "string");
  }
  const mixed = parsePack(JSON.stringify({ ...pack, karten: [...karten, { id: "x" }, "y"] }));
  assert.equal(mixed.ok, true);
  assert.equal(mixed.pack.karten.length, 1);
  assert.equal(mixed.ungueltig, 2);
});

test("importPack: neue ids bei Kollision, identische Karte wird nicht doppelt, ungültige lokale Einträge bleiben", () => {
  const k = (id, text) => ({ id, art: "wahrheit", stufe: 1, typ: "solo", text, timer: null, minSpieler: 2, aktiv: true });
  const { s } = mk({ eigeneKarten: [k("eigen-1", "lokal"), { kaputt: 1 }] });
  const pack = { name: "P", karten: [k("eigen-1", "fremd"), k("eigen-2", "neu"), k("eigen-2", "neu")] };
  const r = importPack(s, pack);
  assert.equal(r.ok, true);
  assert.equal(r.hinzugefuegt, 2);
  assert.equal(r.uebersprungen, 1, "doppelte Karte im Paket");
  const karten = s.get("eigeneKarten");
  assert.equal(karten.length, 4);
  assert.equal(new Set(karten.filter((x) => x.id).map((x) => x.id)).size, 3, "alle ids eindeutig");
  assert.equal(karten.find((x) => x.id === "eigen-1").text, "lokal", "bestehende Karte unverändert");
  assert.ok(karten.some((x) => x.text === "fremd" && x.id !== "eigen-1"));
  const again = importPack(s, { name: "P", karten: [k("eigen-2", "neu")] });
  assert.equal(again.hinzugefuegt, 0);
  assert.equal(s.get("eigeneKarten").length, 4);
});

test("importPack: nicht-Array im Speicher wird nie überschrieben", () => {
  const { s } = mk({ eigeneKarten: "kaputt" });
  const r = importPack(s, { name: "P", karten: [{ id: "eigen-1", art: "wahrheit", stufe: 1, typ: "solo", text: "x", timer: null, minSpieler: 2 }] });
  assert.equal(r.ok, false);
  assert.equal(s.get("eigeneKarten"), "kaputt");
});

const gutBackup = (daten) => ({ format: "insideme-backup", version: 1, erstellt: "x", daten: { spieler: [], gruppen: [], einstellungen: {}, eigeneKarten: [], eigeneTitel: [], spielstaende: [], ...daten } });

test("Rollback stellt fehlende Schlüssel (entfernen) und kaputte Rohwerte exakt wieder her", () => {
  const b = memoryBackend();
  b.setItem("insideme.gruppen", "{kaputtes json");
  b.setItem("insideme.spieler", JSON.stringify([{ id: "a", name: "A" }]));
  // eigeneTitel und theme fehlen absichtlich
  let n = 0;
  const flaky = { getItem: b.getItem, removeItem: b.removeItem, setItem(k, v) { n += 1; if (n === 5) throw new Error("Quota"); b.setItem(k, v); } };
  const s = createStore(flaky, { now: () => NOW });
  const keys = ["spieler", "gruppen", "eigeneTitel", "eigeneKarten", "spielstaende", "theme"];
  const vorher = keys.map((k) => b.getItem(`insideme.${k}`));
  const r = applyBackup(s, gutBackup({ spieler: [{ id: "n", name: "N" }], gruppen: [], eigeneTitel: [{ id: "t", titel: "T" }], eigeneKarten: [], spielstaende: [], einstellungen: { theme: "aqua" } }), "ersetzen");
  assert.equal(r.ok, false);
  assert.deepEqual(keys.map((k) => b.getItem(`insideme.${k}`)), vorher, "absent bleibt absent, kaputt bleibt kaputt");
  assert.match(r.fehler, /nichts verändert/);
});

test("scheitert auch der Rollback, behauptet die Meldung nicht „nichts verändert“", () => {
  const b = memoryBackend();
  b.setItem("insideme.spieler", JSON.stringify([{ id: "a" }]));
  let aus = false;
  const flaky = { getItem: b.getItem, removeItem: b.removeItem, setItem(k, v) { if (aus || k.endsWith("gruppen")) { aus = true; throw new Error("Quota"); } b.setItem(k, v); } };
  const s = createStore(flaky, { now: () => NOW });
  const r = applyBackup(s, gutBackup({ spieler: [{ id: "n" }], gruppen: [] }), "ersetzen");
  assert.equal(r.ok, false);
  assert.doesNotMatch(r.fehler, /nichts verändert/);
  assert.match(r.fehler, /Backup/);
});

test("Backups mit Nicht-Objekt-Einträgen in spieler/gruppen/eigeneTitel/spielstaende werden abgelehnt, eigeneKarten darf Ungültiges enthalten", () => {
  const { s, b } = mk({ spieler: [{ id: "a", name: "A" }] });
  const vorher = b.getItem("insideme.spieler");
  for (const key of ["spieler", "gruppen", "eigeneTitel", "spielstaende"]) {
    for (const junk of ["text", 5, null, [1]]) {
      const bk = gutBackup({ [key]: [{ id: "x" }, junk] });
      for (const modus of ["ersetzen", "zusammenfuehren"]) {
        const r = applyBackup(s, bk, modus);
        assert.equal(r.ok, false, `${key} ${JSON.stringify(junk)}`);
      }
      assert.equal(parseBackup(JSON.stringify(bk)).ok, false);
    }
  }
  assert.equal(b.getItem("insideme.spieler"), vorher);
  assert.equal(applyBackup(s, gutBackup({ eigeneKarten: ["müll", 5, null, { x: 1 }] }), "zusammenfuehren").ok, true);
});

test("doppelte ids innerhalb einer Backup-Liste: der erste gewinnt", () => {
  for (const modus of ["ersetzen", "zusammenfuehren"]) {
    const { s } = mk();
    const r = applyBackup(s, gutBackup({
      spieler: [{ id: "p", name: "Erster" }, { id: "p", name: "Zweiter" }, { id: "q", name: "Q" }],
      spielstaende: [{ id: "s", name: "1" }, { id: "s", name: "2" }],
    }), modus);
    assert.equal(r.ok, true);
    assert.deepEqual(s.get("spieler").map((p) => p.name), ["Erster", "Q"], modus);
    assert.deepEqual(s.get("spielstaende").map((p) => p.name), ["1"], modus);
  }
});

test("PIN: nie im Export, nie im Import (beide Modi), lokale PIN bleibt", () => {
  const { s } = mk({ ...alles(), pin: "4711" });
  const bk = createBackup(s, NOW);
  assert.ok(!("pin" in bk.daten.einstellungen));
  assert.ok(!JSON.stringify(bk).includes("4711"));
  const fremd = JSON.parse(JSON.stringify(bk));
  fremd.daten.einstellungen.pin = "9999";
  assert.equal(parseBackup(JSON.stringify(fremd)).ok, true, "alte Backups mit PIN bleiben lesbar");
  for (const modus of ["zusammenfuehren", "ersetzen"]) {
    const ziel = mk({ pin: "1234", theme: "aqua" }).s;
    assert.equal(applyBackup(ziel, fremd, modus).ok, true);
    assert.equal(ziel.get("pin", null), "1234", modus);
    assert.equal(ziel.get("theme"), "kohle");
    const ohne = mk({ theme: "aqua" }).s;
    applyBackup(ohne, fremd, modus);
    assert.equal(ohne.get("pin", null), null, `${modus}: keine PIN aus dem Backup`);
  }
});

const snapshot = (zeit = "2026-12-12T09:00:00.000Z", extra = {}) => ({
  spielId: "wahrheit-oder-pflicht",
  gameState: { session: { spieler: [{ id: "p1", name: "Anna" }, { id: "p2", name: "Ben" }] }, zug: 3, ...extra },
  rundenEinstellungen: {},
  zeit,
});

test("createBackup nimmt den laufenden Stand als automatischen Spielstand auf, ohne den Speicher zu ändern", () => {
  const { s } = mk({ ...alles(), laufend: snapshot() });
  const bk = createBackup(s, NOW);
  assert.equal(bk.daten.spielstaende.length, 2);
  const auto = bk.daten.spielstaende[1];
  assert.equal(auto.auto, true);
  assert.match(auto.name, /^Automatisch gesichert: Wahrheit oder Pflicht/);
  assert.equal(typeof auto.id, "string");
  assert.deepEqual(auto.gameState, snapshot().gameState);
  assert.equal(s.get("spielstaende").length, 1, "Speicher bleibt unverändert");
  assert.deepEqual(parseBackup(JSON.stringify(bk)).vorschau.spielstaende, 2);
});

test("createBackup: laufender Stand nicht doppelt, wenn schon als automatischer Spielstand oder gleiche Zeit vorhanden", () => {
  const l = snapshot();
  const auto = { ...l, id: "save-x", name: "Automatisch gesichert: …", auto: true };
  assert.equal(createBackup(mk({ laufend: l, spielstaende: [auto] }).s, NOW).daten.spielstaende.length, 1);
  assert.equal(createBackup(mk({ laufend: l, spielstaende: [{ ...l, id: "save-y", name: "Abend" }] }).s, NOW).daten.spielstaende.length, 1);
  const zweimal = mk({ laufend: l }).s;
  const bk = createBackup(zweimal, NOW);
  applyBackup(zweimal, bk, "zusammenfuehren");
  applyBackup(zweimal, createBackup(zweimal, NOW), "zusammenfuehren");
  assert.equal(zweimal.get("spielstaende").length, 1, "wiederholtes Einspielen bleibt ohne Dubletten");
});

test("createBackup ignoriert einen kaputten laufenden Stand", () => {
  assert.equal(createBackup(mk({ laufend: { spielId: "x" } }).s, NOW).daten.spielstaende.length, 0);
});
