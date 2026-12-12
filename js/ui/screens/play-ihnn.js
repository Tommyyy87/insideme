import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { createCard, stufeName } from "../components/card.js";
import { createTimer } from "../components/timer.js";
import { createPlayerStrip } from "../components/player-strip.js";
import { adjustClothing } from "../../core/scoring.js";
import { FLIP_VERZOEGERUNG, kleidungVon, markiereAenderungen, renderGoalBar, renderKeineKarten, mitZielMeldung, createWakeLock, sichereSpiel, speicherHinweis } from "../play-common.js";
import { bestaetigeErzaehlung } from "../../games/ich-hab-noch-nie.js";

const ERZAEHL_SEKUNDEN = 30;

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
  let speicherFehler = false;
  const sichern = () => {
    speicherFehler = !sichereSpiel({ game, einstellungen: params.einstellungen }, state);
  };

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

  const wake = createWakeLock();

  function renderTop() {
    top.replaceChildren();
    top.append(button("Stopp", () => stoppen(), "btn stop"));
    const info = el("div", "play-info");
    info.append(el("span", "pill", `Stufe ${state.stufe} · ${stufeName(state.stufe)}`), el("span", "muted", `Aussage ${state.aussagen + (phase === "erzaehl" ? 0 : 1)}`));
    top.append(info);
    const goal = renderGoalBar(state.session);
    if (goal) top.append(goal);
    const warn = speicherHinweis(speicherFehler);
    if (warn) top.append(warn);
  }

  function renderStrip() {
    stripBox.replaceChildren(
      createPlayerStrip(state.session, {
        pop,
        schimmer,
        onKleidung: (id, delta) => {
          const vorher = kleidungVon(state);
          state = { ...state, session: adjustClothing(state.session, id, delta) };
          markiere(vorher);
          sichern();
          renderTop(); // Speicher-Warnung sofort zeigen
          renderStrip();
        },
        zeigePunkte: reg().punkteAn !== false && !state.session.gemeinsam,
      }),
    );
  }

  function markiere(vorher) {
    ({ pop, schimmer } = markiereAenderungen(state.session, vorher));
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
    const sessionVorher = state.session;
    const res = mod.abschliessen(state, { getroffenIds: [...getroffen] }, ctx);
    if (res.state === state) return;
    state = res.state;
    meldung = res.meldung;
    if (state.stufe !== stufeVorher) meldung += ` · Neue Stufe: ${stufeName(state.stufe)}`;
    meldung = mitZielMeldung(meldung, sessionVorher, state.session);
    anzeige = null;
    getroffen = new Set();
    markiere(vorher);
    sichern();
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
        const sessionVorher = state.session;
        state = { ...state, session: bestaetigeErzaehlung(state.session, erzaehlerId) };
        meldung = mitZielMeldung(reg().punkteAn !== false ? `${name} bekommt 2 Punkte fürs Erzählen` : `${name} hat erzählt`, sessionVorher, state.session);
        sichern();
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
    content.append(
      renderKeineKarten({
        stufe: state.stufe,
        stufe4,
        onStufe: (n) => {
          state = mod.setStufe(state, n, { stufe4 });
          meldung = `Stufe gewechselt: ${stufeName(state.stufe)}`;
          sichern();
          ziehen();
        },
        onEnde: () => go("awards", { session: state.session }),
      }),
    );
  }

  function stoppen() {
    go("standings", { game, mod, ctx, state, stufe4, einstellungen: params.einstellungen });
  }

  renderStrip();
  if (state.aktuelleKarte) {
    anzeige = mod.naechsteKarte(state, null, ctx).anzeige;
    phase = "karte";
    renderTop();
    renderKarte(true);
  } else ziehen();
  wake.start();

  return () => {
    stopTimer();
    wake.stop();
  };
});
