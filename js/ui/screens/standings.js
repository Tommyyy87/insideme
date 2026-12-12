import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { store } from "../store.js";
import { createPlayerStrip } from "../components/player-strip.js";
import { playScreenFor } from "../play-route.js";
import { SPEICHER_HINWEIS, sichereSpiel } from "../play-common.js";
import { totalPoints } from "../../core/scoring.js";
import { makeSnapshot, saveNamed, standardName } from "../../core/saves.js";

registerScreen("standings", (root, params) => {
  const { state } = params;
  const session = state.session;
  const s = el("section", "screen standings-screen");
  s.append(el("h1", "title", "Zwischenstand"));

  // Beim Betreten sichern: der Zwischenstand ist ein natürlicher Pausenpunkt.
  const autoOk = sichereSpiel({ game: params.game, einstellungen: params.einstellungen }, state);
  if (!autoOk) {
    const w = el("p", "hint-bar", SPEICHER_HINWEIS);
    w.setAttribute("role", "alert");
    s.append(w);
  }

  const g = session.gemeinsam;
  if (g) {
    const gesamt = totalPoints(session);
    const panel = el("div", "panel goal-panel");
    panel.append(el("p", "big-number", `${gesamt} / ${g.ziel} Punkte`));
    const bar = el("div", "bar big");
    const fill = el("div", "bar-fill");
    fill.style.width = `${Math.min(100, Math.round((gesamt / g.ziel) * 100))}%`;
    bar.append(fill);
    panel.append(bar);
    if (g.belohnung) panel.append(el("p", "", gesamt >= g.ziel ? `Geschafft! Belohnung: ${g.belohnung}` : `Belohnung: ${g.belohnung}`));
    s.append(panel);
  }

  const zeigePunkte = session.regeln?.punkteAn !== false && !g;
  const rangliste = { ...session, spieler: [...session.spieler] };
  if (zeigePunkte) rangliste.spieler.sort((a, b) => (session.punkte[b.id] ?? 0) - (session.punkte[a.id] ?? 0));
  const strip = createPlayerStrip(rangliste, { zeigePunkte, zeigeJoker: true });
  strip.classList.add("standings-list");
  s.append(strip);

  // ---- Benannter Spielstand ----
  const saveBox = el("div", "panel panel--form save-box");
  s.append(saveBox);
  function zeigeSpeichernKnopf(meldung = "", fehler = false) {
    saveBox.replaceChildren();
    if (meldung) {
      const m = el("p", fehler ? "form-error" : "", meldung);
      m.setAttribute("role", fehler ? "alert" : "status");
      saveBox.append(m);
    }
    saveBox.append(button("Spielstand speichern", zeigeNamensfeld, "btn"));
  }
  function zeigeNamensfeld() {
    saveBox.replaceChildren();
    const feld = el("label", "field");
    feld.append(el("span", "label", "Name des Spielstands"));
    const input = el("input", "input");
    input.type = "text";
    input.maxLength = 60;
    input.value = standardName(params.game.id);
    feld.append(input);
    const row = el("div", "row");
    row.append(
      button("Abbrechen", () => zeigeSpeichernKnopf(), "btn"),
      button("Speichern", () => {
        const snap = makeSnapshot({ spielId: params.game.id, gameState: state, rundenEinstellungen: params.einstellungen ?? {} });
        const e = saveNamed(store, input.value, snap);
        if (e) zeigeSpeichernKnopf(`Gespeichert als „${e.name}“.`);
        else zeigeSpeichernKnopf(`${SPEICHER_HINWEIS}.`, true);
      }, "btn primary"),
    );
    saveBox.append(feld, row);
    input.focus();
    input.select();
  }
  zeigeSpeichernKnopf();

  const nav = el("div", "row nav");
  nav.append(
    button("Beenden", () => go("awards", { session }), "btn"),
    button("Weiter", () => go(playScreenFor(params.game), { game: params.game, mod: params.mod, ctx: params.ctx, state, stufe4: params.stufe4, einstellungen: params.einstellungen }), "btn primary big"),
  );
  s.append(nav);
  root.append(s);
});
