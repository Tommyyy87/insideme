import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { createPlayerStrip } from "../components/player-strip.js";
import { playScreenFor } from "../play-route.js";
import { totalPoints } from "../../core/scoring.js";

registerScreen("standings", (root, params) => {
  const { state } = params;
  const session = state.session;
  const s = el("section", "screen standings-screen");
  s.append(el("h1", "title", "Zwischenstand"));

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

  const nav = el("div", "row nav");
  nav.append(
    button("Beenden", () => go("awards", { session }), "btn"),
    button("Weiter", () => go(playScreenFor(params.game), { game: params.game, mod: params.mod, ctx: params.ctx, state, stufe4: params.stufe4 }), "btn primary big"),
  );
  s.append(nav);
  root.append(s);
});
