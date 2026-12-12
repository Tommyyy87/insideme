// Gemeinsamer Spielstart für „Runde einrichten“ und „Fortsetzen“: Spielmodul und Karten laden,
// Kartenpool und Regeln aufbauen. Es gibt genau eine Stelle, die `mod` und `ctx` erzeugt.
import { mergeCardPool, ladeEigene, artenFuerSpiel } from "../core/customcards.js";

export const DEFAULT_EINSTELLUNGEN = {
  stufe: 1,
  autoSteigen: false,
  punkteAn: true,
  jokerProPerson: 3,
  nurPartnerAbStufe: null,
  tempo: "normal",
  strafeFrei: false,
  kartenModus: "gemischt",
  ihnnFolge: "trinken",
  erzaehlAn: true,
  gemeinsamesKonto: false,
  ziel: 100,
  belohnung: "",
};

/** Fügt gespeicherte Werte mit Standardwerten zusammen; ungültiges fällt auf den Standard zurück. */
export function mergeEinstellungen(gespeichert, stufe4Frei) {
  const g = gespeichert && typeof gespeichert === "object" && !Array.isArray(gespeichert) ? gespeichert : {};
  const d = DEFAULT_EINSTELLUNGEN;
  const maxStufe = stufe4Frei ? 4 : 3;
  const int = (v, lo, hi, fb) => (Number.isInteger(v) && v >= lo && v <= hi ? v : fb);
  const bool = (v, fb) => (typeof v === "boolean" ? v : fb);
  const aus = (v, liste, fb) => (liste.includes(v) ? v : fb);
  return {
    stufe: int(Math.min(g.stufe, maxStufe), 1, maxStufe, d.stufe), // Stufe 4 ohne Freischaltung -> 3
    autoSteigen: bool(g.autoSteigen, d.autoSteigen),
    punkteAn: bool(g.punkteAn, d.punkteAn),
    jokerProPerson: int(g.jokerProPerson, 0, 10, d.jokerProPerson),
    nurPartnerAbStufe: g.nurPartnerAbStufe === null ? null : int(g.nurPartnerAbStufe, 1, maxStufe, null),
    tempo: aus(g.tempo, ["gemuetlich", "normal", "schnell"], d.tempo),
    strafeFrei: bool(g.strafeFrei, d.strafeFrei),
    kartenModus: aus(g.kartenModus, ["gemischt", "eigene", "mitgeliefert"], d.kartenModus),
    ihnnFolge: aus(g.ihnnFolge, ["trinken", "ausziehen", "abwechselnd"], d.ihnnFolge),
    erzaehlAn: bool(g.erzaehlAn, d.erzaehlAn),
    gemeinsamesKonto: bool(g.gemeinsamesKonto, d.gemeinsamesKonto),
    ziel: int(g.ziel, 10, 1000, d.ziel),
    belohnung: typeof g.belohnung === "string" ? g.belohnung.slice(0, 200) : d.belohnung,
  };
}

const browserFetchJson = async (pfad) => {
  const res = await fetch(pfad);
  if (!res.ok) throw new Error(`${pfad} nicht ladbar`);
  return res.json();
};
const browserImport = (pfad) => import(new URL(pfad, document.baseURI).href);

/**
 * Lädt Spielbeschreibung, Spielmodul und mitgelieferte Karten.
 * `fetchJson` und `importModul` sind austauschbar (Tests).
 * @returns {Promise<{game: object, mod: object, karten: object[]}>}
 */
export async function ladeSpielDaten(spielId, { fetchJson = browserFetchJson, importModul = browserImport } = {}) {
  const spiele = await fetchJson("./data/games.json").catch(() => {
    throw new Error("Spieleliste nicht ladbar");
  });
  const game = (Array.isArray(spiele) ? spiele : []).find((g) => g.id === spielId);
  if (!game) throw new Error("Unbekanntes Spiel");
  const [mod, karten] = await Promise.all([
    importModul(game.modul),
    fetchJson(game.karten).catch(() => {
      throw new Error("Karten nicht ladbar");
    }),
  ]);
  return { game, mod, karten };
}

/** Kartenpool für Spiel und Kartenmodus; eigene Karten nur der passenden Arten und nur gültige, aktive. */
export function baueKartenPool(karten, spielId, kartenModus, store) {
  const arten = artenFuerSpiel(spielId);
  const eigene = ladeEigene(store.get("eigeneKarten", [])).filter((k) => arten.includes(k.art));
  return mergeCardPool(karten, eigene, kartenModus);
}

/**
 * Baut Spielkontext aus geladenen Daten und den (zusammengeführten) Rundeneinstellungen `e`.
 * ctx ist nie Teil eines Spielstands; er wird beim Fortsetzen genauso neu aufgebaut wie beim Start.
 */
export function baueKontext({ game, mod, karten }, e, { store, rng = Math.random }) {
  const ctx = {
    karten: baueKartenPool(karten, game.id, e.kartenModus, store),
    regeln: { stufe: e.stufe, autoSteigen: e.autoSteigen, nurPartnerAbStufe: e.nurPartnerAbStufe, tempo: e.tempo, ihnnFolge: e.ihnnFolge, erzaehlAn: e.erzaehlAn },
    rng,
  };
  return { game, mod, ctx };
}

/**
 * Lädt und baut alles für ein Spiel. `rundenEinstellungen` darf roh sein (z. B. aus einem Spielstand);
 * Stufe 4 bleibt dabei erlaubt, damit gespeicherte Regeln nicht still verändert werden.
 * @returns {Promise<{game, mod, ctx}>}
 */
export async function ladeSpielKontext(spielId, rundenEinstellungen, { store, rng, ...lader } = {}) {
  const daten = await ladeSpielDaten(spielId, lader);
  return baueKontext(daten, mergeEinstellungen(rundenEinstellungen, true), { store, rng });
}
