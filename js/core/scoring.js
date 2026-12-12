// Punkte, Kleidung, Statistik. Reine Logik, ohne DOM; alle Funktionen geben neue Objekte zurück.
const MAX_KLEIDUNG = 10;

const leereStats = () => ({
  pflichtPunkte: 0,
  wahrheitPunkte: 0,
  stufe3Punkte: 0,
  jokerGenutzt: 0,
  kleidungVerloren: 0,
  ersteNacktZug: null,
  ihnnGetroffen: 0,
  ihnnRunden: 0,
  getrunken: 0,
});

export function createSession({ spieler, einstellungen = {} }) {
  const e = einstellungen;
  const joker = e.jokerProPerson ?? 3;
  return {
    spieler: spieler.map((p) => ({ ...p, mag: [...p.mag] })),
    punkte: Object.fromEntries(spieler.map((p) => [p.id, 0])),
    joker: Object.fromEntries(spieler.map((p) => [p.id, joker])),
    stats: Object.fromEntries(spieler.map((p) => [p.id, leereStats()])),
    zug: 0,
    gemeinsam: e.gemeinsamesKonto ? { ziel: e.ziel ?? 100, belohnung: e.belohnung ?? "" } : null,
    // Intern gemerkt, damit applyResult ohne die Einstellungen auskommt.
    regeln: { punkteAn: e.punkteAn !== false, strafeFrei: e.strafeFrei === true },
  };
}

export function totalPoints(session) {
  return Object.values(session.punkte).reduce((summe, p) => summe + p, 0);
}

/** Hat dieser Zug das gemeinsame Ziel gerade erst erreicht (vorher darunter, nachher darauf oder darüber)? */
export function zielNeuErreicht(vorher, nachher) {
  const ziel = nachher.gemeinsam?.ziel;
  if (!ziel) return false;
  return totalPoints(vorher) < ziel && totalPoints(nachher) >= ziel;
}

/** Text für das erreichte gemeinsame Ziel. */
export function zielMeldung(session) {
  const b = String(session.gemeinsam?.belohnung ?? "").trim();
  return b ? `Geschafft! Belohnung: ${b}` : "Geschafft! Das Ziel ist erreicht.";
}

const teile = (n) => (n === 1 ? "ein Teil" : `${n} Teile`);
const punkteText = (n) => (n === 1 ? "1 Punkt" : `${n} Punkte`);

/** Zieht bis zu `anzahl` Teile ab und liefert die tatsächlich entfernten; mutiert `draft` (nur für interne Wiederverwendung auf Kopien aus `kopie`). */
export function ausziehen(draft, id, anzahl) {
  const p = draft.spieler.find((s) => s.id === id);
  if (!p) return 0;
  const entfernt = Math.min(Math.max(anzahl, 0), p.kleidung);
  if (entfernt === 0) return 0;
  p.kleidung -= entfernt;
  draft.stats[id].kleidungVerloren += entfernt;
  if (p.kleidung === 0 && draft.stats[id].ersteNacktZug === null) draft.stats[id].ersteNacktZug = draft.zug;
  return entfernt;
}

export function kopie(session) {
  return {
    ...session,
    spieler: session.spieler.map((p) => ({ ...p })),
    punkte: { ...session.punkte },
    joker: { ...session.joker },
    stats: Object.fromEntries(Object.entries(session.stats).map(([id, s]) => [id, { ...s }])),
    gemeinsam: session.gemeinsam ? { ...session.gemeinsam } : null,
  };
}

export function applyResult(session, { spielerId, partnerId = null, card, ergebnis, zufallBonus = false, strafeWahl }) {
  const person = session.spieler.find((p) => p.id === spielerId);
  const name = person?.name ?? spielerId;

  if (ergebnis === "joker" && (session.joker[spielerId] ?? 0) <= 0) {
    return { session, meldung: "Keine Joker mehr" };
  }

  const s = kopie(session);
  s.zug += 1;
  const punkteAn = session.regeln?.punkteAn !== false;
  const stats = s.stats[spielerId];
  let meldung = "";

  if (ergebnis === "erledigt") {
    const punkte = (card.stufe ?? 0) + (zufallBonus ? 1 : 0);
    if (stats) {
      if (card.art === "pflicht") stats.pflichtPunkte += punkte;
      if (card.art === "wahrheit") stats.wahrheitPunkte += punkte;
      if (card.stufe >= 3) stats.stufe3Punkte += punkte;
    }
    if (punkteAn && spielerId in s.punkte) s.punkte[spielerId] += punkte;
    meldung = punkteAn ? `${name} bekommt ${punkteText(punkte)}` : `${name} hat erledigt`;

    if (card.auszieh) {
      const betroffenId = card.auszieh.wer === "partner" ? partnerId : spielerId;
      const entfernt = betroffenId ? ausziehen(s, betroffenId, card.auszieh.anzahl) : 0;
      if (entfernt > 0) {
        const betroffen = s.spieler.find((p) => p.id === betroffenId);
        meldung += `, ${betroffen.name} zieht ${teile(entfernt)} aus`;
      }
    }
  } else if (ergebnis === "joker") {
    s.joker[spielerId] -= 1;
    stats.jokerGenutzt += 1;
    meldung = `${name} nimmt einen Joker`;
  } else if (ergebnis === "strafe") {
    const trinken = session.regeln?.strafeFrei && strafeWahl === "trinken";
    const entfernt = trinken ? 0 : ausziehen(s, spielerId, 1);
    if (entfernt > 0) {
      meldung = `${name} zieht ein Teil aus`;
    } else if (stats) {
      stats.getrunken += 1;
      meldung = `${name} trinkt`;
    }
  } else if (ergebnis === "gelogen") {
    const vorherPunkte = s.punkte[spielerId] ?? 0;
    if (punkteAn && spielerId in s.punkte) s.punkte[spielerId] = Math.max(0, vorherPunkte - 1);
    meldung = s.punkte[spielerId] < vorherPunkte ? `${name} verliert einen Punkt` : `${name} hat gelogen`;
  }

  return { session: s, meldung };
}

/** Manuelle Korrektur (Grenzen 0–10); verändert weder Statistik noch Zug. */
export function adjustClothing(session, spielerId, delta) {
  return {
    ...session,
    spieler: session.spieler.map((p) =>
      p.id === spielerId ? { ...p, kleidung: Math.min(MAX_KLEIDUNG, Math.max(0, p.kleidung + delta)) } : p,
    ),
  };
}
