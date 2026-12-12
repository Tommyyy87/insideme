import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { icon } from "../icons.js";
import { createCard, createDeck, stufeName } from "../components/card.js";
import { createTimer } from "../components/timer.js";
import { createPlayerStrip } from "../components/player-strip.js";
import { adjustClothing } from "../../core/scoring.js";
import { KEINE_KARTEN, FLIP_VERZOEGERUNG, kleidungVon, markiereAenderungen, renderGoalBar, renderKeineKarten, mitZielMeldung, createWakeLock, sichereSpiel, speicherHinweis, kopfzeile, createSheetSlot, oeffneKleidungSheet } from "../play-common.js";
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
  let voteBody = null;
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

  const s = el("section", "play-screen");
  const head = el("header", "play-head");
  const meta = el("div", "play-meta");
  const stripBox = el("div", "play-chips");
  const main = el("div", "play-main");
  const notice = el("p", "play-notice empty", "");
  notice.setAttribute("aria-live", "polite");
  const content = el("div", "play-stage");
  const side = el("div", "play-side");
  const footer = el("footer", "footer-bar play-actions");
  main.append(notice, content);
  side.append(footer);
  s.append(head, meta, stripBox, main, side);
  root.append(s);

  const slot = createSheetSlot();
  const aktiv = () => state.session.spieler[state.aktivIndex];
  const reg = () => state.session.regeln;
  const stopTimer = () => {
    timer?.stop();
    timer = null;
    if (flipId !== null) clearTimeout(flipId);
    flipId = null;
  };

  const wake = createWakeLock();
  // ---- Kopfzeile ----
  function renderTop() {
    head.replaceChildren(
      ...kopfzeile({
        name: aktiv().name,
        titel: `${aktiv().name} ist dran`,
        stufe: state.stufe,
        stufeName: stufeName(state.stufe),
        zaehler: `Runde ${state.runden + 1}`,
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
        aktivId: aktiv().id,
        pop,
        schimmer,
        onWahl: (id) => {
          const p = state.session.spieler.find((x) => x.id === id);
          if (p) oeffneKleidungSheet(slot, p, (delta) => aendereKleidung(id, delta));
        },
        zeigePunkte: reg().punkteAn !== false && !state.session.gemeinsam,
      }),
    );
    stripBox.querySelector(".pchip.active")?.scrollIntoView?.({ inline: "center", block: "nearest" });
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
    slot.close();
    content.replaceChildren();
    footer.replaceChildren();
    if (phase === "idle") renderIdle();
    else if (phase === "keine") renderKeine();
    else renderKarte();
  }

  function renderIdle() {
    setNotice(meldung);
    content.append(createDeck({ name: aktiv().name, text: "wählt Wahrheit, Pflicht oder Zufall" }));
    const row = el("div", "play-actions__row play-actions__row--choices");
    const zufall = button("", () => ziehen("zufall"), "btn play-zufall");
    zufall.append(el("span", "play-zufall__label", "Zufall"));
    if (reg().punkteAn !== false) zufall.append(el("span", "btn__label", "+1 Punkt"));
    row.append(button("Wahrheit", () => ziehen("wahrheit"), "btn btn--primary play-choice"), button("Pflicht", () => ziehen("pflicht"), "btn btn--primary play-choice"), zufall);
    footer.append(row);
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
    setNotice("");
    if (anzeige.timer) timer = createTimer(anzeige.timer);
    const karte = createCard({
      titel: anzeige.titel,
      text: state.aktuelleKarte.text,
      stufe: anzeige.stufe,
      bonus: anzeige.bonus,
      hinweise: hinweise(),
      aufgedeckt: wiederaufgenommen,
      animiert: !wiederaufgenommen,
      fuss: timer?.el ?? null,
    });
    if (!wiederaufgenommen) flipId = setTimeout(karte.flip, FLIP_VERZOEGERUNG);
    content.append(karte.el);

    // Nebenaktionen oben, Hauptaktion zuunterst (unter dem Daumen)
    const row = el("div", "play-actions__row");
    const joker = state.session.joker[aktiv().id] ?? 0;
    const jokerKnopf = button("", () => abschliessen("joker"), "btn");
    jokerKnopf.append(icon("joker", { size: 18 }), document.createTextNode(`Joker (${joker})`));
    row.append(jokerKnopf, button("Strafe", () => (reg().strafeFrei ? waehleStrafe() : abschliessen("strafe")), "btn"));
    if (anzeige.aktionen.includes("gelogen") && state.session.spieler.length > 1) {
      row.append(button("Gelogen?", startAbstimmung, "btn"));
    }
    footer.append(row, button("Erledigt", () => abschliessen("erledigt"), "btn btn--primary play-main-action"));

    if (phase === "strafe") oeffneStrafe();
    else if (phase === "abstimmung") oeffneVote();
  }

  // ---- Strafe (strafeFrei) ----
  function waehleStrafe() {
    phase = "strafe";
    wiederaufgenommen = true;
    renderStage();
  }

  function zurueckZurKarte() {
    vote = null;
    phase = "karte";
    wiederaufgenommen = true;
    renderStage();
  }

  function oeffneStrafe() {
    const body = el("div", "strafe-sheet");
    const leer = aktiv().kleidung <= 0;
    const ausziehen = button("Ausziehen", () => abschliessen({ ergebnis: "strafe", strafeWahl: "ausziehen" }), "btn btn--primary play-choice");
    ausziehen.disabled = leer; // nichts mehr anzuziehen: nur Trinken
    const row = el("div", "play-actions__row");
    row.append(ausziehen, button("Trinken", () => abschliessen({ ergebnis: "strafe", strafeWahl: "trinken" }), "btn btn--primary play-choice"));
    body.append(el("p", "hint", leer ? `${aktiv().name} hat nichts mehr zum Ausziehen – es bleibt nur Trinken.` : `${aktiv().name} wählt die Strafe.`), row, button("Zurück", zurueckZurKarte, "btn btn--ghost"));
    slot.open({ title: "Strafe: Wie soll es sein?", content: body, onDismiss: zurueckZurKarte });
  }

  function abschliessen(aktion, praefix = "") {
    const vorher = kleidungVon(state);
    const stufeVorher = state.stufe;
    const sessionVorher = state.session;
    const res = mod.abschliessen(state, aktion, ctx);
    if (res.state === state) {
      setNotice(res.meldung); // z. B. „Keine Joker mehr“; Karte bleibt offen
      if (slot.offen) slot.meldung(res.meldung); // Sheet verdeckt die Hinweiszeile: Meldung dort zeigen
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
    wiederaufgenommen = true;
    renderStage();
  }

  function oeffneVote() {
    voteBody = el("div", "vote-sheet");
    fuelleVote();
    slot.open({ title: "Gelogen?", content: voteBody, onDismiss: zurueckZurKarte });
  }

  function fuelleVote() {
    const { wahlberechtigt, i } = vote;
    setNotice(`Abstimmung ${i + 1} von ${wahlberechtigt.length}`);
    const dots = el("div", "vote-dots");
    dots.setAttribute("aria-hidden", "true");
    wahlberechtigt.forEach((_, k) => dots.append(el("span", `vote-dot${k < i ? " done" : k === i ? " now" : ""}`)));
    const row = el("div", "play-actions__row");
    row.append(button("Ja", () => stimme(true), "btn btn--primary play-choice"), button("Nein", () => stimme(false), "btn btn--primary play-choice"));
    voteBody.replaceChildren(
      dots,
      el("p", "hint", `Abstimmung ${i + 1} von ${wahlberechtigt.length}. Tablet an ${wahlberechtigt[i].name} geben`),
      el("h3", "vote-q", `${wahlberechtigt[i].name}: Hat ${aktiv().name} gelogen?`),
      row,
      button("Abbrechen", zurueckZurKarte, "btn btn--ghost"),
    );
  }

  function stimme(ja) {
    if (ja) vote.ja += 1;
    vote.i += 1;
    if (vote.i < vote.wahlberechtigt.length) {
      fuelleVote();
      voteBody.querySelector("button")?.focus();
      return;
    }
    const { ja: jas, wahlberechtigt } = vote;
    const gelogen = mehrheitGelogen(jas, wahlberechtigt.length);
    vote = null;
    abschliessen(gelogen ? "gelogen" : "erledigt", `Abstimmung ${jas}:${wahlberechtigt.length - jas} – ${gelogen ? "gelogen" : "ehrlich"}. `);
  }

  // ---- Keine Karten ----
  function oeffneKeine() {
    slot.open({
      title: "Keine Karten mehr",
      content: renderKeineKarten({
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

  renderTop();
  renderStrip();
  renderStage();
  wake.start();

  // Aufräumen beim Verlassen: Wake Lock freigeben, Timer stoppen, Sheet schließen.
  return () => {
    stopTimer();
    slot.close();
    wake.stop();
  };
});
