// Spielstände und Backup: benannte Spielstände verwalten, Komplett-Backup erstellen und wiederherstellen.
import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { icon } from "../icons.js";
import { screen, sheet } from "../layout.js";
import { store, persistent } from "../store.js";
import { bestaetige } from "../bestaetigen.js";
import { applyTheme, setMotion } from "../theme.js";
import { DEFAULT_THEME_ID } from "../../core/themes.js";
import { listSaves, renameSave, deleteSave, formatZeit } from "../../core/saves.js";
import { createBackup, backupFilename, parseBackup, applyBackup, markBackupDone } from "../../core/backup.js";
import { speichereDatei, leseDatei } from "../datei.js";
import { setzeSpielFort } from "../resume.js";
import { SPEICHER_HINWEIS } from "../play-common.js";

const SPIEL_SYMBOL = { "ich-hab-noch-nie": "sparkle" };

registerScreen("spielstaende", (root) => {
  const ui = screen({ title: "Spielstände", back: () => go("home") });
  ui.root.classList.add("sv-screen");
  ui.body.classList.add("app-body--col");
  root.append(ui.root);
  const s = ui.body;
  let status = null; // { text, fehler }

  const meldung = (text, fehler = false) => {
    status = { text, fehler };
    render();
    s.scrollTop = 0; // Meldung steht oben
  };

  function symbolKnopf(name, label, onClick) {
    const b = el("button", "btn btn--ghost btn--icon");
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.append(icon(name, { size: 22 }));
    b.addEventListener("click", onClick);
    return b;
  }

  function umbenennen(e) {
    let h = null;
    const form = el("form", "form-sheet");
    form.noValidate = true;
    const input = el("input", "input");
    input.type = "text";
    input.maxLength = 60;
    input.value = e.name;
    input.autocomplete = "off";
    input.setAttribute("aria-label", "Neuer Name");
    const f = el("label", "field");
    f.append(el("span", "label", "Neuer Name"), input);
    const ok = button("Speichern", () => {}, "btn btn--primary");
    ok.type = "submit";
    const reihe = el("div", "form-sheet__actions");
    reihe.append(button("Abbrechen", () => h.close(), "btn"), ok);
    form.append(f, reihe);
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const wert = input.value;
      h.close();
      if (renameSave(store, e.id, wert)) meldung("Umbenannt.");
      else meldung("Der Name darf nicht leer sein oder Speichern ist nicht möglich.", true);
    });
    h = sheet({ title: "Spielstand umbenennen", content: form, autofocus: false });
    input.focus({ preventScroll: true });
    input.select();
  }

  function spielstandZeile(e) {
    const li = el("li", "list-row item-card sv-item");
    const kopf = el("div", "item-card__main sv-main");
    const disc = el("span", "icon-disc icon-disc--quiet");
    disc.append(icon(SPIEL_SYMBOL[e.spielId] ?? "cards", { size: 22 }));
    const text = el("div", "sv-text");
    text.append(el("p", "sv-name", e.name), el("p", "hint", `${e.spielName} · ${formatZeit(e.zeit)}`));
    if (e.spielerNamen?.length) text.append(el("p", "hint sv-players", e.spielerNamen.join(", ")));
    kopf.append(disc, text);
    const laden = el("button", "btn sv-load");
    laden.type = "button";
    laden.append(icon("play", { size: 18 }), el("span", "", "Laden"));
    laden.addEventListener("click", async () => {
      laden.disabled = true;
      try {
        if (!(await setzeSpielFort(e, { alsLaufend: true }))) laden.disabled = false;
      } catch (err) {
        laden.disabled = false;
        meldung(err.message, true);
      }
    });
    const aktionen = el("div", "item-card__actions");
    aktionen.append(
      laden,
      symbolKnopf("edit", `Spielstand „${e.name}“ umbenennen`, () => umbenennen(e)),
      symbolKnopf("trash", `Spielstand „${e.name}“ löschen`, async () => {
        if (!(await bestaetige({ titel: `„${e.name}“ löschen?`, text: "Der Spielstand wird endgültig gelöscht.", ja: "Ja, löschen" }))) return;
        if (deleteSave(store, e.id)) meldung("Spielstand gelöscht.");
        else meldung(SPEICHER_HINWEIS, true);
      }),
    );
    li.append(kopf, aktionen);
    return li;
  }

  async function backupErstellen() {
    const jetzt = new Date();
    const text = JSON.stringify(createBackup(store, jetzt), null, 2);
    // Kein await vor speichereDatei: Teilen braucht die Nutzeraktion des Klicks.
    const r = await speichereDatei(backupFilename(jetzt), text);
    if (r === "abgebrochen") return meldung("Backup abgebrochen.");
    if (r === "fehler") return meldung("Das Backup konnte nicht erstellt werden. Bitte noch einmal versuchen.", true);
    markBackupDone(store, jetzt);
    meldung(r === "geteilt" ? "Backup geteilt." : `Backup „${backupFilename(jetzt)}“ wurde heruntergeladen.`);
  }

  async function dateiGewaehlt(input) {
    const datei = input.files?.[0];
    input.value = ""; // dieselbe Datei darf erneut gewählt werden
    if (!datei) return;
    let text;
    try {
      text = await leseDatei(datei);
    } catch {
      return meldung("Die Datei konnte nicht gelesen werden. Es wurde nichts verändert.", true);
    }
    const r = parseBackup(text);
    if (!r.ok) return meldung(`${r.fehler} Es wurde nichts verändert.`, true);
    status = null;
    render();
    vorschauSheet(r);
  }

  function einspielen(vorschau, modus) {
    const r = applyBackup(store, vorschau.backup, modus);
    if (!r.ok) return meldung(`${r.fehler}`, true);
    applyTheme(store.get("theme", DEFAULT_THEME_ID));
    setMotion(store.get("animationen", true) !== false);
    meldung(modus === "ersetzen" ? "Backup wiederhergestellt: alle Daten wurden ersetzt." : "Backup zusammengeführt: vorhandene Daten bleiben erhalten.");
  }

  function vorschauSheet(vorschau) {
    const v = vorschau.vorschau;
    let h = null;
    const box = el("div", "form-sheet");
    const info = el("div", "glass cc-pack");
    info.append(
      el("strong", "", `Backup vom ${formatZeit(vorschau.backup.erstellt) || "unbekanntem Datum"}`),
      el("span", "", `${v.spieler} Spieler · ${v.karten} eigene Karten · ${v.spielstaende} Spielstände`),
    );
    box.append(info, el("p", "hint", "Zusammenführen behält vorhandene Daten und ergänzt sie; bei gleicher Kennung gilt das Backup."));
    const merge = button("Zusammenführen", () => { h.close(); einspielen(vorschau, "zusammenfuehren"); }, "btn btn--primary");
    const ersetzen = button("Alles ersetzen", async () => {
      const ja = await bestaetige({
        titel: "Alles ersetzen?",
        text: "Alles ersetzen überschreibt Spieler, Gruppen, Einstellungen, eigene Karten, Titel und Spielstände auf diesem Gerät. Erstelle vorher ein Backup, wenn du den jetzigen Stand behalten willst.",
        ja: "Ja, alles ersetzen",
      });
      if (!ja) return;
      h.close();
      einspielen(vorschau, "ersetzen");
    }, "btn btn--danger");
    const reihe = el("div", "form-sheet__actions form-sheet__actions--stack");
    reihe.append(merge, ersetzen, button("Abbrechen", () => h.close(), "btn btn--ghost"));
    box.append(reihe);
    h = sheet({ title: "Backup wiederherstellen", content: box, autofocus: false });
  }

  function backupKarte() {
    const p = el("section", "glass backup-card");
    const kopf = el("div", "info-card__head");
    const disc = el("span", "icon-disc icon-disc--quiet");
    disc.append(icon("save", { size: 22 }));
    const t = el("div", "info-card__text");
    const letztes = store.get("letztesBackup", null);
    t.append(
      el("h2", "info-card__title", "Backup"),
      el("p", "hint", `Sichert Spieler, Gruppen, Einstellungen, eigene Karten, eigene Titel und alle Spielstände in einer Datei. Letztes Backup: ${letztes ? formatZeit(letztes) : "noch nie"}.`),
    );
    kopf.append(disc, t);
    const erstellen = el("button", "btn btn--primary");
    erstellen.type = "button";
    erstellen.append(icon("download", { size: 20 }), el("span", "", "Backup erstellen"));
    erstellen.addEventListener("click", backupErstellen);

    const wahl = el("label", "btn file-pick");
    wahl.append(icon("upload", { size: 20 }), el("span", "", "Backup wiederherstellen"));
    const input = el("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.setAttribute("aria-label", "Backup-Datei auswählen");
    input.addEventListener("change", () => dateiGewaehlt(input));
    wahl.append(input);
    const reihe = el("div", "backup-card__actions");
    reihe.append(erstellen, wahl);
    p.append(kopf, reihe);
    return p;
  }

  function render() {
    s.replaceChildren();
    if (!persistent) {
      const w = el("p", "hint--box hint--warn", SPEICHER_HINWEIS);
      w.setAttribute("role", "alert");
      s.append(w);
    }
    if (status) {
      const m = el("p", `hint--box sv-status${status.fehler ? " hint--warn" : ""}`, status.text);
      m.setAttribute("role", status.fehler ? "alert" : "status");
      s.append(m);
    }
    const liste = listSaves(store);
    if (!liste.length) {
      const leer = el("div", "glass empty-card");
      const disc = el("span", "icon-disc icon-disc--quiet icon-disc--lg");
      disc.append(icon("save", { size: 28 }));
      leer.append(disc, el("p", "empty-card__text", "Noch keine Spielstände. Im Zwischenstand kannst du ein laufendes Spiel mit „Spielstand speichern“ sichern."));
      s.append(leer);
    } else {
      const ul = el("ul", "list sv-list");
      for (const e of liste) ul.append(spielstandZeile(e));
      s.append(ul);
    }
    s.append(backupKarte());
  }

  render();
});
