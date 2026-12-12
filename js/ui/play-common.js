// Gemeinsame Bausteine der Spielbildschirme (play.js, play-ihnn.js).
import { el, button } from "./dom.js";
import { totalPoints, zielNeuErreicht, zielMeldung } from "../core/scoring.js";
import { store, persistent } from "./store.js";
import { autosave } from "../core/saves.js";

export const KEINE_KARTEN = "Keine passenden Karten – Stufe oder Einstellungen ändern";
export const FLIP_VERZOEGERUNG = 650;

export const kleidungVon = (state) => Object.fromEntries(state.session.spieler.map((p) => [p.id, p.kleidung]));

/** Vergleicht Kleidung vorher/nachher: { pop: geänderte IDs, schimmer: IDs, die auf 0 gefallen sind }. */
export function markiereAenderungen(session, vorher) {
  const pop = new Set();
  const schimmer = new Set();
  for (const p of session.spieler) {
    if (vorher[p.id] !== p.kleidung) pop.add(p.id);
    if (vorher[p.id] > 0 && p.kleidung === 0) schimmer.add(p.id);
  }
  return { pop, schimmer };
}

/** Hängt „Geschafft! Belohnung: …“ an die Meldung, wenn dieser Zug das gemeinsame Ziel erstmals erreicht hat. */
export function mitZielMeldung(meldung, vorherSession, nachherSession) {
  return zielNeuErreicht(vorherSession, nachherSession) ? [meldung, zielMeldung(nachherSession)].filter(Boolean).join(" · ") : meldung;
}

/** Zielbalken für das gemeinsame Punktekonto; null ohne gemeinsames Konto. */
export function renderGoalBar(session) {
  const g = session.gemeinsam;
  if (!g) return null;
  const gesamt = totalPoints(session);
  const box = el("div", "goal");
  const bar = el("div", "bar");
  const fill = el("div", "bar-fill");
  fill.style.width = `${Math.min(100, Math.round((gesamt / g.ziel) * 100))}%`;
  bar.append(fill);
  bar.setAttribute("role", "progressbar");
  bar.setAttribute("aria-valuenow", String(gesamt));
  bar.setAttribute("aria-valuemax", String(g.ziel));
  box.append(el("span", "goal-label", `${gesamt} / ${g.ziel}`), bar);
  return box;
}

/** „Keine passenden Karten“-Panel mit Stufenwahl. onStufe(n), onEnde() */
export function renderKeineKarten({ stufe, stufe4 = false, onStufe, onEnde }) {
  const panel = el("div", "panel panel--form narrow");
  panel.append(el("p", "", KEINE_KARTEN));
  const chips = el("div", "chips");
  for (const n of [1, 2, 3, ...(stufe4 ? [4] : [])]) {
    const b = button(`Stufe ${n}`, () => onStufe(n), "btn chip");
    b.setAttribute("aria-pressed", String(n === stufe));
    chips.append(b);
  }
  panel.append(chips, button("Runde beenden", onEnde, "btn"));
  return panel;
}

/** Wake Lock: start() beim Öffnen, stop() beim Verlassen; holt die Sperre bei Rückkehr in den Tab neu. */
export function createWakeLock() {
  let lock = null;
  let disposed = false;
  async function sperre() {
    try {
      if (disposed || !navigator.wakeLock || document.visibilityState !== "visible") return;
      if (lock) return; // schon gehalten
      const l = await navigator.wakeLock.request("screen");
      if (disposed || lock) l.release().catch(() => {});
      else {
        lock = l;
        l.addEventListener?.("release", () => { if (lock === l) lock = null; }); // z. B. Tab im Hintergrund
      }
    } catch {
      /* nicht unterstützt oder abgelehnt: ignorieren */
    }
  }
  const sichtbar = () => {
    if (document.visibilityState === "visible") sperre();
  };
  return {
    start() {
      document.addEventListener("visibilitychange", sichtbar);
      sperre();
    },
    stop() {
      disposed = true;
      document.removeEventListener("visibilitychange", sichtbar);
      lock?.release().catch(() => {});
      lock = null;
    },
  };
}

export const SPEICHER_HINWEIS = "Speichern nicht möglich – Backup erstellen";

/**
 * Sichert den laufenden Stand (siehe core/saves.js). Gibt false zurück, wenn Speichern nicht möglich war;
 * das Spiel läuft dann weiter und der Bildschirm zeigt SPEICHER_HINWEIS.
 */
export function sichereSpiel({ game, einstellungen }, state) {
  return autosave(store, { spielId: game.id, gameState: state, rundenEinstellungen: einstellungen ?? {} });
}

/** Hinweis „Speichern nicht möglich“ oder null. `fehler`: letzter Autosave fehlgeschlagen. */
export function speicherHinweis(fehler) {
  if (!fehler && persistent) return null;
  const p = el("span", "pill warn", SPEICHER_HINWEIS);
  p.setAttribute("role", "status");
  return p;
}
