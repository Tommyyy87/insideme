import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { createCard, stufeName } from "../components/card.js";
import { createTimer } from "../components/timer.js";
import { createPlayerStrip } from "../components/player-strip.js";
import { adjustClothing, totalPoints } from "../../core/scoring.js";
import { bestaetigeErzaehlung } from "../../games/ich-hab-noch-nie.js";

const KEINE_KARTEN = "Keine passenden Karten – Stufe oder Einstellungen ändern";
const FLIP_VERZOEGERUNG = 650;
const ERZAEHL_SEKUNDEN = 30;

const kleidungVon = (state) => Object.fromEntries(state.session.spieler.map((p) => [p.id, p.kleidung]));

registerScreen("play-ihnn", (root, params) => {
  const { mod, ctx, game } = params;
  let state = params.state;
  const stufe4 = params.stufe4 === true;
  let phase = "start"; // start | karte | erzaehl | keine
  let anzeige = null;
  let meldung = "";
  let erzaehlerId = null;
  let getroffen = new Set();
  let pop = new Set();
  let schimmer = new Set();
  let timer = null;
  let flipId = null;
  let wakeLock = null;
  let disposed = false;

  const s = el("section", "screen play-screen play-ihnn");
  const top = el("div", "play-top");
  const stripBox = el("div", "strip-box");
  const stage = el("div", "stage");
  const notice = el("p", "notice", "");
  notice.setAttribute("aria-live", "polite");
  const content = el("div", "stage-content");
  stage.append(notice, content);
  s.append(top, stripBox, stage);
  root.append(s);

  const reg = () => state.session.regeln;
  const stopTimer = () => {
    timer?.stop();
    timer = null;
    if (flipId !== null) clearTimeout(flipId);
    flipId = null;
  };

  async function sperre() {
    try {
      if (disposed || !navigator.wakeLock || document.visibilityState !== "visible") return;
      if (wakeLock) return;
      const l = await navigator.wakeLock.request("screen");
      if (disposed || wakeLock) l.release().catch(() => {});
      else {
        wakeLock = l;
        l.addEventListener?.("release", () => { if (wakeLock === l) wakeLock = null; });
      }
    } catch {
      /* nicht unterstützt oder abgelehnt: ignorieren */
    }
  }
  const sichtbar = () => {
    if (document.visibilityState === "visible") sperre();
  };

  function renderTop() {
    top.replaceChildren();
    top.append(button("Stopp", () => stoppen(), "btn stop"));
    const info = el("div", "play-info");
    info.append(el("span", "pill", `Stufe ${state.stufe} · ${stufeName(state.stufe)}`), el("span", "muted", `Aussage ${state.aussagen + (phase === "erzaehl" ? 0 : 1)}`));
    top.append(info);
    const g = state.session.gemeinsam;
    if (g) {
      const gesamt = totalPoints(state.session);
      const box = el("div", "goal");
      const bar = el("div", "bar");
      const fill = el("div", "bar-fill");
      fill.style.width = `${Math.min(100, Math.round((gesamt / g.ziel) * 100))}%`;
      bar.append(fill);
      bar.setAttribute("role", "progressbar");
      bar.setAttribute("aria-valuenow", String(gesamt));
      bar.setAttribute("aria-valuemax", String(g.ziel));
      box.append(el("span", "goal-label", `${gesamt} / ${g.ziel}`), bar);
      top.append(box);
    }
  }

  function renderStrip() {
    stripBox.replaceChildren(
      createPlayerStrip(state.session, {
        pop,
        schimmer,
        onKleidung: (id, delta) => {
          const vorher = kleidungVon(state);
          state = { ...state, session: adjustClothing(state.session, id, delta) };
          markiereAenderungen(vorher);
          renderStrip();
        },
        zeigePunkte: reg().punkteAn !== false && !state.session.gemeinsam,
      }),
    );
  }

  function markiereAenderungen(vorher) {
    pop = new Set();
    schimmer = new Set();
    for (const p of state.session.spieler) {
      if (vorher[p.id] !== p.kleidung) pop.add(p.id);
      if (vorher[p.id] > 0 && p.kleidung === 0) schimmer.add(p.id);
    }
  }

  function setNotice(text) {
    notice.textContent = text;
    notice.classList.toggle("empty", !text);
  }

  function renderStage() {
    stopTimer();
    content.replaceChildren();
    renderTop();
    if (phase === "keine") renderKeine();
    else if (phase === "erzaehl") renderErzaehl();
    else renderKarte();
  }

  function ziehen() {
    const res = mod.naechsteKarte(state, null, ctx);
    if (!res.anzeige) {
      phase = "keine";
      return renderStage();
    }
    state = res.state;
    anzeige = res.anzeige;
    getroffen = new Set();
    phase = "karte";
    renderStage();
  }

  function renderKarte(wiederaufgenommen = false) {
    setNotice(meldung);
    const karte = createCard({
      titel: anzeige.titel,
      text: state.aktuelleKarte.text,
      stufe: anzeige.stufe,
      aufgedeckt: wiederaufgenommen,
      animiert: !wiederaufgenommen,
    });
    if (!wiederaufgenommen) flipId = setTimeout(karte.flip, FLIP_VERZOEGERUNG);
    content.append(karte.el);

    content.append(el("p", "muted small ihnn-frage", "Wer hat das schon getan? Namen antippen."));
    const kacheln = el("div", "ihnn-tiles");
    const weiter = button("Weiter", () => weiterGeklickt(), "btn primary big");
    for (const p of state.session.spieler) {
      const b = button(p.name, () => {
        if (getroffen.has(p.id)) getroffen.delete(p.id);
        else getroffen.add(p.id);
        b.setAttribute("aria-pressed", String(getroffen.has(p.id)));
        weiter.textContent = getroffen.size ? `Weiter (${getroffen.size})` : "Weiter";
      }, "btn chip ihnn-tile");
      b.setAttribute("aria-pressed", String(getroffen.has(p.id)));
      kacheln.append(b);
    }
    content.append(kacheln, weiter);
  }

  function weiterGeklickt() {
    const vorher = kleidungVon(state);
    const stufeVorher = state.stufe;
    const res = mod.abschliessen(state, { getroffenIds: [...getroffen] }, ctx);
    if (res.state === state) return;
    state = res.state;
    meldung = res.meldung;
    if (state.stufe !== stufeVorher) meldung += ` · Neue Stufe: ${stufeName(state.stufe)}`;
    anzeige = null;
    getroffen = new Set();
    markiereAenderungen(vorher);
    renderStrip();
    if (res.erzaehler) {
      erzaehlerId = res.erzaehler;
      phase = "erzaehl";
      renderStage();
    } else naechste();
  }

  function naechste() {
    erzaehlerId = null;
    ziehen();
  }

  function renderErzaehl() {
    setNotice(meldung);
    const name = state.session.spieler.find((p) => p.id === erzaehlerId)?.name ?? "?";
    const panel = el("div", "panel panel--form erzaehl");
    panel.append(
      el("p", "muted small", "Erzähl!"),
      el("h2", "erzaehl-name", name),
      el("p", "erzaehl-text", `${name}, erzähl uns die Geschichte dazu.`),
    );
    timer = createTimer(ERZAEHL_SEKUNDEN);
    const actions = el("div", "actions");
    const punkte = reg().punkteAn !== false ? " (+2)" : "";
    actions.append(
      button(`Erzählt${punkte}`, () => {
        state = { ...state, session: bestaetigeErzaehlung(state.session, erzaehlerId) };
        meldung = reg().punkteAn !== false ? `${name} bekommt 2 Punkte fürs Erzählen` : `${name} hat erzählt`;
        renderStrip();
        naechste();
      }, "btn primary big"),
      button("Überspringen", () => naechste(), "btn big"),
    );
    panel.append(timer.el, actions);
    content.append(panel);
  }

  function renderKeine() {
    setNotice("");
    const panel = el("div", "panel panel--form narrow");
    panel.append(el("p", "", KEINE_KARTEN));
    const chips = el("div", "chips");
    for (const n of [1, 2, 3, ...(stufe4 ? [4] : [])]) {
      const b = button(`Stufe ${n}`, () => {
        state = mod.setStufe(state, n, { stufe4 });
        meldung = `Stufe gewechselt: ${stufeName(state.stufe)}`;
        ziehen();
      }, "btn chip");
      b.setAttribute("aria-pressed", String(n === state.stufe));
      chips.append(b);
    }
    panel.append(chips, button("Runde beenden", () => go("awards", { session: state.session }), "btn"));
    content.append(panel);
  }

  function stoppen() {
    go("standings", { game, mod, ctx, state, stufe4 });
  }

  renderStrip();
  if (state.aktuelleKarte) {
    anzeige = mod.naechsteKarte(state, null, ctx).anzeige;
    phase = "karte";
    renderTop();
    renderKarte(true);
  } else ziehen();
  document.addEventListener("visibilitychange", sichtbar);
  sperre();

  return () => {
    disposed = true;
    stopTimer();
    document.removeEventListener("visibilitychange", sichtbar);
    wakeLock?.release().catch(() => {});
    wakeLock = null;
  };
});
