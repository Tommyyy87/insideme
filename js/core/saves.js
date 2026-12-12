// Spielstände: automatischer Stand (`laufend`) und benannte Spielstände (`spielstaende`).
// Reine Logik, ohne DOM. Ein Snapshot ist { spielId, gameState, rundenEinstellungen, zeit }
// und enthält nur JSON: nie das Spielmodul (`mod`) und nie den Kartenpool (`ctx.karten`).
// Die Spieler stehen in gameState.session.spieler – Fortsetzen nutzt immer diese Kopie.

const LAUFEND = "laufend";
const SPIELSTAENDE = "spielstaende";

const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const pad = (n) => String(n).padStart(2, "0");
const kopie = (x) => JSON.parse(JSON.stringify(x));

const SPIEL_TITEL = {
  "wahrheit-oder-pflicht": "Wahrheit oder Pflicht",
  "ich-hab-noch-nie": "Ich hab noch nie",
};

/** Hat der Snapshot alles, was zum Fortsetzen nötig ist? */
export function istSnapshot(x) {
  return (
    isObj(x) &&
    typeof x.spielId === "string" &&
    x.spielId !== "" &&
    isObj(x.gameState) &&
    isObj(x.gameState.session) &&
    Array.isArray(x.gameState.session.spieler) &&
    x.gameState.session.spieler.every((p) => isObj(p) && typeof p.id === "string")
  );
}

/**
 * Baut einen Snapshot als tiefe JSON-Kopie (spätere Änderungen am Spiel verändern ihn nicht).
 * @param {{spielId: string, gameState: object, rundenEinstellungen: object}} teile
 */
export function makeSnapshot({ spielId, gameState, rundenEinstellungen }, now = new Date()) {
  return kopie({ spielId, gameState, rundenEinstellungen: rundenEinstellungen ?? {}, zeit: now.toISOString() });
}

/** Spielzustand zum Fortsetzen: tiefe Kopie aus dem Snapshot (inkl. seiner Spieler). */
export const snapshotState = (snapshot) => kopie(snapshot.gameState);

/** Namen der Spieler im Snapshot. */
export const snapshotSpielerNamen = (snapshot) => snapshot.gameState.session.spieler.map((p) => String(p.name ?? p.id));

// ---------- automatischer Stand ----------

/** Speichert den laufenden Stand. @returns {boolean} false, wenn Speichern nicht möglich war (alter Stand bleibt). */
export function autosave(store, teile, now = new Date()) {
  return store.set(LAUFEND, makeSnapshot(teile, now));
}

/** Laufender Stand oder null (fehlt/kaputt). */
export function loadAutosave(store) {
  const s = store.get(LAUFEND, null);
  return istSnapshot(s) ? s : null;
}

export const clearAutosave = (store) => store.remove(LAUFEND);

// ---------- benannte Spielstände ----------

/** Roh gespeicherte Liste; null, wenn dort etwas steht, das keine Liste ist (dann nie überschreiben). */
function rohListe(store) {
  const roh = store.get(SPIELSTAENDE, []);
  return Array.isArray(roh) ? roh : null;
}

const istEintrag = (e) => istSnapshot(e) && typeof e.id === "string" && e.id !== "";

