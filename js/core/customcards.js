// Eigene Karten: Prüfen, Anlegen, Schnelleingabe, Kartenpool. Reine Logik, ohne DOM.

export const ARTEN = ["wahrheit", "pflicht", "aussage"];
export const TYPEN = ["solo", "partner", "gruppe"];
export const MAX_TEXT = 300;

const SPIEL_ARTEN = {
  "wahrheit-oder-pflicht": ["wahrheit", "pflicht"],
  "ich-hab-noch-nie": ["aussage"],
};

/** Welche Kartenarten gehören zu einem Spiel? Unbekanntes Spiel → []. */
export const artenFuerSpiel = (spielId) => [...(SPIEL_ARTEN[spielId] ?? [])];

const istInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

/**
 * Prüft eine Karte (eigene oder mitgelieferte). `aktiv` ist optional (fehlt = an).
 * @returns {string[]} deutsche Fehlermeldungen; leer = gültig
 */
export function validateCard(card) {
  if (!card || typeof card !== "object" || Array.isArray(card)) return ["Keine gültige Karte."];
  const err = [];
  if (typeof card.id !== "string" || !card.id) err.push("Die Karte hat keine ID.");
  if (!ARTEN.includes(card.art)) err.push("Art muss Wahrheit, Pflicht oder Aussage sein.");
  if (!istInt(card.stufe, 1, 4)) err.push("Stufe muss 1 bis 4 sein.");
  if (!TYPEN.includes(card.typ)) err.push("Typ muss Solo, Partner oder Gruppe sein.");

  const text = typeof card.text === "string" ? card.text.trim() : "";
  if (!text) err.push("Bitte einen Text eingeben.");
  else if (text.length > MAX_TEXT) err.push(`Der Text ist zu lang (höchstens ${MAX_TEXT} Zeichen).`);

  if (card.timer !== null && !istInt(card.timer, 5, 600)) err.push("Der Timer muss aus sein oder 5 bis 600 Sekunden dauern.");
  if (!istInt(card.minSpieler, 2, 10)) err.push("Die Mindestzahl an Spielern muss 2 bis 10 sein.");
  if (card.nurNackt !== undefined && typeof card.nurNackt !== "boolean") err.push("„Nur wenn nackt“ muss an oder aus sein.");
  if (card.aktiv !== undefined && typeof card.aktiv !== "boolean") err.push("„Aktiv“ muss an oder aus sein.");

  const a = card.auszieh;
  let ausziehPartner = false;
  if (a !== undefined) {
    if (!a || typeof a !== "object" || Array.isArray(a)) err.push("Ausziehen ist ungültig.");
    else {
      if (a.wer !== "name" && a.wer !== "partner") err.push("Ausziehen: Wer muss „ich“ oder „Partner“ sein.");
      if (!istInt(a.anzahl, 1, 3)) err.push("Ausziehen: Anzahl muss 1 bis 3 sein.");
      ausziehPartner = a.wer === "partner";
    }
  }

  if (text) {
    const hatPartner = text.includes("{partner}");
    if (card.typ === "partner" && !hatPartner) err.push("Eine Partner-Karte braucht {partner} im Text.");
    if (hatPartner && card.typ !== "partner" && !ausziehPartner) err.push("{partner} im Text braucht den Typ Partner (oder Ausziehen für den Partner).");
  }
  if (card.art === "aussage") {
    if (card.typ !== "solo" && card.typ !== "gruppe") err.push("Eine Aussage kann nur Solo oder Gruppe sein.");
    if (a !== undefined) err.push("Eine Aussage kann kein Ausziehen enthalten.");
  }
  return err;
}

function neueId() {
  const c = globalThis.crypto;
  const u = typeof c?.randomUUID === "function" ? c.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `eigen-${u}`;
}

/** Neue eigene Karte mit Standardwerten; `partial` überschreibt. */
export function newCard(partial = {}) {
  const card = { art: "wahrheit", stufe: 2, typ: "solo", text: "", timer: null, minSpieler: 2, aktiv: true, ...partial };
  for (const k of Object.keys(card)) if (card[k] === undefined) delete card[k];
  card.id = neueId();
  return card;
}

/** Eine Karte pro nicht-leerer Zeile (getrimmt); Zeilen mit „#“ am Anfang werden ignoriert. */
export function parseBulk(text, defaults = {}) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((z) => z.trim())
    .filter((z) => z && !z.startsWith("#"))
    .map((z) => newCard({ ...defaults, text: z }));
}

/** Kartenpool für eine Runde: mitgeliefert, nur aktive eigene oder beides. */
export function mergeCardPool(mitgeliefert, eigene, modus) {
  const bundled = Array.isArray(mitgeliefert) ? mitgeliefert : [];
  const aktive = (Array.isArray(eigene) ? eigene : []).filter((k) => k && k.aktiv !== false);
  if (modus === "eigene") return aktive;
  if (modus === "gemischt") return [...bundled, ...aktive];
  return bundled;
}

/** Gibt es im Pool mindestens eine Karte dieser Stufe? */
export const hatKartenFuerStufe = (pool, stufe) => pool.some((k) => k.stufe === stufe);

/**
 * Trennt gespeicherte Einträge in gültige Karten (aktiv ergänzt, eindeutige ID) und ungültige/unbekannte Rohdaten.
 * Ungültiges wird nie verworfen, damit beim Speichern nichts verloren geht.
 */
export function trenneEigene(roh) {
  const gueltig = [];
  const ungueltig = [];
  if (!Array.isArray(roh)) return { gueltig, ungueltig };
  const gesehen = new Set();
  for (const k of roh) {
    if (validateCard(k).length || gesehen.has(k.id)) { ungueltig.push(k); continue; }
    gesehen.add(k.id);
    gueltig.push({ ...k, aktiv: k.aktiv !== false });
  }
  return { gueltig, ungueltig };
}

/** Nur die gültigen gespeicherten Karten (für das Spiel). */
export const ladeEigene = (roh) => trenneEigene(roh).gueltig;
