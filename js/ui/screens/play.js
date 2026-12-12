import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { createCard, stufeName } from "../components/card.js";
import { createTimer } from "../components/timer.js";
import { createPlayerStrip } from "../components/player-strip.js";
import { adjustClothing } from "../../core/scoring.js";
import { KEINE_KARTEN, FLIP_VERZOEGERUNG, kleidungVon, markiereAenderungen, renderGoalBar, renderKeineKarten, mitZielMeldung, createWakeLock, sichereSpiel, speicherHinweis } from "../play-common.js";
import { mehrheitGelogen } from "../../games/wahrheit-oder-pflicht.js";

export { KEINE_KARTEN };

registerScreen("play", (root, params) => {
  const { mod, ctx, game } = params;
  let state = params.state;
  const stufe4 = params.stufe4 === true;
  let phase = "idle"; // idle | karte | strafe | abstimmung | keine
  let anzeige = null;
  let meldung = params.meldung ?? "";
  let vote = null;
  let pop = new Set();
  let schimmer = new Set();
  let timer = null;
  let flipId = null;
  let speicherFehler = false;
  const sichern = () => {
    speicherFehler = !sichereSpiel({ game, einstellungen: params.einstellungen }, state);
  };

  if (state.aktuelleKarte) {
    anzeige = mod.naechsteKarte(state, null, ctx).anzeige;
    phase = "karte";
  }
  let wiederaufgenommen = phase === "karte";

  const s = el("section", "screen play-screen");
  const top = el("div", "play-top");
  const stripBox = el("div", "strip-box");
  const stage = el("div", "stage");
  const notice = el("p", "notice", "");
  notice.setAttribute("aria-live", "polite");
  const content = el("div", "stage-content");
  stage.append(notice, content);
  s.append(top, stripBox, stage);
  root.append(s);

  const aktiv = () => state.session.spieler[state.aktivIndex];
  const reg = () => state.session.regeln;
  const stopTimer = () => {
    timer?.stop();
    timer = null;
    if (flipId !== null) clearTimeout(flipId);
    flipId = null;
  };

  const wake = createWakeLock();
  // ---- Kopfleiste ----
  function renderTop() {
    top.replaceChildren();
    top.append(button("Stopp", () => stoppen(), "btn stop"));
    const info = el("div", "play-info");
    info.append(el("span", "pill", `Stufe ${state.stufe} · ${stufeName(state.stufe)}`), el("span", "muted", `Runde ${state.runden + 1}`));
    top.append(info);
    const goal = renderGoalBar(state.session);
    if (goal) top.append(goal);
    const warn = speicherHinweis(speicherFehler);
    if (warn) top.append(warn);
  }

  function renderStrip() {
    stripBox.replaceChildren(
      createPlayerStrip(state.session, {
        aktivId: aktiv().id,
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

  function hinweise() {
    const a = anzeige.auszieh;
    if (!a) return [];
    const wer = a.wer === "partner" ? state.session.spieler.find((p) => p.id === anzeige.partnerId) : aktiv();
    return [`Ausziehen: ${wer?.name ?? "?"}, ${a.anzahl === 1 ? "ein Teil" : `${a.anzahl} Teile`}`];
  }

  // ---- Bühne ----
  function setNotice(text) {
    notice.textContent = text;
    notice.classList.toggle("empty", !text);
  }

  function renderStage() {
    stopTimer();
    content.replaceChildren();
    if (phase === "idle") renderIdle();
    else if (phase === "keine") renderKeine();
    else if (phase === "abstimmung") renderAbstimmung();
    else renderKarte();
  }

  function renderIdle() {
    setNotice(meldung);
    const turn = el("div", "turn deal-in");
    turn.append(el("span", "muted small", "Am Zug"), el("h2", "turn-name", aktiv().name));
    const choices = el("div", "choices");
    choices.append(
      button("Wahrheit", () => ziehen("wahrheit"), "btn primary big"),
      button("Pflicht", () => ziehen("pflicht"), "btn primary big"),
      button(reg().punkteAn !== false ? "Zufall (+1 Punkt)" : "Zufall", () => ziehen("zufall"), "btn primary big"),
    );
    content.append(turn, choices);
  }

  function ziehen(auswahl) {
    const res = mod.naechsteKarte(state, auswahl, ctx);
    if (!res.anzeige) {
      phase = "keine";
      renderStage();
      return;
    }
    state = res.state;
    anzeige = res.anzeige;
    phase = "karte";
    meldung = "";
    wiederaufgenommen = false;
    sichern(); // gezogene Karte sofort sichern: ein Neuladen zieht keine neue Karte
    renderTop(); // Speicher-Warnung sofort zeigen
    renderStage();
  }

  function renderKarte() {
    setNotice(phase === "strafe" ? "Strafe: Wie soll es sein?" : "");
    const karte = createCard({
      titel: anzeige.titel,
      text: state.aktuelleKarte.text,
      stufe: anzeige.stufe,
      bonus: anzeige.bonus,
      hinweise: hinweise(),
      aufgedeckt: wiederaufgenommen,
      animiert: !wiederaufgenommen,
    });
    if (!wiederaufgenommen) flipId = setTimeout(karte.flip, FLIP_VERZOEGERUNG);
    content.append(karte.el);

    if (anzeige.timer) {
      timer = createTimer(anzeige.timer);
      content.append(timer.el);
    }

    const actions = el("div", "actions");
    if (phase === "strafe") {
      const ausziehen = button("Ausziehen", () => abschliessen({ ergebnis: "strafe", strafeWahl: "ausziehen" }), "btn primary big");
      ausziehen.disabled = aktiv().kleidung <= 0; // nichts mehr anzuziehen: nur Trinken
      actions.append(
        ausziehen,
        button("Trinken", () => abschliessen({ ergebnis: "strafe", strafeWahl: "trinken" }), "btn primary big"),
        button("Zurück", () => { phase = "karte"; wiederaufgenommen = true; renderStage(); }, "btn big"),
      );
    } else {
      const joker = state.session.joker[aktiv().id] ?? 0;
      actions.append(
        button("Erledigt", () => abschliessen("erledigt"), "btn primary big"),
        button(`Joker (${joker})`, () => abschliessen("joker"), "btn big"),
        button("Strafe", () => (reg().strafeFrei ? waehleStrafe() : abschliessen("strafe")), "btn big"),
      );
      if (anzeige.aktionen.includes("gelogen") && state.session.spieler.length > 1) {
        actions.append(button("Gelogen?", startAbstimmung, "btn big"));
      }
    }
    content.append(actions);
  }

  function waehleStrafe() {
    phase = "strafe";
    wiederaufgenommen = true;
    renderStage();
  }

  function abschliessen(aktion, praefix = "") {
    const vorher = kleidungVon(state);
    const stufeVorher = state.stufe;
    const sessionVorher = state.session;
    const res = mod.abschliessen(state, aktion, ctx);
    if (res.state === state) {
      setNotice(res.meldung); // z. B. „Keine Joker mehr“; Karte bleibt offen
      return;
    }
    state = res.state;
    meldung = `${praefix}${res.meldung}`;
    if (state.stufe !== stufeVorher) meldung += ` · Neue Stufe: ${stufeName(state.stufe)}`;
    meldung = mitZielMeldung(meldung, sessionVorher, state.session);
    anzeige = null;
    phase = "idle";
    markiere(vorher);
    sichern();
    renderTop();
    renderStrip();
    renderStage();
  }

  // ---- Abstimmung „gelogen“ ----
  function startAbstimmung() {
    const wahlberechtigt = state.session.spieler.filter((p) => p.id !== aktiv().id);
    vote = { wahlberechtigt, i: 0, ja: 0 };
    phase = "abstimmung";
    renderStage();
  }

  function renderAbstimmung() {
    const { wahlberechtigt, i } = vote;
    setNotice(`Abstimmung ${i + 1} von ${wahlberechtigt.length}`);
    const panel = el("div", "panel panel--form vote");
    panel.append(
      el("p", "muted small", `Tablet an ${wahlberechtigt[i].name} geben`),
      el("h2", "vote-q", `${wahlberechtigt[i].name}: Hat ${aktiv().name} gelogen?`),
    );
    const row = el("div", "choices");
    row.append(
      button("Ja", () => stimme(true), "btn primary big"),
      button("Nein", () => stimme(false), "btn primary big"),
    );
    panel.append(row, button("Abbrechen", () => { phase = "karte"; wiederaufgenommen = true; vote = null; renderStage(); }, "btn"));
    content.append(panel);
  }

  function stimme(ja) {
    if (ja) vote.ja += 1;
    vote.i += 1;
    if (vote.i < vote.wahlberechtigt.length) return renderStage();
    const { ja: jas, wahlberechtigt } = vote;
    const gelogen = mehrheitGelogen(jas, wahlberechtigt.length);
    vote = null;
    abschliessen(gelogen ? "gelogen" : "erledigt", `Abstimmung ${jas}:${wahlberechtigt.length - jas} – ${gelogen ? "gelogen" : "ehrlich"}. `);
  }

  // ---- Keine Karten ----
  function renderKeine() {
    setNotice("");
    content.append(
      renderKeineKarten({
        stufe: state.stufe,
        stufe4,
        onStufe: (n) => {
          state = mod.setStufe(state, n, { stufe4 });
          meldung = `Stufe gewechselt: ${stufeName(state.stufe)}`;
          phase = "idle";
          sichern();
          renderTop();
          renderStage();
        },
        onEnde: () => go("awards", { session: state.session }),
      }),
    );
  }

  function stoppen() {
    go("standings", { game, mod, ctx, state, stufe4, einstellungen: params.einstellungen });
  }

  renderTop();
  renderStrip();
  renderStage();
  wake.start();

  // Aufräumen beim Verlassen: Wake Lock freigeben, Timer stoppen.
  return () => {
    stopTimer();
    wake.stop();
  };
});