function neueId() {
  const c = globalThis.crypto;
  return `save-${typeof c?.randomUUID === "function" ? c.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`}`;
}

/** „TT.MM., HH:MM“ in Ortszeit; leer bei ungültigem Datum. */
export function formatZeit(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}., ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const spielTitel = (spielId) => SPIEL_TITEL[spielId] ?? spielId;

/** Standardname eines Spielstands: „{Spielname} {TT.MM.}“. */
export function standardName(spielId, now = new Date()) {
  return `${spielTitel(spielId)} ${pad(now.getDate())}.${pad(now.getMonth() + 1)}.`;
}

/**
 * Legt einen benannten Spielstand an. Leerer Name → Standardname.
 * @returns {object|null} der Eintrag, oder null (Speichern nicht möglich / Liste im Speicher unlesbar)
 */
export function saveNamed(store, name, snapshot, now = new Date(), idFn = neueId) {
  const liste = rohListe(store);
  if (!liste || !istSnapshot(snapshot)) return null;
  const sauber = String(name ?? "").trim();
  const eintrag = { ...kopie(snapshot), id: idFn(), name: sauber || standardName(snapshot.spielId, now), zeit: now.toISOString() };
  return store.set(SPIELSTAENDE, [...liste, eintrag]) ? eintrag : null;
}

/** Gültige Spielstände, neueste zuerst, mit `spielerNamen` und `spielName`. Ungültige Rohdaten bleiben im Speicher, werden aber nicht angezeigt. */
export function listSaves(store) {
  const liste = rohListe(store) ?? [];
  return liste
    .filter(istEintrag)
    .map((e) => ({ ...e, name: String(e.name ?? ""), spielerNamen: snapshotSpielerNamen(e), spielName: spielTitel(e.spielId) }))
    .sort((a, b) => String(b.zeit).localeCompare(String(a.zeit)));
}

/** Benennt um. @returns {boolean} */
export function renameSave(store, id, name) {
  const liste = rohListe(store);
  const sauber = String(name ?? "").trim();
  if (!liste || !sauber || !liste.some((e) => isObj(e) && e.id === id)) return false;
  return store.set(SPIELSTAENDE, liste.map((e) => (isObj(e) && e.id === id ? { ...e, name: sauber } : e)));
}

/** Löscht genau diesen Eintrag. @returns {boolean} */
export function deleteSave(store, id) {
  const liste = rohListe(store);
  if (!liste || !liste.some((e) => isObj(e) && e.id === id)) return false;
  return store.set(SPIELSTAENDE, liste.filter((e) => !(isObj(e) && e.id === id)));
}

const MAX_AUTO = 10;

/**
 * Sichert den laufenden Stand als automatischen Eintrag, bevor er durch ein anderes Spiel überschrieben wird
 * (neue Runde, Laden eines Spielstands). Schon gesicherte Stände (gleiche Zeit oder gleicher Inhalt) werden
 * nicht doppelt abgelegt; es bleiben höchstens 10 automatische Einträge (die neuesten). Benannte Spielstände
 * werden nie angefasst.
 * @returns {"keiner"|"gesichert"|"vorhanden"|"fehler"}
 */
export function archiviereLaufend(store, idFn = neueId) {
  const l = loadAutosave(store);
  if (!l) return "keiner";
  const liste = rohListe(store);
  if (!liste) return "fehler";
  const inhalt = JSON.stringify(l.gameState);
  if (liste.some((e) => isObj(e) && ((e.zeit === l.zeit && e.spielId === l.spielId) || (e.auto === true && e.spielId === l.spielId && JSON.stringify(e.gameState) === inhalt)))) return "vorhanden";
  const eintrag = { ...kopie(l), id: idFn(), name: `Automatisch gesichert: ${spielTitel(l.spielId)} ${formatZeit(l.zeit)}`, auto: true };
  let neu = [...liste, eintrag];
  const alt = neu.filter((e) => isObj(e) && e.auto === true).sort((a, b) => String(b.zeit).localeCompare(String(a.zeit))).slice(MAX_AUTO);
  neu = neu.filter((e) => !alt.includes(e));
  return store.set(SPIELSTAENDE, neu) ? "gesichert" : "fehler";
}

/**
 * Darf der laufende Stand überschrieben werden? Nach einem fehlgeschlagenen Archivieren nur mit
 * ausdrücklicher Bestätigung der Person.
 */
export function darfLaufendErsetzen(archivErgebnis, bestaetigt = false) {
  if (archivErgebnis === "keiner" || archivErgebnis === "gesichert" || archivErgebnis === "vorhanden") return true;
  return archivErgebnis === "fehler" && bestaetigt === true;
}
