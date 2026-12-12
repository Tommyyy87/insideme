import { registerScreen, go } from "../router.js";
import { store } from "../store.js";
import { el, button } from "../dom.js";
import { spielbareSpieler, partnerWarnung } from "../../core/players.js";
import { createSession } from "../../core/scoring.js";
import { playScreenFor } from "../play-route.js";
import { darfSpielErsetzen } from "../archiv-dialog.js";
import { hatKartenFuerStufe } from "../../core/customcards.js";
import { ladeSpielDaten, baueKontext, DEFAULT_EINSTELLUNGEN, mergeEinstellungen } from "../game-loader.js";

export { DEFAULT_EINSTELLUNGEN, mergeEinstellungen };

const STUFEN = [
  [1, "1 Warm-up"],
  [2, "2 Flirt"],
  [3, "3 Heiß"],
];

function segmented(options, value, onPick) {
  const row = el("div", "chips");
  for (const [v, label] of options) {
    const b = button(label, () => onPick(v), "btn chip");
    b.setAttribute("aria-pressed", String(v === value));
    row.append(b);
  }
  return row;
}

function toggle(label, on, onChange, hint) {
  const row = el("div", "setup-row");
  const text = el("div", "setup-label");
  text.append(el("span", "label", label));
  if (hint) text.append(el("span", "muted small", hint));
  const b = button(on ? "An" : "Aus", () => onChange(!on), "btn chip switch");
  b.setAttribute("aria-pressed", String(on));
  b.setAttribute("aria-label", `${label}: ${on ? "an" : "aus"}`);
  row.append(text, b);
  return row;
}

function row(label, control, hint) {
  const r = el("div", "setup-row");
  const text = el("div", "setup-label");
  text.append(el("span", "label", label));
  if (hint) text.append(el("span", "muted small", hint));
  r.append(text, control);
  return r;
}

function stepper(value, min, max, step, onChange, unit = "") {
  const c = el("div", "counter");
  const minus = button("−", () => onChange(Math.max(min, value - step)), "btn chip");
  minus.setAttribute("aria-label", "weniger");
  const plus = button("+", () => onChange(Math.min(max, value + step)), "btn chip");
  plus.setAttribute("aria-label", "mehr");
  minus.disabled = value <= min;
  plus.disabled = value >= max;
  c.append(minus, el("span", "counter-value", `${value}${unit}`), plus);
  return c;
}

