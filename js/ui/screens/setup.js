import { registerScreen, go } from "../router.js";
import { store } from "../store.js";
import { el, button } from "../dom.js";
import { icon } from "../icons.js";
import { screen, segmented, toggle, stepper, collapsible } from "../layout.js";
import { spielbareSpieler, partnerWarnung } from "../../core/players.js";
import { createSession } from "../../core/scoring.js";
import { playScreenFor } from "../play-route.js";
import { darfSpielErsetzen } from "../archiv-dialog.js";
import { hatKartenFuerStufe } from "../../core/customcards.js";
import { ladeSpielDaten, baueKontext, DEFAULT_EINSTELLUNGEN, mergeEinstellungen } from "../game-loader.js";

export { DEFAULT_EINSTELLUNGEN, mergeEinstellungen };

const STUFEN = [
  [1, "Warm-up"],
  [2, "Flirt"],
  [3, "Heiß"],
];

/** Segment mit [wert, label]-Paaren. Stufen zeigen so viele Flammen wie ihre Nummer. */
function seg(paare, value, onPick, { flammen = false, label } = {}) {
  const s = segmented({
    options: paare.map(([v, l]) => ({ value: v, label: l })),
    value,
    onChange: onPick,
  });
  s.classList.add("seg--tight");
  if (label) s.setAttribute("aria-label", label);
  if (flammen) {
    [...s.querySelectorAll(".seg__item")].forEach((b, i) => {
      const n = Number(paare[i][0]);
      const reihe = el("span", "flames");
      reihe.setAttribute("aria-hidden", "true");
      for (let k = 0; k < n; k++) reihe.append(icon("flame", { size: 15 }));
      b.prepend(reihe);
      b.setAttribute("aria-label", `Stufe ${n}: ${paare[i][1]}`);
    });
  }
  return s;
}

/** Beschriftetes Feld: Titel, Steuerelement, optionaler Hinweis. */
function opt(label, control, hint) {
  const r = el("div", "opt");
  r.append(el("span", "opt__label", label), control);
  if (hint) r.append(el("span", "hint", hint));
  return r;
}

/** Zeile mit Stepper (Titel links, Stepper rechts). */
function stepperRow(label, hint, config) {
  const r = el("div", "opt opt--row");
  const text = el("div", "opt__text");
  text.append(el("span", "opt__label", label));
  if (hint) text.append(el("span", "hint", hint));
  r.append(text, stepper(config));
  return r;
}

function warnung(text) {
  const w = el("p", "hint hint--warn", text);
  w.setAttribute("role", "status");
  return w;
}

