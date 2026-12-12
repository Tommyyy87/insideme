// Spiellogik „Wahrheit oder Pflicht“. Reine Logik, ohne DOM; die UI ruft nur diese Funktionen.
// Schnittstelle (für alle Spiele): start / naechsteKarte / abschliessen.
// ctx = { karten, regeln: { stufe, autoSteigen, nurPartnerAbStufe, tempo }, rng }
import { createDeckState, drawCard } from "../core/deck.js";
import { applyResult } from "../core/scoring.js";

const MAX_AUTO_STUFE = 3;
const RUNDEN_PRO_STUFE = 2;
const AKTIONEN = ["erledigt", "joker", "strafe"];

/** @returns {{session, deckState, aktivIndex, aktuelleKarte, stufe, runden}} */
export function start(session, ctx) {
  return {
    session,
    deckState: createDeckState(),
    aktivIndex: 0,
    aktuelleKarte: null,
    stufe: ctx.regeln?.stufe ?? 1,
    runden: 0,
  };
}

function anzeigeVon(k) {
  return {
    titel: k.art === "wahrheit" ? "Wahrheit" : "Pflicht",
    text: k.text,
    timer: k.card.timer ?? null,
    aktionen: k.art === "wahrheit" ? [...AKTIONEN, "gelogen"] : [...AKTIONEN],
    art: k.art,
    bonus: k.zufallBonus,
    stufe: k.card.stufe,
    partnerId: k.partner?.id ?? null,
    auszieh: k.card.auszieh ?? null,
  };
}

function ziehe(state, art, ctx) {
  const deckState = { gezogen: [...state.deckState.gezogen] };
  const aktiv = state.session.spieler[state.aktivIndex];
  const gezogen = drawCard({
    karten: ctx.karten,
    art,
    stufe: state.stufe,
    aktiv,
    spieler: state.session.spieler,
    regeln: ctx.regeln,
    deckState,
    rng: ctx.rng ?? Math.random,
  });
  return { gezogen, deckState };
}

/**
 * Zieht die nächste Karte für die Person am Zug.
 * auswahl: "wahrheit" | "pflicht" | "zufall" (Art per rng, +1 Bonus).
 * Ohne passende Karte: anzeige = null, state unverändert.
 */
export function naechsteKarte(state, auswahl, ctx) {
  if (state.aktuelleKarte) return { state, anzeige: anzeigeVon(state.aktuelleKarte) };
  const rng = ctx.rng ?? Math.random;
  const zufall = auswahl === "zufall";
  const erste = zufall ? (rng() < 0.5 ? "wahrheit" : "pflicht") : auswahl;
  const arten = zufall ? [erste, erste === "wahrheit" ? "pflicht" : "wahrheit"] : [erste];
  for (const art of arten) {
    const { gezogen, deckState } = ziehe(state, art, ctx);
    if (!gezogen) continue;
    const aktuelleKarte = {
      card: gezogen.card,
      text: gezogen.text,
      partner: gezogen.partner,
      zufall: gezogen.zufall,
      art,
      zufallBonus: zufall,
    };
    return { state: { ...state, deckState, aktuelleKarte }, anzeige: anzeigeVon(aktuelleKarte) };
  }
  return { state, anzeige: null };
}

/** Ändert die Stufe (Stufe 4 nur mit { stufe4: true }); ungültige Werte lassen sie unverändert. */
export function setStufe(state, stufe, { stufe4 = false } = {}) {
  const ok = Number.isInteger(stufe) && stufe >= 1 && (stufe <= 3 || (stufe === 4 && stufe4));
  return ok ? { ...state, stufe } : state;
}

/** Mehr als die Hälfte der anderen Spieler stimmt mit Ja → „gelogen“. */
export function mehrheitGelogen(ja, anzahlAndere) {
  return anzahlAndere > 0 && ja > anzahlAndere / 2;
}

/**
 * Schließt die offene Karte ab. aktion: "erledigt" | "joker" | "strafe" | "gelogen"
 * oder { ergebnis, strafeWahl }. „gelogen“ = erledigt mit Abzug von 1 Punkt nach Abstimmung.
 * Ein abgelehnter Joker lässt alles unverändert (Karte bleibt offen).
 */
export function abschliessen(state, aktion, ctx) {
  const k = state.aktuelleKarte;
  if (!k) return { state, meldung: "Keine Karte offen" };
  const { ergebnis, strafeWahl } = typeof aktion === "string" ? { ergebnis: aktion } : aktion;
  const aktiv = state.session.spieler[state.aktivIndex];
  const basis = { spielerId: aktiv.id, partnerId: k.partner?.id ?? null, card: k.card, zufallBonus: k.zufallBonus };

  let res;
  if (ergebnis === "gelogen") {
    const erst = applyResult(state.session, { ...basis, ergebnis: "erledigt" });
    const dann = applyResult(erst.session, { ...basis, ergebnis: "gelogen" });
    res = { session: dann.session, meldung: `${erst.meldung}; ${dann.meldung}` };
  } else {
    res = applyResult(state.session, { ...basis, ergebnis, strafeWahl });
    if (res.session === state.session) return { state, meldung: res.meldung }; // abgelehnt
  }

  const n = state.session.spieler.length;
  const aktivIndex = (state.aktivIndex + 1) % n;
  let { runden, stufe } = state;
  if (aktivIndex === 0) {
    runden += 1;
    if (ctx.regeln?.autoSteigen && runden % RUNDEN_PRO_STUFE === 0 && stufe < MAX_AUTO_STUFE) stufe += 1;
  }
  return {
    state: { ...state, session: res.session, aktivIndex, aktuelleKarte: null, runden, stufe },
    meldung: res.meldung,
  };
}
