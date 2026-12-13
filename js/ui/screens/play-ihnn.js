import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { icon } from "../icons.js";
import { createCard, stufeName } from "../components/card.js";
import { createTimer } from "../components/timer.js";
import { createPlayerStrip, anfangsbuchstabe } from "../components/player-strip.js";
import { adjustClothing } from "../../core/scoring.js";
import { FLIP_VERZOEGERUNG, KEINE_KARTEN, kleidungVon, markiereAenderungen, renderGoalBar, renderKeineKarten, mitZielMeldung, createWakeLock, sichereSpiel, speicherHinweis, kopfzeile, createSheetSlot, oeffneKleidungSheet } from "../play-common.js";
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
  let aufgenommen = false; // offene Karte nach Neuladen: sofort aufgedeckt, ohne Austeilen
  const sichern = () => {
    speicherFehler = !sichereSpiel({ game, einstellungen: params.einstellungen }, state);
  };

  const s = el("section", "play-screen play-ihnn");
  const head = el("header", "play-head");
  const meta = el("div", "play-meta");
  const stripBox = el("div", "play-chips");
  const main = el("div", "play-main");
  const notice = el("p", "play-notice empty", "");
  notice.setAttribute("aria-live", "polite");
  const content = el("div", "play-stage");
  const side = el("div", "play-side");
  const tilesBox = el("div", "ihnn-wrap");
  const footer = el("footer", "footer-bar play-actions");
  main.append(notice, content);
  side.append(tilesBox, footer);
  s.append(head, meta, stripBox, main, side);
  root.append(s);

  const slot = createSheetSlot();
  const reg = () => state.session.regeln;
  const stopTimer = () => {
    timer?.stop();
    timer = null;
    if (flipId !== null) clearTimeout(flipId);
    flipId = null;
  };

  const wake = createWakeLock();

  function renderTop() {
    const erzaehler = phase === "erzaehl" ? state.session.spieler.find((p) => p.id === erzaehlerId) : null;
    head.replaceChildren(
      ...kopfzeile({
        name: erzaehler?.name,
        symbol: "users",
        titel: erzaehler ? `${erzaehler.name} erzählt` : "Ich hab noch nie",
        stufe: state.stufe,
        stufeName: stufeName(state.stufe),
        zaehler: `Aussage ${state.aussagen + (phase === "erzaehl" ? 0 : 1)}`,
        onStopp: () => stoppen(),
      }),
    );
    const goal = renderGoalBar(state.session);
    const warn = speicherHinweis(speicherFehler);
    meta.replaceChildren(...[goal, warn].filter(Boolean));
  }

  function renderStrip() {
    stripBox.replaceChildren(
      createPlayerStrip(state.session, {
        pop,
        schimmer,
        onWahl: (id) => {
          const p = state.session.spieler.find((x) => x.id === id);
          if (p) oeffneKleidungSheet(slot, p, (delta) => aendereKleidung(id, delta));
        },
        zeigePunkte: reg().punkteAn !== false && !state.session.gemeinsam,
      }),
    );
  }

  function aendereKleidung(id, delta) {
    const vorher = kleidungVon(state);
    state = { ...state, session: adjustClothing(state.session, id, delta) };
    markiere(vorher);
    sichern();
    renderTop(); // Speicher-Warnung sofort zeigen
    renderStrip();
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
    slot.close();
    content.replaceChildren();
    tilesBox.replaceChildren();
    footer.replaceChildren();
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
    sichern(); // gezogene Karte sofort sichern: ein Neuladen zieht keine neue Karte
    renderStage();
  }

  function renderKarte() {
    const wiederaufgenommen = aufgenommen;
    aufgenommen = false;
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

    const weiter = button("Weiter", () => weiterGeklickt(), "btn btn--primary play-main-action");
    const kacheln = el("div", `ihnn-tiles${state.session.spieler.length > 4 ? " ihnn-tiles--3" : ""}`);
    for (const p of state.session.spieler) {
      const b = el("button", "btn ihnn-tile");
      b.type = "button";
      const name = el("span", "ihnn-tile__name", p.name);
      const haken = icon("check", { size: 18 });
      haken.classList.add("ihnn-tile__check");
      b.append(haken, name);
      const zeige = () => b.setAttribute("aria-pressed", String(getroffen.has(p.id)));
      b.addEventListener("click", () => {
        if (getroffen.has(p.id)) getroffen.delete(p.id);
        else getroffen.add(p.id);
        zeige();
        weiter.textContent = getroffen.size ? `Weiter (${getroffen.size})` : "Weiter";
      });
      zeige();
      kacheln.append(b);
    }
    tilesBox.append(el("p", "hint ihnn-frage", "Wer hat das schon getan? Namen antippen."), kacheln);
    footer.append(weiter);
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
    const panel = el("div", "glass play-panel erzaehl");
    timer = createTimer(ERZAEHL_SEKUNDEN, { gross: true });
    panel.append(
      el("span", "avatar avatar--xl", anfangsbuchstabe(name)),
      el("h2", "erzaehl-name", name),
      el("p", "erzaehl-text", `${name}, erzähl uns die Geschichte dazu.`),
      timer.el,
    );
    content.append(panel);
    const punkte = reg().punkteAn !== false ? " (+2)" : "";
    const row = el("div", "play-actions__row play-actions__row--ende");
    row.append(
      button("Überspringen", () => naechste(), "btn"),
      button(`Erzählt${punkte}`, () => {
        const sessionVorher = state.session;
        state = { ...state, session: bestaetigeErzaehlung(state.session, erzaehlerId) };
        meldung = mitZielMeldung(reg().punkteAn !== false ? `${name} bekommt 2 Punkte fürs Erzählen` : `${name} hat erzählt`, sessionVorher, state.session);
        sichern();
        renderStrip();
        naechste();
      }, "btn btn--primary play-main-action"),
    );
    footer.append(row);
  }

  function oeffneKeine() {
    slot.open({
      title: "Keine Karten mehr",
      content: renderKeineKarten({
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
    });
  }

  function renderKeine() {
    setNotice("");
    const leer = el("div", "glass play-empty");
    const disc = el("span", "icon-disc icon-disc--quiet icon-disc--lg");
    disc.append(icon("cards", { size: 26 }));
    leer.append(disc, el("p", "play-empty__text", KEINE_KARTEN));
    content.append(leer);
    footer.append(button("Stufe ändern", oeffneKeine, "btn btn--primary play-main-action"));
    oeffneKeine();
  }

  function stoppen() {
    go("standings", { game, mod, ctx, state, stufe4, einstellungen: params.einstellungen });
  }

  renderStrip();
  if (state.aktuelleKarte) {
    anzeige = mod.naechsteKarte(state, null, ctx).anzeige;
    phase = "karte";
    aufgenommen = true;
    renderStage();
  } else ziehen();
  wake.start();

  return () => {
    stopTimer();
    slot.close();
    wake.stop();
  };
});
