// Einstellungen: Farbschema, Animationen, Stufe 4, PIN, Altersbestätigung, Speicher-Hinweis, Version.
import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { icon } from "../icons.js";
import { screen, toggle, sheet } from "../layout.js";
import { store, persistent } from "../store.js";
import { bestaetige } from "../bestaetigen.js";
import { applyTheme, setMotion } from "../theme.js";
import { THEMES, DEFAULT_THEME_ID } from "../../core/themes.js";
import { pruefeNeuePin } from "../../core/pin.js";
import { pinGesetzt } from "./pin-lock.js";
import { AGE_KEY } from "./age-gate.js";
import { SPEICHER_HINWEIS } from "../play-common.js";
import { VERSION } from "../../version.js";

function farbschemaKachel(theme, aktiv, onWahl) {
  const b = el("button", "theme-tile");
  b.type = "button";
  b.dataset.themeId = theme.id;
  b.setAttribute("aria-pressed", String(aktiv));
  const vorschau = el("span", "theme-preview");
  vorschau.setAttribute("aria-hidden", "true");
  // Anteile 60 / 30 / 10
  [[theme.bg, 60], [theme.surface, 30], [theme.accent, 10]].forEach(([farbe, anteil]) => {
    const s = el("span", "theme-swatch");
    s.style.background = farbe;
    s.style.flexGrow = String(anteil);
    vorschau.append(s);
  });
  const name = el("span", "theme-name");
  name.append(el("span", "", theme.name), icon("check", { size: 18 }));
  b.append(vorschau, name);
  b.addEventListener("click", () => onWahl(theme.id));
  return b;
}

/** Gruppe im iOS-Stil: Überschrift plus Glasliste. Zeilen werden durch feine Linien getrennt. */
function gruppe(titel, ...zeilen) {
  const g = el("section", "set-group");
  g.append(el("h2", "set-group__title", titel));
  const box = el("div", "glass set-list");
  box.append(...zeilen.filter(Boolean));
  g.append(box);
  return g;
}

function zeile(...kinder) {
  const z = el("div", "set-row");
  z.append(...kinder);
  return z;
}

