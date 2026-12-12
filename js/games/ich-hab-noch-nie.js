// Spiellogik „Ich hab noch nie“. Reine Logik, ohne DOM; die UI ruft nur diese Funktionen.
// Schnittstelle (wie alle Spiele): start / naechsteKarte / abschliessen.
// ctx = { karten, regeln: { stufe, autoSteigen, ihnnFolge, erzaehlAn, … }, rng }
import { createDeckState, drawCard } from "../core/deck.js";
import { ausziehen, kopie } from "../core/scoring.js";
export { setStufe } from "./wahrheit-oder-pflicht.js";

const MAX_AUTO_STUFE = 3;
const RUNDEN_PRO_STUFE = 2;
const ERZAEHL_CHANCE = 0.2;
const FOLGEN = ["trinken", "ausziehen", "abwechselnd"];

/**
 * Wertet eine Aussage aus. Rein: liefert eine neue Session.
 * folge: "trinken" | "ausziehen" | "abwechselnd" (gerade runde ausziehen, ungerade trinken).
 * Entscheidung: `runde` ist bei „abwechselnd“ die laufende Aussage-Nummer (1, 2, 3 …), nicht die volle Runde.
 * Ausziehen bei 0 Kleidung wird zu Trinken. erzaehler: ID einer zufälligen getroffenen Person
 * (nur mit erzaehlAn, Chance 20 %) oder null.
 * @returns {{session: object, erzaehler: string|null, ausgezogen: string[], getrunken: string[]}}
 */
export function resolveRound(session, getroffenIds, { folge = "trinken", erzaehlAn = false, runde = 1 } = {}, rng = Math.random) {
  const s = kopie(session);
  s.zug += 1;
  const getroffen = s.spieler.filter((p) => getroffenIds.includes(p.id)).map((p) => p.id); // Reihenfolge der Spieler, ohne Doppelte
  const wirklich = folge === "abwechselnd" ? (runde % 2 === 0 ? "ausziehen" : "trinken") : folge;
  const ausgezogen = [];
  const getrunken = [];

  for (const p of s.spieler) s.stats[p.id].ihnnRunden += 1;
  for (const id of getroffen) {
    s.stats[id].ihnnGetroffen += 1;
    if (wirklich === "ausziehen" && ausziehen(s, id, 1) > 0) ausgezogen.push(id);
    else {
      s.stats[id].getrunken += 1;
      getrunken.push(id);
    }
  }

  let erzaehler = null;
  if (erzaehlAn && getroffen.length > 0 && rng() < ERZAEHL_CHANCE) {
    erzaehler = getroffen[Math.min(getroffen.length - 1, Math.floor(rng() * getroffen.length))];
  }
  return { session: s, erzaehler, ausgezogen, getrunken };
}

/** Erzählung bestätigt: +2 Punkte (nur bei eingeschalteten Punkten). Rein. */
export function bestaetigeErzaehlung(session, id) {
  if (!(id in session.punkte)) return session;
  if (session.regeln?.punkteAn === false) return session;
  return { ...session, punkte: { ...session.punkte, [id]: session.punkte[id] + 2 } };
}

/** @returns {{session, deckState, aktuelleKarte, stufe, runden, aussagen}} */
export function start(session, ctx) {
  return {
    session,
    deckState: createDeckState(),
    aktuelleKarte: null,
    stufe: ctx.regeln?.stufe ?? 1,
    runden: 0, // volle Runden (je Spieleranzahl Aussagen)
    aussagen: 0,
  };
}

function anzeigeVon(k) {
  return { titel: "Ich hab noch nie", text: k.text, timer: null, art: "aussage", stufe: k.card.stufe, aktionen: [] };
}

/** Zieht die nächste Aussage. Ohne passende Karte: anzeige = null, state unverändert. */
export function naechsteKarte(state, _auswahl, ctx) {
  if (state.aktuelleKarte) return { state, anzeige: anzeigeVon(state.aktuelleKarte) };
  const deckState = { gezogen: [...state.deckState.gezogen] };
  const gezogen = drawCard({
    karten: ctx.karten,
    art: "aussage",
    stufe: state.stufe,
    aktiv: null,
    spieler: state.session.spieler,
    regeln: ctx.regeln,
    deckState,
    rng: ctx.rng ?? Math.random,
  });
  if (!gezogen) return { state, anzeige: null };
  const aktuelleKarte = { card: gezogen.card, text: gezogen.text };
  return { state: { ...state, deckState, aktuelleKarte }, anzeige: anzeigeVon(aktuelleKarte) };
}

const namen = (session, ids) => ids.map((id) => session.spieler.find((p) => p.id === id)?.name ?? id);
const aufzaehlung = (liste) => (liste.length <= 1 ? liste.join("") : `${liste.slice(0, -1).join(", ")} und ${liste.at(-1)}`);

/**
 * Schließt die offene Aussage ab. aktion: { getroffenIds }.
 * @returns {{state, meldung: string, erzaehler: string|null}}
 */
export function abschliessen(state, aktion, ctx) {
  if (!state.aktuelleKarte) return { state, meldung: "Keine Karte offen", erzaehler: null };
  const regeln = ctx.regeln ?? {};
  const folge = FOLGEN.includes(regeln.ihnnFolge) ? regeln.ihnnFolge : "trinken";
  const getroffenIds = Array.isArray(aktion?.getroffenIds) ? aktion.getroffenIds : [];
  const aussagen = state.aussagen + 1;
  const res = resolveRound(state.session, getroffenIds, { folge, erzaehlAn: regeln.erzaehlAn === true, runde: aussagen }, ctx.rng ?? Math.random);

  let { runden, stufe } = state;
  if (aussagen % state.session.spieler.length === 0) {
    runden += 1;
    if (regeln.autoSteigen && runden % RUNDEN_PRO_STUFE === 0 && stufe < MAX_AUTO_STUFE) stufe += 1;
  }

  const teile = [];
  if (res.ausgezogen.length) teile.push(`${aufzaehlung(namen(res.session, res.ausgezogen))} ${res.ausgezogen.length === 1 ? "zieht" : "ziehen"} ein Teil aus`);
  if (res.getrunken.length) teile.push(`${aufzaehlung(namen(res.session, res.getrunken))} ${res.getrunken.length === 1 ? "trinkt" : "trinken"}`);
  const meldung = teile.length ? teile.join("; ") : "Niemand getroffen";

  return {
    state: { ...state, session: res.session, aktuelleKarte: null, aussagen, runden, stufe },
    meldung,
    erzaehler: res.erzaehler,
  };
}
