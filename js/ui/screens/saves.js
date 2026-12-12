// Spielstände und Backup: benannte Spielstände verwalten, Komplett-Backup erstellen und wiederherstellen.
import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { store, persistent } from "../store.js";
import { applyTheme, setMotion } from "../theme.js";
import { DEFAULT_THEME_ID } from "../../core/themes.js";
import { listSaves, renameSave, deleteSave, formatZeit } from "../../core/saves.js";
import { createBackup, backupFilename, parseBackup, applyBackup, markBackupDone } from "../../core/backup.js";
import { speichereDatei, leseDatei } from "../datei.js";
import { setzeSpielFort } from "../resume.js";
import { SPEICHER_HINWEIS } from "../play-common.js";

registerScreen("spielstaende", (root) => {
  const s = el("section", "screen sv-screen");
  root.append(s);
  let status = null; // { text, fehler }
  let vorschau = null; // { backup, vorschau } nach dem Auswählen einer Backup-Datei
  let umbenennenId = null;
  let loeschenId = null;
  let ersetzenFrage = false;

  const meldung = (text, fehler = false) => {
    status = { text, fehler };
    render();
    window.scrollTo(0, 0); // Meldung steht oben
  };

  function spielstandZeile(e) {
    const li = el("li", "sv-item");
    if (loeschenId === e.id) {
      li.classList.add("confirm");
      li.append(
        el("span", "cc-main", `„${e.name}“ löschen?`),
        button("Abbrechen", () => { loeschenId = null; render(); }, "btn mini-text"),
        button("Ja, löschen", () => {
          loeschenId = null;
          if (deleteSave(store, e.id)) meldung("Spielstand gelöscht.");
          else meldung(SPEICHER_HINWEIS, true);
        }, "btn mini-text primary"),
      );
      return li;
    }
    if (umbenennenId === e.id) {
      const input = el("input", "input");
      input.type = "text";
      input.maxLength = 60;
      input.value = e.name;
      input.setAttribute("aria-label", "Neuer Name");
      const ok = () => {
        umbenennenId = null;
        if (renameSave(store, e.id, input.value)) meldung("Umbenannt.");
        else meldung("Der Name darf nicht leer sein oder Speichern ist nicht möglich.", true);
      };
      input.addEventListener("keydown", (ev) => { if (ev.key === "Enter") ok(); });
      li.append(input, button("Abbrechen", () => { umbenennenId = null; render(); }, "btn mini-text"), button("Speichern", ok, "btn mini-text primary"));
      queueMicrotask(() => { input.focus(); input.select(); });
      return li;
    }
    const text = el("div", "cc-text");
    text.append(
      el("span", "cc-main", e.name),
      el("span", "muted small", `${e.spielName} · ${formatZeit(e.zeit)}`),
      el("span", "muted small", e.spielerNamen.join(", ")),
    );
    const laden = button("Laden", async () => {
      laden.disabled = true;
      try {
        if (!(await setzeSpielFort(e, { alsLaufend: true }))) laden.disabled = false;
      } catch (err) {
        laden.disabled = false;
        meldung(err.message, true);
      }
    }, "btn mini-text primary");
    li.append(
      text,
      laden,
      button("Umbenennen", () => { umbenennenId = e.id; render(); }, "btn mini-text"),
      button("Löschen", () => { loeschenId = e.id; render(); }, "btn mini-text"),
    );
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
    ersetzenFrage = false;
    let text;
    try {
      text = await leseDatei(datei);
    } catch {
      vorschau = null;
      return meldung("Die Datei konnte nicht gelesen werden. Es wurde nichts verändert.", true);
    }
    const r = parseBackup(text);
    if (!r.ok) {
      vorschau = null;
      return meldung(`${r.fehler} Es wurde nichts verändert.`, true);
    }
    status = null;
    vorschau = r;
    render();
  }

  function einspielen(modus) {
    const r = applyBackup(store, vorschau.backup, modus);
    vorschau = null;
    ersetzenFrage = false;
    if (!r.ok) return meldung(`${r.fehler}`, true);
    applyTheme(store.get("theme", DEFAULT_THEME_ID));
    setMotion(store.get("animationen", true) !== false);
    meldung(modus === "ersetzen" ? "Backup wiederhergestellt: alle Daten wurden ersetzt." : "Backup zusammengeführt: vorhandene Daten bleiben erhalten.");
  }

  function backupPanel() {
    const p = el("div", "panel panel--form sv-panel");
    p.append(el("h2", "", "Backup"));
    const letztes = store.get("letztesBackup", null);
    p.append(el("p", "muted", `Sichert Spieler, Gruppen, Einstellungen, eigene Karten, eigene Titel und alle Spielstände in einer Datei. Letztes Backup: ${letztes ? formatZeit(letztes) : "noch nie"}.`));
    p.append(button("Backup erstellen", backupErstellen, "btn primary big"));

    const wahl = el("label", "btn file-pick");
    wahl.append(document.createTextNode("Backup wiederherstellen"));
    const input = el("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.setAttribute("aria-label", "Backup-Datei auswählen");
    input.addEventListener("change", () => dateiGewaehlt(input));
    wahl.append(input);
    p.append(wahl);

    if (vorschau) {
      const v = vorschau.vorschau;
      const box = el("div", "panel sv-preview");
      box.append(
        el("strong", "", `Backup vom ${formatZeit(vorschau.backup.erstellt) || "unbekanntem Datum"}`),
        el("span", "", `${v.spieler} Spieler · ${v.karten} eigene Karten · ${v.spielstaende} Spielstände`),
      );
      const row = el("div", "row");
      if (ersetzenFrage) {
        box.append(el("span", "form-error", "Alles ersetzen überschreibt Spieler, Gruppen, Einstellungen, eigene Karten, Titel und Spielstände auf diesem Gerät. Erstelle vorher ein Backup, wenn du den jetzigen Stand behalten willst."));
        row.append(button("Abbrechen", () => { ersetzenFrage = false; render(); }, "btn"), button("Ja, alles ersetzen", () => einspielen("ersetzen"), "btn primary"));
      } else {
        row.append(
          button("Zusammenführen", () => einspielen("zusammenfuehren"), "btn primary"),
          button("Alles ersetzen", () => { ersetzenFrage = true; render(); }, "btn"),
          button("Abbrechen", () => { vorschau = null; render(); }, "btn"),
        );
        box.append(el("span", "muted small", "Zusammenführen behält vorhandene Daten und ergänzt sie; bei gleicher Kennung gilt das Backup."));
      }
      box.append(row);
      p.append(box);
    }
    return p;
  }

  function render() {
    s.replaceChildren();
    const top = el("div", "row cc-top");
    top.append(button("Zurück", () => go("home")), el("h1", "", "Spielstände"));
    s.append(top);
    if (!persistent) {
      const w = el("p", "hint-bar", SPEICHER_HINWEIS);
      w.setAttribute("role", "alert");
      s.append(w);
    }
    if (status) {
      const m = el("p", status.fehler ? "hint-bar form-error sv-status" : "hint-bar sv-status", status.text);
      m.setAttribute("role", status.fehler ? "alert" : "status");
      s.append(m);
    }

    const panel = el("div", "panel panel--form sv-panel");
    const liste = listSaves(store);
    if (!liste.length) panel.append(el("p", "muted", "Noch keine Spielstände. Im Zwischenstand kannst du ein laufendes Spiel mit „Spielstand speichern“ sichern."));
    else {
      const ul = el("ul", "cc-list");
      for (const e of liste) ul.append(spielstandZeile(e));
      panel.append(ul);
    }
    s.append(panel, backupPanel());
  }

  render();
});