registerScreen("einstellungen", (root) => {
  const ui = screen({ title: "Einstellungen", back: () => go("home") });
  ui.root.classList.add("settings-screen");
  ui.body.classList.add("app-body--col");
  root.append(ui.root);
  const s = ui.body;
  let pinInfo = "";
  let speicherFehler = false;

  const speichere = (key, wert) => {
    const ok = store.set(key, wert);
    speicherFehler = !ok;
    return ok;
  };

  function farbGruppe() {
    const raster = el("div", "theme-grid");
    const aktuell = () => {
      const id = store.get("theme", DEFAULT_THEME_ID);
      return THEMES.some((t) => t.id === id) ? id : DEFAULT_THEME_ID;
    };
    for (const t of THEMES) {
      raster.append(farbschemaKachel(t, t.id === aktuell(), (id) => {
        applyTheme(id);
        speichere("theme", id);
        // ohne Speichern gilt die Wahl trotzdem bis zum Neuladen
        raster.querySelectorAll(".theme-tile").forEach((k) => k.setAttribute("aria-pressed", String(k.dataset.themeId === id)));
        if (speicherFehler) render();
      }));
    }
    const z = zeile(el("p", "hint", "Antippen schaltet sofort um. Die Vorschau zeigt Hintergrund (60 %), Flächen (30 %) und Akzent (10 %)."), raster);
    z.classList.add("set-row--block");
    return gruppe("Aussehen", z);
  }

  function spielGruppe() {
    return gruppe(
      "Spiel",
      zeile(toggle({
        label: "Animationen",
        hint: "Karten gleiten und drehen sich, Zähler ploppen, Konfetti. Aus = nur Farbwechsel. Die „Bewegung reduzieren“-Einstellung des iPads gilt immer.",
        checked: store.get("animationen", true) !== false,
        onChange: (an) => {
          setMotion(an);
          const ok = speichere("animationen", an);
          if (!ok) render();
          return ok;
        },
      })),
      zeile(toggle({
        label: "Stufe 4 „Ohne Grenzen“ freischalten",
        hint: "Stufe 4 enthält nur deine eigenen Karten – mitgelieferte Karten gehen nie darüber hinaus. Ohne eigene Karten der Stufe 4 bleibt sie leer.",
        checked: store.get("stufe4", false) === true,
        onChange: (an) => {
          const ok = speichere("stufe4", an);
          if (!ok) render();
          return ok;
        },
      })),
    );
  }

  function pinSheet() {
    let h = null;
    const form = el("form", "form-sheet");
    form.noValidate = true;
    const feld = (label) => {
      const f = el("label", "field");
      f.append(el("span", "label", label));
      const inp = el("input", "input pin-input");
      inp.type = "password";
      inp.inputMode = "numeric";
      inp.autocomplete = "off";
      inp.maxLength = 4;
      inp.pattern = "[0-9]*";
      f.append(inp);
      return [f, inp];
    };
    const [f1, neu] = feld("Neue PIN (4 Ziffern)");
    const [f2, wdh] = feld("PIN wiederholen");
    const fehler = el("p", "form-error");
    fehler.setAttribute("role", "alert");
    const ok = button("PIN speichern", () => {}, "btn btn--primary");
    ok.type = "submit";
    const reihe = el("div", "form-sheet__actions");
    reihe.append(button("Abbrechen", () => h.close(), "btn"), ok);
    form.append(el("p", "hint", "Eine 4-stellige PIN verdeckt die App beim Start. Sie ist nur ein Sichtschutz: Es gibt keine Verschlüsselung und keine Sperre nach Fehlversuchen. Wer das Gerät kennt, kann Daten trotzdem auslesen."), f1, f2, fehler, reihe);
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const f = pruefeNeuePin(neu.value, wdh.value);
      if (f) { fehler.textContent = f; return; }
      if (!speichere("pin", neu.value)) { fehler.textContent = SPEICHER_HINWEIS; return; }
      pinInfo = "PIN gespeichert. Sie wird ab dem nächsten Start abgefragt.";
      h.close();
      render();
    });
    h = sheet({ title: pinGesetzt() ? "PIN ändern" : "PIN festlegen", content: form });
  }

  function privatGruppe() {
    const pinZeile = zeile();
    pinZeile.classList.add("set-row--block");
    const text = el("div", "set-row__text");
    text.append(el("span", "set-row__label", "PIN"), el("span", "hint", pinGesetzt() ? "Die App ist beim Start durch eine PIN verdeckt." : "Keine PIN gesetzt. Eine PIN verdeckt die App beim Start (nur Sichtschutz)."));
    if (pinInfo) {
      const i = el("p", "set-info", pinInfo);
      i.setAttribute("role", "status");
      text.append(i);
    }
    const knoepfe = el("div", "set-row__buttons");
    if (pinGesetzt()) {
      knoepfe.append(
        button("PIN ändern", () => { pinInfo = ""; pinSheet(); }, "btn"),
        button("PIN entfernen", () => {
          store.remove("pin");
          pinInfo = store.get("pin", null) === null ? "PIN entfernt." : SPEICHER_HINWEIS;
          render();
        }, "btn"),
      );
    } else {
      knoepfe.append(button("PIN festlegen", () => { pinInfo = ""; pinSheet(); }, "btn"));
    }
    pinZeile.append(text, knoepfe);

    const alter = zeile();
    alter.classList.add("set-row--block");
    const at = el("div", "set-row__text");
    at.append(el("span", "set-row__label", "Altersbestätigung"), el("span", "hint", "Die App fragt beim nächsten Start wieder, ob alle mindestens 18 sind."));
    const ak = el("div", "set-row__buttons");
    ak.append(button("Altersbestätigung zurücksetzen", async () => {
      const ja = await bestaetige({ titel: "Altersbestätigung zurücksetzen?", text: "Du siehst danach sofort wieder die Abfrage.", ja: "Ja, zurücksetzen" });
      if (!ja) return;
      store.remove(AGE_KEY);
      go("age-gate");
    }, "btn"));
    alter.append(at, ak);
    return gruppe("Privatsphäre", pinZeile, alter);
  }

  function datenGruppe() {
    const link = (symbol, label, ziel) => {
      const b = el("button", "set-row set-link");
      b.type = "button";
      b.append(icon(symbol, { size: 22 }), el("span", "set-row__label", label), icon("chevron-right", { size: 20 }));
      b.addEventListener("click", () => go(ziel));
      return b;
    };
    return gruppe("Daten", link("save", "Spielstände und Backup", "spielstaende"), link("cards", "Eigene Karten", "eigene-karten"));
  }

  function ueberGruppe() {
    const z = zeile(el("span", "set-row__label", "Spieleabend"), el("span", "set-version", `Version ${VERSION}`));
    z.classList.add("set-row--split");
    return gruppe("Über", z);
  }

  function render() {
    const scroll = s.scrollTop;
    s.replaceChildren();
    if (!persistent || speicherFehler) {
      const w = el("p", "hint--box hint--warn", `${SPEICHER_HINWEIS}. Einstellungen gelten dann nur, bis die Seite neu geladen wird.`);
      w.setAttribute("role", "alert");
      s.append(w);
    }
    s.append(farbGruppe(), spielGruppe(), privatGruppe(), datenGruppe(), ueberGruppe());
    s.scrollTop = scroll;
  }
  render();
});