registerScreen("setup", (root, params = {}) => {
  const { root: app, body, footer } = screen({ title: "Runde einrichten" });
  app.classList.add("setup-screen");
  root.append(app);
  body.append(el("p", "hint", "Lade …"));

  const alle = store.get("spieler", []);
  const ids = Array.isArray(params.spielerIds) ? params.spielerIds : [];
  // Ungültig gespeicherte Spieler (z. B. aus einem Backup) bleiben gespeichert, spielen aber nicht mit.
  const { gueltig: spieler, verworfen } = spielbareSpieler((Array.isArray(alle) ? alle : []).filter((p) => p && ids.includes(p.id)));
  const stufe4Frei = store.get("stufe4", false) === true;
  const e = mergeEinstellungen(store.get("rundenEinstellungen", null), stufe4Frei);

  let geladen = null;
  let fehler = null;
  let mehrOffen = false; // „Mehr Einstellungen“ bleibt beim Neuaufbau offen (Zustand des Nutzers)
  let warnungGezeigt = false; // bei einer Warnung einmal von selbst öffnen, danach gilt die Wahl des Nutzers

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
    const w = warnung(`Nicht dabei, weil die Angaben unvollständig oder ungültig sind: ${verworfen.map((v) => v.name).join(", ")}. Unter „Spieler“ bearbeiten.`);
    w.classList.add("hint--box");
    return w;
  };

  /** Karte für einen Hinweis- oder Fehlerzustand mit Zurück-Knopf. */
  function meldung(text, zusatz, knopf) {
    const card = el("div", "glass info-card");
    card.append(el("p", "info-card__title", text));
    if (zusatz) card.append(zusatz);
    body.replaceChildren(card);
    footer.replaceChildren(button(knopf, zurueck, "btn btn--primary big"));
  }

  function render() {
    const scroll = body.scrollTop;
    const aktiv = document.activeElement;
    const fokusIndex = aktiv && body.contains(aktiv) ? [...body.querySelectorAll("button, input, select")].indexOf(aktiv) : -1;
    body.replaceChildren();
    footer.replaceChildren();

    if (fehler || !geladen) {
      meldung(fehler ?? "Lade …", null, "Zurück");
      return;
    }
    if (spieler.length < 2) {
      meldung("Für eine Runde braucht es mindestens zwei Spieler.", verworfenHinweis(), "Zurück zu den Spielern");
      return;
    }

    const istIhnn = geladen.game.id === "ich-hab-noch-nie";
    const stufen = stufe4Frei ? [...STUFEN, [4, "Ohne Grenzen"]] : STUFEN;

    const vh = verworfenHinweis();
    if (vh) body.append(vh);

    // Kopf: Spiel und Mitspielende
    const kopf = el("div", "glass setup-context");
    kopf.append(el("strong", "setup-context__game", geladen.game.titel), el("span", "setup-context__names", spieler.map((p) => p.name).join(", ")));
    body.append(kopf);

    // Die vier Hauptoptionen
    body.append(opt("Stufe", seg(stufen, e.stufe, (v) => { e.stufe = v; render(); }, { flammen: true, label: "Stufe" })));
    body.append(opt("Ausziehtempo", seg([["gemuetlich", "Gemütlich"], ["normal", "Normal"], ["schnell", "Schnell"]], e.tempo, (v) => { e.tempo = v; render(); }, { label: "Ausziehtempo" }), "Wie oft Ausziehen-Karten kommen"));
    const punkte = toggle({ label: "Punkte zählen", checked: e.punkteAn, onChange: (v) => { e.punkteAn = v; render(); } });
    punkte.classList.add("switch-card");
    body.append(punkte);
    const modusHinweis = { gemischt: "Mitgelieferte und eigene Karten", eigene: "Nur deine eigenen Karten", mitgeliefert: "Nur die mitgelieferten Karten" }[e.kartenModus];
    const karten = opt("Karten", seg([["gemischt", "Gemischt"], ["eigene", "Nur eigene"], ["mitgeliefert", "Mitgelieferte"]], e.kartenModus, (v) => { e.kartenModus = v; render(); }, { label: "Karten" }), modusHinweis);
    if (!hatKartenFuerStufe(kontext().ctx.karten, e.stufe)) {
      karten.append(warnung(e.kartenModus === "mitgeliefert" ? "Keine Karten für diese Stufe." : "Keine eigenen Karten für diese Stufe."));
    }
    body.append(karten);

    // Alle übrigen Optionen
    const mehr = el("div", "more-options");
    mehr.append(toggle({ label: "Stufe steigt automatisch", hint: "+1 Stufe nach je 2 vollen Runden, höchstens bis Stufe 3", checked: e.autoSteigen, onChange: (v) => { e.autoSteigen = v; render(); } }));

    const partner = opt(
      "Partner-Aufgaben nur mit eigenem Partner",
      seg(
        [[null, "Nie"], ...stufen.filter(([v]) => v >= 2).map(([v]) => [v, `Ab Stufe ${v}`])],
        e.nurPartnerAbStufe,
        (v) => { e.nurPartnerAbStufe = v; render(); },
        { label: "Partner-Aufgaben nur mit eigenem Partner" },
      ),
    );
    const pw = partnerWarnung(spieler, e.nurPartnerAbStufe);
    if (pw) partner.append(warnung(pw));
    if (pw && !warnungGezeigt) {
      warnungGezeigt = true;
      mehrOffen = true;
    }
    mehr.append(partner);

    mehr.append(stepperRow("Joker pro Person", "Joker kosten nie Punkte", { value: e.jokerProPerson, min: 0, max: 10, onChange: (v) => { e.jokerProPerson = v; render(); } }));
    mehr.append(toggle({ label: "Strafe frei wählbar", hint: "Ausziehen oder trinken, sonst zuerst ausziehen", checked: e.strafeFrei, onChange: (v) => { e.strafeFrei = v; render(); } }));

    if (spieler.length === 2 && e.punkteAn) {
      mehr.append(toggle({ label: "Gemeinsames Punktekonto", hint: "Zu zweit auf ein gemeinsames Ziel spielen", checked: e.gemeinsamesKonto, onChange: (v) => { e.gemeinsamesKonto = v; render(); } }));
      if (e.gemeinsamesKonto) {
        mehr.append(stepperRow("Ziel (Punkte)", null, { value: e.ziel, min: 10, max: 1000, step: 10, onChange: (v) => { e.ziel = v; render(); } }));
        const input = el("input", "input");
        input.type = "text";
        input.maxLength = 200;
        input.placeholder = "z. B. Abendessen zu zweit";
        input.value = e.belohnung;
        input.addEventListener("input", () => { e.belohnung = input.value; });
        input.setAttribute("aria-label", "Belohnung beim Erreichen");
        mehr.append(opt("Belohnung beim Erreichen", input));
      }
    }

    if (istIhnn) {
      mehr.append(
        opt("Folge bei „Ich hab noch nie“", seg([["trinken", "Trinken"], ["ausziehen", "Ausziehen"], ["abwechselnd", "Abwechselnd"]], e.ihnnFolge, (v) => { e.ihnnFolge = v; render(); }, { label: "Folge bei „Ich hab noch nie“" })),
        toggle({ label: "„Erzähl!“-Nachfrage", hint: "Gelegentlich muss eine getroffene Person erzählen (+2)", checked: e.erzaehlAn, onChange: (v) => { e.erzaehlAn = v; render(); } }),
      );
    }

    const mehrBox = collapsible({ title: "Mehr Einstellungen", content: mehr, open: mehrOffen });
    mehrBox.querySelector(".collapsible__head").addEventListener("click", () => {
      mehrOffen = mehrBox.classList.contains("is-open");
    });
    body.append(mehrBox);

    footer.append(button("Zurück", zurueck, "btn btn--ghost"), button("Los geht’s", los, "btn btn--primary big"));

    body.scrollTop = scroll;
    if (fokusIndex >= 0) body.querySelectorAll("button, input, select")[fokusIndex]?.focus();
  }

  ladeSpielDaten(params.spiel)
    .then((g) => { geladen = g; })
    .catch((err) => { fehler = `Dieses Spiel ist noch nicht verfügbar (${err.message}).`; })
    .finally(render);
  render();
});
