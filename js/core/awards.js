// Preisverleihung: Titel aus Statistik und Abstimmungen berechnen. Reine Logik, ohne DOM.

/** true, wenn der Abend mindestens einen Wahrheit-oder-Pflicht-Zug hatte (Voraussetzung für „Schamlos“). */
export function wopGespielt(session) {
  const stats = Object.values(session.stats ?? {});
  const summe = stats.reduce((n, s) => n + s.pflichtPunkte + s.wahrheitPunkte + s.jokerGenutzt, 0);
  if (summe > 0) return true;
  // Jede IHNN-Runde zählt einen Zug und erhöht ihnnRunden bei allen; ein Rest sind Wahrheit-oder-Pflicht-Züge.
  const ihnnRunden = Math.max(0, ...stats.map((s) => s.ihnnRunden));
  return (session.zug ?? 0) - ihnnRunden > 0;
}

const gewinnerMitWert = (kandidaten, wert, ziel) => kandidaten.filter((k) => wert(k) === ziel).map((k) => k.id);

/** Maximum > 0 → alle mit dem Maximum; sonst leer. */
function maximum(kandidaten, wert) {
  const max = Math.max(0, ...kandidaten.map(wert));
  return max > 0 ? gewinnerMitWert(kandidaten, wert, max) : [];
}

const statsRegel = (feld) => (session) =>
  maximum(session.spieler, (p) => session.stats[p.id]?.[feld] ?? 0);

const REGELN = {
  kleidungVerloren(session) {
    const verloren = (p) => session.stats[p.id]?.kleidungVerloren ?? 0;
    const top = maximum(session.spieler, verloren);
    if (top.length <= 1) return top;
    // Gleichstand: wer zuerst ganz ohne Kleidung war; ohne Nackt-Zug (oder gleich früh) → geteilt.
    const zuege = top.map((id) => [id, session.stats[id].ersteNacktZug]).filter(([, z]) => z !== null && z !== undefined);
    if (zuege.length === 0) return top;
    const frueh = Math.min(...zuege.map(([, z]) => z));
    return zuege.filter(([, z]) => z === frueh).map(([id]) => id);
  },
  kleidungUebrig(session) {
    const werte = session.spieler.map((p) => p.kleidung);
    if (werte.length === 0 || werte.every((w) => w === werte[0])) return [];
    return gewinnerMitWert(session.spieler, (p) => p.kleidung, Math.max(...werte));
  },
  nullJoker(session) {
    if (!wopGespielt(session)) return [];
    return session.spieler.filter((p) => (session.stats[p.id]?.jokerGenutzt ?? 0) === 0).map((p) => p.id);
  },
  jokerMax: statsRegel("jokerGenutzt"),
  pflichtMax: statsRegel("pflichtPunkte"),
  wahrheitMax: statsRegel("wahrheitPunkte"),
  ihnnMax: statsRegel("ihnnGetroffen"),
  ihnnMin(session) {
    const dabei = session.spieler.filter((p) => (session.stats[p.id]?.ihnnRunden ?? 0) >= 1);
    const treffer = (p) => session.stats[p.id].ihnnGetroffen;
    if (dabei.length === 0) return [];
    const min = Math.min(...dabei.map(treffer));
    if (dabei.every((p) => treffer(p) === min)) return []; // alle gleich: nichts zu küren
    return gewinnerMitWert(dabei, treffer, min);
  },
  stufe3Max: statsRegel("stufe3Punkte"),
};

/** Auswertung einer geheimen Abstimmung: Selbstwahl, Unbekannte und Mehrfachstimmen (erste zählt) werden ignoriert. */
function abstimmung(session, stimmenListe) {
  const ids = new Set(session.spieler.map((p) => p.id));
  const gesehen = new Set();
  const zaehler = new Map();
  for (const s of stimmenListe ?? []) {
    if (!s || !ids.has(s.von) || !ids.has(s.fuer) || s.von === s.fuer || gesehen.has(s.von)) continue;
    gesehen.add(s.von);
    zaehler.set(s.fuer, (zaehler.get(s.fuer) ?? 0) + 1);
  }
  const max = Math.max(0, ...zaehler.values());
  return max > 0 ? session.spieler.filter((p) => zaehler.get(p.id) === max).map((p) => p.id) : [];
}

/**
 * @param {object} session Session aus scoring.js
 * @param {{id:string,titel:string,beschreibung?:string,regel:string}[]} titel gebündelte und eigene Titel
 * @param {{[titelId:string]: {von:string, fuer:string}[]}} stimmen
 * @returns {{titelId:string, titel:string, gewinner:string[]}[]} nur Titel mit Gewinner, in Reihenfolge von `titel`
 */
export function computeAwards(session, titel, stimmen = {}) {
  const ergebnis = [];
  for (const t of titel) {
    const gewinner = t.regel === "abstimmung" ? abstimmung(session, stimmen?.[t.id]) : (REGELN[t.regel]?.(session) ?? []);
    if (gewinner.length > 0) ergebnis.push({ titelId: t.id, titel: t.titel, gewinner });
  }
  return ergebnis;
}
