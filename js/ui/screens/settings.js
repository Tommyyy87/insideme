// Einstellungen: Farbschema, Animationen, Stufe 4, PIN, Altersbestätigung, Speicher-Hinweis, Version.
import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { store, persistent } from "../store.js";
import { applyTheme, setMotion } from "../theme.js";
import { THEMES, DEFAULT_THEME_ID } from "../../core/themes.js";
import { pruefeNeuePin } from "../../core/pin.js";
import { pinGesetzt } from "./pin-lock.js";
import { AGE_KEY } from "./age-gate.js";
import { SPEICHER_HINWEIS } from "../play-common.js";
import { VERSION } from "../../version.js";

/** Schalter (role="switch"); onChange(neuerWert) → false, wenn Speichern scheiterte (Schalter springt zurück). */
function schalter(label, erklaerung, wert, onChange) {
  const box = el("div", "set-switch");
  const text = el("div", "set-switch-text");
  const id = `sw-${Math.random().toString(36).slice(2, 8)}`;
  const l = el("span", "set-label", label);
  l.id = id;
  text.append(l, el("span", "muted small", erklaerung));
  const b = el("button", "switch");
  b.type = "button";
  b.setAttribute("role", "switch");
  b.setAttribute("aria-labelledby", id);
  const setze = (v) => {
    b.setAttribute("aria-checked", String(v));
    b.dataset.an = v ? "1" : "0";
    b.replaceChildren(el("span", "switch-state", v ? "An" : "Aus"), el("span", "switch-knob"));
  };
  setze(wert);
  b.addEventListener("click", () => {
    const neu = b.getAttribute("aria-checked") !== "true";
    setze(neu);
    if (onChange(neu) === false) setze(!neu);
  });
  box.append(text, b);
  return box;
}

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
  b.append(vorschau, el("span", "theme-name", theme.name));
  b.addEventListener("click", () => onWahl(theme.id));
  return b;
}

registerScreen("einstellungen", (root) => {
  const s = el("section", "screen settings-screen");
  root.append(s);
  let pinModus = null; // null | "neu" (festlegen oder ändern)
  let pinFehler = "";
  let pinInfo = "";
  let altersFrage = false;
  let speicherFehler = false;

  const speichere = (key, wert) => {
    const ok = store.set(key, wert);
    speicherFehler = !ok;
    return ok;
  };

  function farbPanel() {
    const p = el("div", "panel panel--form set-panel");
    p.append(el("h2", "", "Farbschema"), el("p", "muted", "Antippen schaltet sofort um. Die Vorschau zeigt Hintergrund (60 %), Flächen (30 %) und Akzent (10 %)."));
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
    p.append(raster);
    return p;
  }

  function spielPanel() {
    const p = el("div", "panel panel--form set-panel");
    p.append(
      el("h2", "", "Spiel"),
      schalter("Animationen", "Karten gleiten und drehen sich, Zähler ploppen, Konfetti. Aus = nur Farbwechsel. Die „Bewegung reduzieren“-Einstellung des iPads gilt immer.", store.get("animationen", true) !== false, (an) => {
        setMotion(an);
        const ok = speichere("animationen", an);
        if (!ok) render();
        return ok;
      }),
      schalter("Stufe 4 „Ohne Grenzen“ freischalten", "Stufe 4 enthält nur deine eigenen Karten – mitgelieferte Karten gehen nie darüber hinaus. Ohne eigene Karten der Stufe 4 bleibt sie leer.", store.get("stufe4", false) === true, (an) => {
        const ok = speichere("stufe4", an);
        if (!ok) render();
        return ok;
      }),
    );
    return p;
  }

  function pinPanel() {
    const p = el("div", "panel panel--form set-panel");
    p.append(el("h2", "", "PIN"));
    p.append(el("p", "muted", "Eine 4-stellige PIN verdeckt die App beim Start. Sie ist nur ein Sichtschutz: Es gibt keine Verschlüsselung und keine Sperre nach Fehlversuchen. Wer das Gerät kennt, kann Daten trotzdem auslesen."));
    if (pinInfo) {
      const i = el("p", "set-info", pinInfo);
      i.setAttribute("role", "status");
      p.append(i);
    }
    if (pinModus === "neu") {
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
      const speichern = () => {
        const fehler = pruefeNeuePin(neu.value, wdh.value);
        if (fehler) { pinFehler = fehler; return render(); }
        if (!speichere("pin", neu.value)) { pinFehler = SPEICHER_HINWEIS; return render(); }
        pinModus = null; pinFehler = ""; pinInfo = "PIN gespeichert. Sie wird ab dem nächsten Start abgefragt.";
        render();
      };
      wdh.addEventListener("keydown", (ev) => { if (ev.key === "Enter") speichern(); });
      p.append(f1, f2);
      if (pinFehler) {
        const f = el("p", "form-error", pinFehler);
        f.setAttribute("role", "alert");
        p.append(f);
      }
      const zeile = el("div", "row");
      zeile.append(button("Abbrechen", () => { pinModus = null; pinFehler = ""; render(); }, "btn"), button("PIN speichern", speichern, "btn primary"));
      p.append(zeile);
      queueMicrotask(() => neu.focus());
      return p;
    }
    const zeile = el("div", "row");
    if (pinGesetzt()) {
      zeile.append(
        button("PIN ändern", () => { pinModus = "neu"; pinInfo = ""; render(); }, "btn"),
        button("PIN entfernen", () => {
          store.remove("pin");
          pinInfo = store.get("pin", null) === null ? "PIN entfernt." : SPEICHER_HINWEIS;
          render();
        }, "btn"),
      );
    } else {
      zeile.append(button("PIN festlegen", () => { pinModus = "neu"; pinInfo = ""; render(); }, "btn primary"));
    }
    p.append(zeile);
    return p;
  }

  function altersPanel() {
    const p = el("div", "panel panel--form set-panel");
    p.append(el("h2", "", "Altersbestätigung"));
    if (!altersFrage) {
      p.append(el("p", "muted", "Die App fragt beim nächsten Start wieder, ob alle mindestens 18 sind."), button("Altersbestätigung zurücksetzen", () => { altersFrage = true; render(); }, "btn"));
      return p;
    }
    p.append(el("p", "", "Altersbestätigung wirklich zurücksetzen? Du siehst danach sofort wieder die Abfrage."));
    const zeile = el("div", "row");
    zeile.append(
      button("Abbrechen", () => { altersFrage = false; render(); }, "btn"),
      button("Ja, zurücksetzen", () => { store.remove(AGE_KEY); go("age-gate"); }, "btn primary"),
    );
    p.append(zeile);
    return p;
  }

  function render() {
    s.replaceChildren();
    s.append(el("h1", "title", "Einstellungen"));
    if (!persistent || speicherFehler) {
      const w = el("p", "hint-bar warn", `${SPEICHER_HINWEIS}. Einstellungen gelten dann nur, bis die Seite neu geladen wird.`);
      w.setAttribute("role", "alert");
      s.append(w);
    }
    s.append(farbPanel(), spielPanel(), pinPanel(), altersPanel());
    s.append(el("p", "muted small set-version", `Spieleabend · Version ${VERSION}`));
    s.append(button("Zurück", () => go("home"), "btn primary big"));
  }
  render();
});