registerScreen("setup", (root, params = {}) => {
  const s = el("section", "screen setup-screen");
  root.append(s);
  s.append(el("p", "muted", "Lade …"));

  const alle = store.get("spieler", []);
  const ids = Array.isArray(params.spielerIds) ? params.spielerIds : [];
  // Ungültig gespeicherte Spieler (z. B. aus einem Backup) bleiben gespeichert, spielen aber nicht mit.
  const { gueltig: spieler, verworfen } = spielbareSpieler((Array.isArray(alle) ? alle : []).filter((p) => p && ids.includes(p.id)));
  const stufe4Frei = store.get("stufe4", false) === true;
  const e = mergeEinstellungen(store.get("rundenEinstellungen", null), stufe4Frei);

  let geladen = null;
  let fehler = null;

  /** Spielkontext (mod + ctx) für die gewählten Einstellungen; derselbe Aufbau wie beim Fortsetzen. */
  const kontext = () => baueKontext(geladen, e, { store });

  function zurueck() {
    go("spieler", params);
  }

  let beschaeftigt = false; // ein zweiter Tipp darf den Archiv-Dialog nicht stapeln
  async function los() {
    if (beschaeftigt) return;
    beschaeftigt = true;
    try {
      if (!(await darfSpielErsetzen())) return; // ein noch nicht beendetes Spiel geht durch die neue Runde nicht verloren
      starte();
    } finally {
      beschaeftigt = false;
    }
  }

  function starte() {
    store.set("rundenEinstellungen", e);
    const einstellungen = { ...e, gemeinsamesKonto: e.gemeinsamesKonto && e.punkteAn && spieler.length === 2 };
    const session = createSession({ spieler, einstellungen });
    const { game, mod, ctx } = kontext();
    go(playScreenFor(game), { game, mod, ctx, state: mod.start(session, ctx), stufe4: stufe4Frei, einstellungen: e });
  }

    const verworfenHinweis = () => {
      if (!verworfen.length) return null;
      const w = el("p", "form-error", `Nicht dabei, weil die Angaben unvollständig oder ungültig sind: ${verworfen.map((v) => v.name).join(", ")}. Unter „Spieler“ bearbeiten.`);
      w.setAttribute("role", "status");
      return w;
    };

  function render() {
    s.replaceChildren();
    s.append(el("h1", "", "Runde einrichten"));

    if (fehler || !geladen) {
      const p = el("div", "panel panel--form narrow");
      p.append(el("p", "", fehler ?? "Lade …"), button("Zurück", zurueck));
      s.append(p);
      return;
    }
    if (spieler.length < 2) {
      const p = el("div", "panel panel--form narrow");
      const vh = verworfenHinweis();
      p.append(el("p", "", "Für eine Runde braucht es mindestens zwei Spieler."), ...(vh ? [vh] : []), button("Zurück zu den Spielern", zurueck));
      s.append(p);
      return;
    }

    const istIhnn = geladen.game.id === "ich-hab-noch-nie";
    s.append(el("p", "hint-bar", `${geladen.game.titel} · ${spieler.map((p) => p.name).join(", ")}`));

    const stufen = stufe4Frei ? [...STUFEN, [4, "4 Ohne Grenzen"]] : STUFEN;
    const panel = el("div", "panel panel--form setup-panel");
    panel.append(
      row("Stufe", segmented(stufen, e.stufe, (v) => { e.stufe = v; render(); })),
      toggle("Stufe steigt automatisch", e.autoSteigen, (v) => { e.autoSteigen = v; render(); }, "+1 Stufe nach je 2 vollen Runden, höchstens bis Stufe 3"),
      row("Ausziehtempo", segmented([["gemuetlich", "Gemütlich"], ["normal", "Normal"], ["schnell", "Schnell"]], e.tempo, (v) => { e.tempo = v; render(); }), "Wie oft Ausziehen-Karten kommen"),
      row(
        "Partner-Aufgaben nur mit eigenem Partner",
        segmented(
          [[null, "Nie"], ...stufen.filter(([v]) => v >= 2).map(([v]) => [v, `Ab Stufe ${v}`])],
          e.nurPartnerAbStufe,
          (v) => { e.nurPartnerAbStufe = v; render(); },
        ),
      ),
      row("Joker pro Person", stepper(e.jokerProPerson, 0, 10, 1, (v) => { e.jokerProPerson = v; render(); }), "Joker kosten nie Punkte"),
      toggle("Punkte zählen", e.punkteAn, (v) => { e.punkteAn = v; render(); }),
      toggle("Strafe frei wählbar", e.strafeFrei, (v) => { e.strafeFrei = v; render(); }, "Ausziehen oder trinken, sonst zuerst ausziehen"),
    );
    const vh = verworfenHinweis();
    if (vh) panel.prepend(vh);
    const pw = partnerWarnung(spieler, e.nurPartnerAbStufe);
    if (pw) {
      const w = el("p", "form-error", pw);
      w.setAttribute("role", "status");
      panel.append(w);
    }

    if (spieler.length === 2 && e.punkteAn) {
      panel.append(toggle("Gemeinsames Punktekonto", e.gemeinsamesKonto, (v) => { e.gemeinsamesKonto = v; render(); }, "Zu zweit auf ein gemeinsames Ziel spielen"));
      if (e.gemeinsamesKonto) {
        panel.append(row("Ziel (Punkte)", stepper(e.ziel, 10, 1000, 10, (v) => { e.ziel = v; render(); })));
        const input = el("input", "input");
        input.type = "text";
        input.maxLength = 200;
        input.placeholder = "z. B. Abendessen zu zweit";
        input.value = e.belohnung;
        input.addEventListener("input", () => { e.belohnung = input.value; });
        panel.append(row("Belohnung beim Erreichen", input));
      }
    }

    if (istIhnn) {
      panel.append(
        row("Folge bei „Ich hab noch nie“", segmented([["trinken", "Trinken"], ["ausziehen", "Ausziehen"], ["abwechselnd", "Abwechselnd"]], e.ihnnFolge, (v) => { e.ihnnFolge = v; render(); })),
        toggle("„Erzähl!“-Nachfrage", e.erzaehlAn, (v) => { e.erzaehlAn = v; render(); }, "Gelegentlich muss eine getroffene Person erzählen (+2)"),
      );
    }

    const modusHinweis = { gemischt: "Mitgelieferte und eigene Karten", eigene: "Nur deine eigenen Karten", mitgeliefert: "Nur die mitgelieferten Karten" }[e.kartenModus];
    panel.append(row("Karten", segmented([["gemischt", "Gemischt"], ["eigene", "Nur eigene"], ["mitgeliefert", "Mitgelieferte"]], e.kartenModus, (v) => { e.kartenModus = v; render(); }), modusHinweis));
    if (!hatKartenFuerStufe(kontext().ctx.karten, e.stufe)) {
      const w = el("p", "form-error", e.kartenModus === "mitgeliefert" ? "Keine Karten für diese Stufe." : "Keine eigenen Karten für diese Stufe.");
      w.setAttribute("role", "status");
      panel.append(w);
    }
    s.append(panel);

    const nav = el("div", "row nav");
    nav.append(button("Zurück", zurueck), button("Los geht’s", los, "btn primary big"));
    s.append(nav);
  }

  ladeSpielDaten(params.spiel)
    .then((g) => { geladen = g; })
    .catch((err) => { fehler = `Dieses Spiel ist noch nicht verfügbar (${err.message}).`; })
    .finally(render);
  render();
});
