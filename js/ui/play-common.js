// Gemeinsame Bausteine der Spielbildschirme (play.js, play-ihnn.js).
import { el, button } from "./dom.js";
import { icon } from "./icons.js";
import { sheet, stepper } from "./layout.js";
import { anfangsbuchstabe } from "./components/player-strip.js";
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

/** Rundenzähler mit Kurzform („R. 3“ / „A. 3“) für Handys unter 400 px (CSS blendet eine der beiden Formen aus). */
function zaehlerSpan(zaehler) {
  const kurz = zaehler.replace(/^Runde /, "R. ").replace(/^Aussage /, "A. ");
  const box = el("span", "play-head__count");
  box.setAttribute("aria-label", zaehler);
  const lang = el("span", "play-head__count-lang", zaehler);
  const k = el("span", "play-head__count-kurz", kurz);
  k.setAttribute("aria-hidden", "true");
  box.append(lang, k);
  return box;
}

/**
 * Kopfzeile des Spielbildschirms: Avatar (oder Symbol), Titel, Untertitel, Pause-Knopf (Zwischenstand) oben rechts.
 * @param {{name?:string, symbol?:string, titel:string, stufe:number, stufeName:string, zaehler:string, onStopp:()=>void}} opt
 */
export function kopfzeile({ name, symbol = "cards", titel, stufe, stufeName, zaehler, onStopp }) {
  const lead = name !== undefined ? el("span", "avatar play-head__avatar", anfangsbuchstabe(name)) : el("span", "icon-disc icon-disc--quiet play-head__avatar");
  if (name === undefined) lead.append(icon(symbol, { size: 22 }));
  const text = el("div", "play-head__text");
  const sub = el("p", "play-head__sub");
  sub.append(el("span", "", `Stufe ${stufe} · ${stufeName}`), zaehlerSpan(zaehler));
  text.append(el("h1", "play-head__name", titel), sub);
  const stopp = el("button", "btn play-head__stop");
  stopp.type = "button";
  stopp.setAttribute("aria-label", "Pause – Zwischenstand");
  stopp.append(icon("pause", { size: 20 }), el("span", "play-head__stop-label", "Pause"));
  stopp.addEventListener("click", onStopp);
  return [lead, text, stopp];
}

/**
 * Ein offenes Sheet pro Bildschirm. open() ersetzt ein offenes; close() schließt ohne onDismiss;
 * onDismiss läuft nur, wenn die Person es selbst schließt (X, Escape, Hintergrund).
 */
export function createSheetSlot() {
  let aktuell = null;
  let inhalt = null;
  return {
    /** Meldung (z. B. „Keine Joker mehr“) im offenen Sheet zeigen, weil die Hinweiszeile dahinter verdeckt ist. */
    meldung(text) {
      if (!aktuell || !inhalt) return;
      let n = inhalt.querySelector(".sheet-note");
      if (!n) {
        n = el("p", "hint hint--box sheet-note");
        n.setAttribute("role", "status");
        inhalt.prepend(n);
      }
      n.textContent = text;
    },
    open({ title, content, onDismiss, autofocus = true }) {
      this.close();
      const marke = {};
      aktuell = marke;
      inhalt = content;
      marke.h = sheet({
        title,
        content,
        autofocus,
        onClose: () => {
          if (aktuell !== marke) return;
          aktuell = null;
          onDismiss?.();
        },
      });
    },
    close() {
      const m = aktuell;
      aktuell = null;
      m?.h.close();
    },
    get offen() {
      return aktuell !== null;
    },
  };
}

/** Kleidungs-Sheet für eine Person: Stepper 0–10. onAendern(delta) wird je Schritt aufgerufen. */
export function oeffneKleidungSheet(slot, spieler, onAendern) {
  const body = el("div", "kleidung-sheet");
  const wer = el("div", "kleidung-sheet__who");
  const info = el("p", "hint kleidung-sheet__info");
  const zeigeInfo = (n) => { info.textContent = n === 0 ? "Nackt – nichts mehr zum Ausziehen" : n === 1 ? "Ein Kleidungsstück am Körper" : `${n} Kleidungsstücke am Körper`; };
  wer.append(el("span", "avatar", anfangsbuchstabe(spieler.name)), el("span", "kleidung-sheet__name", spieler.name));
  let letzter = spieler.kleidung;
  const st = stepper({
    value: spieler.kleidung,
    min: 0,
    max: 10,
    onChange: (v) => {
      const d = v - letzter;
      letzter = v;
      zeigeInfo(v);
      onAendern(d);
    },
  });
  st.classList.add("kleidung-sheet__stepper");
  zeigeInfo(spieler.kleidung);
  body.append(wer, st, info, button("Fertig", () => slot.close(), "btn btn--primary"));
  slot.open({ title: "Kleidung ändern", content: body });
}

/** „Keine passenden Karten“-Inhalt mit Stufenwahl (für ein Sheet). onStufe(n), onEnde() */
export function renderKeineKarten({ stufe, stufe4 = false, onStufe, onEnde }) {
  const panel = el("div", "keine-sheet");
  panel.append(el("p", "keine-sheet__text", KEINE_KARTEN));
  const chips = el("div", "keine-sheet__stufen");
  for (const n of [1, 2, 3, ...(stufe4 ? [4] : [])]) {
    const b = el("button", "btn chip keine-sheet__stufe");
    b.type = "button";
    b.append(el("span", "", `Stufe ${n}`));
    b.addEventListener("click", () => onStufe(n));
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
