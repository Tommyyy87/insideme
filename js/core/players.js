// Spieler-Datenmodell. Reine Logik, ohne DOM.
const GENDERS = ["m", "w", "d"];

export function createPlayer(partial = {}) {
  return {
    id: partial.id ?? globalThis.crypto.randomUUID(),
    name: partial.name ?? "",
    geschlecht: partial.geschlecht ?? "d",
    // Fehlt `mag`, gilt „alle“. Ist es vorhanden, aber teils ungültig, bleiben nur die gültigen Einträge –
    // nie stillschweigend mehr, als gespeichert war (leer = ungültiger Spieler, siehe validatePlayer).
    mag: Array.isArray(partial.mag) ? [...new Set(partial.mag.filter((g) => GENDERS.includes(g)))] : [...GENDERS],
    kleidung: partial.kleidung ?? 5,
    paarMit: partial.paarMit ?? null,
  };
}

/** @returns {string[]} Fehlertexte; leer = gültig. */
export function validatePlayer(p) {
  const errors = [];
  if (typeof p.name !== "string" || p.name.trim() === "") errors.push("Bitte einen Namen eingeben.");
  if (!GENDERS.includes(p.geschlecht)) errors.push("Bitte ein Geschlecht wählen.");
  if (!Array.isArray(p.mag) || p.mag.length === 0 || !p.mag.every((g) => GENDERS.includes(g)))
    errors.push("Bitte mindestens ein Geschlecht für „Aufgaben mit“ wählen.");
  if (!Number.isInteger(p.kleidung) || p.kleidung < 0 || p.kleidung > 10)
    errors.push("Kleidungsstücke müssen zwischen 0 und 10 liegen.");
  return errors;
}

/** Setzt Paar beidseitig und löst alte Paare. idB=null löst nur. Gibt neue Liste zurück. */
export function setPair(players, idA, idB = null) {
  const partner = idB === idA ? null : idB;
  const involved = new Set([idA, partner].filter(Boolean));
  const old = new Set();
  for (const p of players) if (involved.has(p.id) && p.paarMit) old.add(p.paarMit);
  return players.map((p) => {
    if (p.id === idA) return { ...p, paarMit: partner };
    if (p.id === partner) return { ...p, paarMit: idA };
    if (old.has(p.id) || involved.has(p.paarMit)) return { ...p, paarMit: null };
    return { ...p };
  });
}

/** Darf `a` mit `b` eine Partner-Aufgabe machen? Gilt für jede Stufe ≥ nurPartnerAbStufe (auch 4). */
export function canPair(a, b, stufe, regeln) {
  if (a.id === b.id) return false;
  if (!a.mag.includes(b.geschlecht) || !b.mag.includes(a.geschlecht)) return false;
  const ab = regeln?.nurPartnerAbStufe ?? null;
  if (ab !== null && stufe >= ab) return a.paarMit === b.id;
  return true;
}

/** Mögliche Partner für den aktiven Spieler. Neue Liste, Eingaben bleiben unverändert. */
export function eligiblePartners(aktiv, alle, stufe, regeln, { brauchtKleidung = false } = {}) {
  return alle.filter(
    (p) => p.id !== aktiv.id && canPair(aktiv, p, stufe, regeln) && (!brauchtKleidung || p.kleidung > 0),
  );
}

/**
 * Teilt gespeicherte Spieler in spielbare (gültig) und verworfene (mit Fehlern). Unlesbare Einträge zählen als verworfen.
 * @returns {{gueltig: object[], verworfen: {name: string, fehler: string[]}[]}}
 */
export function spielbareSpieler(liste) {
  const gueltig = [];
  const verworfen = [];
  for (const roh of Array.isArray(liste) ? liste : []) {
    const p = roh && typeof roh === "object" ? createPlayer(roh) : null;
    const fehler = p ? validatePlayer(p) : ["Kein gültiger Spieler."];
    if (p && fehler.length === 0) gueltig.push(p);
    else verworfen.push({ name: typeof roh?.name === "string" && roh.name.trim() ? roh.name.trim() : "Unbenannt", fehler });
  }
  return { gueltig, verworfen };
}

/**
 * Warnung, wenn „nur mit eigenem Partner“ gilt, aber niemand seinen Partner in der Runde hat.
 * @returns {string|null}
 */
export function partnerWarnung(spieler, nurPartnerAbStufe) {
  if (nurPartnerAbStufe === null || nurPartnerAbStufe === undefined) return null;
  const ids = new Set(spieler.map((p) => p.id));
  if (spieler.some((p) => p.paarMit && ids.has(p.paarMit))) return null;
  return `Niemand hat seinen Partner in der Runde – Partnerkarten fallen ab Stufe ${nurPartnerAbStufe} weg.`;
}
