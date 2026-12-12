import { registerScreen, go } from "../router.js";
import { store } from "../store.js";
import { el, button } from "../dom.js";
import { createPlayer } from "../../core/players.js";
import { createSession } from "../../core/scoring.js";
import { playScreenFor } from "../play-route.js";
import { mergeCardPool, ladeEigene, artenFuerSpiel, hatKartenFuerStufe } from "../../core/customcards.js";

export const DEFAULT_EINSTELLUNGEN = {
  stufe: 1,
  autoSteigen: false,
  punkteAn: true,
  jokerProPerson: 3,
  nurPartnerAbStufe: null,
  tempo: "normal",
  strafeFrei: false,
  kartenModus: "gemischt",
  ihnnFolge: "trinken",
  erzaehlAn: true,
  gemeinsamesKonto: false,
  ziel: 100,
  belohnung: "",
};

const STUFEN = [
  [1, "1 Warm-up"],
  [2, "2 Flirt"],
  [3, "3 Heiß"],
];

/** Fügt gespeicherte Werte mit Standardwerten zusammen; ungültiges fällt auf den Standard zurück. */
export function mergeEinstellungen(gespeichert, stufe4Frei) {
  const g = gespeichert && typeof gespeichert === "object" && !Array.isArray(gespeichert) ? gespeichert : {};
  const d = DEFAULT_EINSTELLUNGEN;
  const maxStufe = stufe4Frei ? 4 : 3;
  const int = (v, lo, hi, fb) => (Number.isInteger(v) && v >= lo && v <= hi ? v : fb);
  const bool = (v, fb) => (typeof v === "boolean" ? v : fb);
  const aus = (v, liste, fb) => (liste.includes(v) ? v : fb);
  return {
    stufe: int(Math.min(g.stufe, maxStufe), 1, maxStufe, d.stufe), // Stufe 4 ohne Freischaltung -> 3
    autoSteigen: bool(g.autoSteigen, d.autoSteigen),
    punkteAn: bool(g.punkteAn, d.punkteAn),
    jokerProPerson: int(g.jokerProPerson, 0, 10, d.jokerProPerson),
    nurPartnerAbStufe: g.nurPartnerAbStufe === null ? null : int(g.nurPartnerAbStufe, 1, maxStufe, null),
    tempo: aus(g.tempo, ["gemuetlich", "normal", "schnell"], d.tempo),
    strafeFrei: bool(g.strafeFrei, d.strafeFrei),
    kartenModus: aus(g.kartenModus, ["gemischt", "eigene", "mitgeliefert"], d.kartenModus),
    ihnnFolge: aus(g.ihnnFolge, ["trinken", "ausziehen", "abwechselnd"], d.ihnnFolge),
    erzaehlAn: bool(g.erzaehlAn, d.erzaehlAn),
    gemeinsamesKonto: bool(g.gemeinsamesKonto, d.gemeinsamesKonto),
    ziel: int(g.ziel, 10, 1000, d.ziel),
    belohnung: typeof g.belohnung === "string" ? g.belohnung.slice(0, 200) : d.belohnung,
  };
}

async function ladeSpiel(id) {
  const res = await fetch("./data/games.json");
  if (!res.ok) throw new Error("Spieleliste nicht ladbar");
  const game = (await res.json()).find((g) => g.id === id);
  if (!game) throw new Error("Unbekanntes Spiel");
  const [mod, karten] = await Promise.all([
    import(new URL(game.modul, document.baseURI).href),
    fetch(game.karten).then((r) => {
      if (!r.ok) throw new Error("Karten nicht ladbar");
      return r.json();
    }),
  ]);
  return { game, mod, karten };
}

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
  const spieler = (Array.isArray(alle) ? alle : [])
    .filter((p) => p && ids.includes(p.id))
    .map((p) => createPlayer(p));
  const stufe4Frei = store.get("stufe4", false) === true;
  const e = mergeEinstellungen(store.get("rundenEinstellungen", null), stufe4Frei);

  let geladen = null;
  let fehler = null;

  /** Kartenpool für das gewählte Spiel und den Kartenmodus; eigene Karten nur der passenden Arten. */
  function kartenPool() {
    const arten = artenFuerSpiel(geladen.game.id);
    const eigene = ladeEigene(store.get("eigeneKarten", [])).filter((k) => arten.includes(k.art));
    return mergeCardPool(geladen.karten, eigene, e.kartenModus);
  }

  function zurueck() {
    go("spieler", params);
  }

  function los() {
    store.set("rundenEinstellungen", e);
    const einstellungen = { ...e, gemeinsamesKonto: e.gemeinsamesKonto && e.punkteAn && spieler.length === 2 };
    const session = createSession({ spieler, einstellungen });
    const ctx = {
      karten: kartenPool(),
      regeln: { stufe: e.stufe, autoSteigen: e.autoSteigen, nurPartnerAbStufe: e.nurPartnerAbStufe, tempo: e.tempo, ihnnFolge: e.ihnnFolge, erzaehlAn: e.erzaehlAn },
      rng: Math.random,
    };
    go(playScreenFor(geladen.game), { game: geladen.game, mod: geladen.mod, ctx, state: geladen.mod.start(session, ctx), stufe4: stufe4Frei });
  }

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
      p.append(el("p", "", "Für eine Runde braucht es mindestens zwei Spieler."), button("Zurück zu den Spielern", zurueck));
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
    if (!hatKartenFuerStufe(kartenPool(), e.stufe)) {
      const w = el("p", "form-error", e.kartenModus === "mitgeliefert" ? "Keine Karten für diese Stufe." : "Keine eigenen Karten für diese Stufe.");
      w.setAttribute("role", "status");
      panel.append(w);
    }
    s.append(panel);

    const nav = el("div", "row nav");
    nav.append(button("Zurück", zurueck), button("Los geht’s", los, "btn primary big"));
    s.append(nav);
  }

  ladeSpiel(params.spiel)
    .then((g) => { geladen = g; })
    .catch((err) => { fehler = `Dieses Spiel ist noch nicht verfügbar (${err.message}).`; })
    .finally(render);
  render();
});
