import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { store } from "../store.js";
import { icon } from "../icons.js";
import { screen, sheet } from "../layout.js";
import { playScreenFor } from "../play-route.js";
import { SPEICHER_HINWEIS, sichereSpiel } from "../play-common.js";
import { totalPoints } from "../../core/scoring.js";
import { makeSnapshot, saveNamed, standardName } from "../../core/saves.js";

function symbolKnopf(symbol, label, onClick) {
  const b = el("button", "btn btn--icon btn--stack");
  b.type = "button";
  b.setAttribute("aria-label", label);
  b.append(icon(symbol, { size: 22 }), el("span", "btn__label", label));
  b.addEventListener("click", onClick);
  return b;
}

/** Eine Spielerzeile: Avatar, Name, Kleidung (+ „nackt“), Joker, Punkte. */
function spielerZeile(session, p, zeigePunkte) {
  const li = el("li", "list-row standing-row");
  li.append(el("span", "avatar", [...String(p.name).trim()][0] ?? "?"));
  const main = el("div", "list-row__main");
  main.append(el("span", "list-row__title", p.name));
  const meta = el("div", "standing-meta");
  const teile = el("span", "standing-meta__item");
  teile.setAttribute("aria-label", `${p.kleidung} Kleidungsstücke`);
  teile.append(icon("hanger", { size: 18 }), el("span", "", String(p.kleidung)));
  meta.append(teile);
  if (p.kleidung === 0) meta.append(el("span", "badge", "nackt"));
  meta.append(el("span", "standing-meta__item", `Joker ${session.joker[p.id] ?? 0}`));
  main.append(meta);
  li.append(main);
  if (zeigePunkte) {
    const pt = el("span", "standing-points");
    pt.append(el("strong", "", String(session.punkte[p.id] ?? 0)), el("span", "hint", "Punkte"));
    li.append(pt);
  }
  return li;
}

registerScreen("standings", (root, params) => {
  const { state } = params;
  const session = state.session;
  const { root: app, body, footer } = screen({ title: "Zwischenstand" });
  app.classList.add("standings-screen");

  // Beim Betreten sichern: der Zwischenstand ist ein natürlicher Pausenpunkt.
  const autoOk = sichereSpiel({ game: params.game, einstellungen: params.einstellungen }, state);
  if (!autoOk) {
    const w = el("p", "hint-bar", SPEICHER_HINWEIS);
    w.setAttribute("role", "alert");
    body.append(w);
  }

  const g = session.gemeinsam;
  if (g) {
    const gesamt = totalPoints(session);
    const panel = el("div", "glass goal-panel");
    const kopf = el("div", "goal-panel__head");
    kopf.append(el("p", "big-number", `${gesamt} / ${g.ziel} Punkte`));
    panel.append(kopf);
    const bar = el("div", "bar big");
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", String(g.ziel));
    bar.setAttribute("aria-valuenow", String(Math.min(gesamt, g.ziel)));
    const fill = el("div", "bar-fill");
    fill.style.width = `${Math.min(100, Math.round((gesamt / g.ziel) * 100))}%`;
    bar.append(fill);
    panel.append(bar);
    if (g.belohnung) panel.append(el("p", "goal-panel__reward", gesamt >= g.ziel ? `Geschafft! Belohnung: ${g.belohnung}` : `Belohnung: ${g.belohnung}`));
    body.append(panel);
  }

  const zeigePunkte = session.regeln?.punkteAn !== false && !g;
  const spieler = [...session.spieler];
  if (zeigePunkte) spieler.sort((a, b) => (session.punkte[b.id] ?? 0) - (session.punkte[a.id] ?? 0));
  const liste = el("ul", "list standings-list");
  liste.setAttribute("aria-label", "Spielerliste");
  for (const p of spieler) liste.append(spielerZeile(session, p, zeigePunkte));
  body.append(liste);

  // ---- Benannter Spielstand ----
  const meldung = el("p", "hint-bar save-status");
  meldung.hidden = true;
  body.append(meldung);
  function zeigeMeldung(text, fehler = false) {
    meldung.textContent = text;
    meldung.hidden = false;
    meldung.classList.toggle("form-error", fehler);
    meldung.setAttribute("role", fehler ? "alert" : "status");
  }
  function zeigeNamensfeld() {
    const inhalt = el("div", "save-sheet");
    const feld = el("label", "field");
    feld.append(el("span", "label", "Name des Spielstands"));
    const input = el("input", "input");
    input.type = "text";
    input.maxLength = 60;
    input.value = standardName(params.game.id);
    feld.append(input);
    const row = el("div", "save-sheet__actions");
    let dlg = null;
    row.append(
      button("Abbrechen", () => dlg.close(), "btn"),
      button("Speichern", () => {
        const snap = makeSnapshot({ spielId: params.game.id, gameState: state, rundenEinstellungen: params.einstellungen ?? {} });
        const e = saveNamed(store, input.value, snap);
        if (e) zeigeMeldung(`Gespeichert als „${e.name}“.`);
        else zeigeMeldung(`${SPEICHER_HINWEIS}.`, true);
        dlg.close();
      }, "btn btn--primary"),
    );
    inhalt.append(feld, row);
    dlg = sheet({ title: "Spielstand speichern", content: inhalt });
    input.focus();
    input.select();
  }

  footer.append(
    symbolKnopf("save", "Speichern", zeigeNamensfeld),
    symbolKnopf("stop", "Beenden", () => go("awards", { session })),
    button("Weiter", () => go(playScreenFor(params.game), { game: params.game, mod: params.mod, ctx: params.ctx, state, stufe4: params.stufe4, einstellungen: params.einstellungen }), "btn btn--primary big"),
  );
  root.append(app);
});
