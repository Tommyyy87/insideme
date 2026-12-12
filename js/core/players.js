// Spieler-Datenmodell. Reine Logik, ohne DOM.
const GENDERS = ["m", "w", "d"];

export function createPlayer(partial = {}) {
  return {
    id: partial.id ?? globalThis.crypto.randomUUID(),
    name: partial.name ?? "",
    geschlecht: partial.geschlecht ?? "d",
    mag: Array.isArray(partial.mag) ? [...partial.mag] : [...GENDERS],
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
