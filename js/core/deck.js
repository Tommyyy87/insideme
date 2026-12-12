// Kartenauswahl. Reine Logik, ohne DOM; Zufall kommt als Parameter.
import { eligiblePartners } from "./players.js";

/** Gewicht für Karten mit Ausziehen-Aufgabe; alle anderen Karten wiegen 1. */
export const TEMPO = { gemuetlich: 1, normal: 2.5, schnell: 4 };

export function createDeckState() {
  return { gezogen: [] };
}

/** Ist die Karte für diese Lage spielbar? Gibt { partners } zurück oder null. */
function check(card, { stufe, aktiv, spieler, regeln }) {
  if (card.minSpieler > spieler.length) return null;
  if (card.nurNackt && !(aktiv && aktiv.kleidung === 0)) return null;
  const a = card.auszieh;
  const hatPlatzhalter = (k) => card.text.includes(`{${k}}`);
  if (hatPlatzhalter("name") && !aktiv) return null;
  if (hatPlatzhalter("zufall") && !spieler.some((p) => !aktiv || p.id !== aktiv.id)) return null;
  if (a?.wer === "name" && !(aktiv && aktiv.kleidung >= a.anzahl)) return null;
  const brauchtPartner = card.typ === "partner" || a?.wer === "partner" || hatPlatzhalter("partner");
  if (!brauchtPartner) return { partners: [] };
  if (!aktiv) return null;
  let partners = eligiblePartners(aktiv, spieler, stufe, regeln, { brauchtKleidung: a?.wer === "partner" });
  if (a?.wer === "partner") partners = partners.filter((p) => p.kleidung >= a.anzahl);
  return partners.length ? { partners } : null;
}

function pick(list, rng) {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

/**
 * Zieht eine Karte. Merkt die gezogene Karten-ID in `deckState.gezogen`
 * (mutiert das übergebene deckState). Liefert null, wenn nichts passt.
 * @returns {{card, text: string, partner: object|null, zufall: object|null}|null}
 */
export function drawCard({ karten, art, stufe, aktiv, spieler, regeln, deckState, rng = Math.random }) {
  const ctx = { stufe, aktiv, spieler, regeln };
  const gewicht = TEMPO[regeln?.tempo] ?? TEMPO.normal;
  const passend = karten.filter((k) => (art === undefined || k.art === art) && k.stufe === stufe);

  const kandidaten = (ignoriereGezogen = false) => {
    const gesperrt = ignoriereGezogen ? new Set() : new Set(deckState.gezogen);
    const out = [];
    for (const card of passend) {
      if (gesperrt.has(card.id)) continue;
      const r = check(card, ctx);
      if (r) out.push({ card, partners: r.partners, w: card.auszieh ? gewicht : 1 });
    }
    return out;
  };

  let pool = kandidaten();
  if (pool.length === 0) {
    const ids = new Set(passend.map((k) => k.id));
    if (deckState.gezogen.some((id) => ids.has(id)) && kandidaten(true).length > 0) {
      deckState.gezogen = deckState.gezogen.filter((id) => !ids.has(id));
      pool = kandidaten();
    }
  }
  if (pool.length === 0) return null;

  const total = pool.reduce((s, c) => s + c.w, 0);
  let r = rng() * total;
  let gewaehlt = pool[pool.length - 1];
  for (const c of pool) {
    if ((r -= c.w) < 0) { gewaehlt = c; break; }
  }

  const partner = gewaehlt.partners.length ? pick(gewaehlt.partners, rng) : null;
  const andere = spieler.filter((p) => !aktiv || p.id !== aktiv.id);
  const zufall = andere.length ? pick(andere, rng) : null;
  deckState.gezogen.push(gewaehlt.card.id);
  return {
    card: gewaehlt.card,
    text: fillText(gewaehlt.card.text, { name: aktiv, partner, zufall }),
    partner,
    zufall,
  };
}

const nameOf = (v) => (typeof v === "string" ? v : v?.name ?? null);

/** Ersetzt {name}, {partner}, {zufall}; Werte als Name oder Spielerobjekt. Reiner Ersetzer: drawCard zieht nur Karten, deren Platzhalter alle gefüllt werden können. */
export function fillText(text, { name, partner, zufall }) {
  const vals = { name: nameOf(name), partner: nameOf(partner), zufall: nameOf(zufall) };
  return text.replace(/\{(name|partner|zufall)\}/g, (m, k) => vals[k] ?? m);
}
