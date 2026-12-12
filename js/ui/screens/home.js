import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { store } from "../store.js";
import { loadAutosave, clearAutosave, formatZeit, spielTitel } from "../../core/saves.js";
import { needsReminder } from "../../core/backup.js";
import { setzeSpielFort } from "../resume.js";
import { icon } from "../icons.js";
import { screen } from "../layout.js";

let erinnerungAus = false; // „Später“ gilt bis zum Neuladen der App

let gamesCache = null;

async function loadGames() {
  if (!gamesCache) {
    const res = await fetch("./data/games.json");
    if (!res.ok) throw new Error("games.json nicht ladbar");
    gamesCache = await res.json();
  }
  return gamesCache;
}

/** Runde Symbolfläche (Akzent) – der einzige Akzent-Fleck auf Karten. */
function badgeKreis(name, extra = "") { // extra: "icon-disc--quiet" = Glas statt Akzent
  const k = el("span", `icon-disc ${extra}`.trim());
  k.append(icon(name, { size: 26 }));
  return k;
}

/** Kompakte Kachel (Symbol über Beschriftung). */
function tile(label, symbol, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "glass mini-tile";
  b.append(icon(symbol, { size: 24 }), el("span", "mini-tile__label", label));
  b.addEventListener("click", onClick);
  return b;
}

const SPIEL_INFO = {
  "wahrheit-oder-pflicht": { symbol: "cards", text: "Reihum Fragen und Aufgaben" },
  "ich-hab-noch-nie": { symbol: "sparkle", text: "Wer hat\u2019s schon getan?" },
};

/** Spielkarte: Glas mit Akzent-Schleier, Symbol im Akzentkreis, Titel, Kurzbeschreibung. */
function spielKarte(g, index) {
  const info = SPIEL_INFO[g.id] ?? { symbol: "play", text: g.beschreibung ?? "" };
  const b = document.createElement("button");
  b.type = "button";
  b.className = "glass start-game";
  b.style.setProperty("--i", index);
  const text = el("span", "start-game__text");
  text.append(el("span", "start-game__title", g.titel));
  if (info.text) text.append(el("span", "start-game__desc", info.text));
  const pfeil = icon("chevron-right", { size: 22 });
  pfeil.classList.add("start-game__arrow");
  b.append(badgeKreis(info.symbol, "icon-disc--lg"), text, pfeil);
  b.addEventListener("click", () => go("spieler", { spiel: g.id }));
  return b;
}

/** Höchstens zwei Namen, der Rest als „+N“. */
function namenKurz(namen) {
  return namen.length <= 3 ? namen.join(", ") : `${namen.slice(0, 2).join(", ")} +${namen.length - 2}`;
}

/** Karte „Spiel vom … fortsetzen?“ mit Fortsetzen / Verwerfen (Verwerfen fragt nach). */
function resumeBanner(snapshot) {
  const box = el("div", "glass info-card resume-banner");
  const zeigeFrage = (fehler = "") => {
    box.replaceChildren();
    const kopf = el("div", "info-card__head");
    const text = el("div", "info-card__text");
    text.append(el("strong", "info-card__title", `Spiel vom ${formatZeit(snapshot.zeit)} fortsetzen?`), el("span", "hint", `${spielTitel(snapshot.spielId)} \u00b7 ${namenKurz(snapshot.gameState.session.spieler.map((p) => p.name))}`));
    if (fehler) {
      const f = el("span", "form-error", fehler);
      f.setAttribute("role", "alert");
      text.append(f);
    }
    kopf.append(badgeKreis("play", "icon-disc--quiet"), text);
    const actions = el("div", "info-card__actions");
    const weiter = button("Fortsetzen", async () => {
      weiter.disabled = true;
      try {
        await setzeSpielFort(snapshot);
      } catch (err) {
        weiter.disabled = false;
        zeigeFrage(err.message);
      }
    }, "btn btn--primary");
    actions.append(weiter, button("Verwerfen", zeigeBestaetigung, "btn"));
    box.append(kopf, actions);
  };
  const zeigeBestaetigung = () => {
    box.replaceChildren();
    const kopf = el("div", "info-card__head");
    const text = el("div", "info-card__text");
    text.append(el("strong", "info-card__title", "Spiel wirklich verwerfen?"), el("span", "hint", "Der Stand dieses Spiels ist danach weg. Spielstände und Spieler bleiben erhalten."));
    kopf.append(badgeKreis("trash", "icon-disc--quiet"), text);
    const actions = el("div", "info-card__actions");
    actions.append(
      button("Abbrechen", () => zeigeFrage(), "btn"),
      button("Ja, verwerfen", () => { clearAutosave(store); box.remove(); }, "btn btn--primary"),
    );
    box.append(kopf, actions);
  };
  zeigeFrage();
  return box;
}

/** Erinnerung an das Backup (letztes Backup > 14 Tage her und seitdem Änderungen). */
function backupBanner() {
  const letztes = store.get("letztesBackup", null);
  const box = el("div", "glass info-card backup-banner");
  const kopf = el("div", "info-card__head");
  const text = el("div", "info-card__text");
  text.append(el("strong", "info-card__title", "Zeit für ein Backup"), el("span", "hint", letztes ? `Das letzte Backup ist vom ${formatZeit(letztes)}. Seitdem hat sich etwas geändert.` : "Es gibt noch kein Backup deiner Spieler, Karten und Spielstände."));
  kopf.append(badgeKreis("download", "icon-disc--quiet"), text);
  const actions = el("div", "info-card__actions");
  actions.append(
    button("Backup erstellen", () => go("spielstaende"), "btn"),
    button("Später", () => { erinnerungAus = true; box.remove(); }, "btn btn--ghost"),
  );
  box.append(kopf, actions);
  return box;
}

registerScreen("home", (root) => {
  const gear = el("button", "btn btn--ghost btn--icon");
  gear.type = "button";
  gear.setAttribute("aria-label", "Einstellungen");
  gear.append(icon("gear"));
  gear.addEventListener("click", () => go("einstellungen"));
  const { root: app, body } = screen({ title: "Spieleabend", actions: [gear] });
  app.classList.add("home-screen");
  const spalte = el("div", "home-col");
  const games = el("div", "start-games");
  const more = el("div", "mini-tiles");
  more.append(
    tile("Eigene Karten", "edit", () => go("eigene-karten")),
    tile("Spielstände", "save", () => go("spielstaende")),
  );
  const laufend = loadAutosave(store);
  if (laufend) spalte.append(resumeBanner(laufend));
  spalte.append(games, more);
  if (!erinnerungAus && needsReminder(store.get("letztesBackup", null), store.get("letzteAenderung", null), new Date())) {
    spalte.append(backupBanner());
  }
  body.append(spalte);
  root.append(app);

  const ladeSpiele = () => {
    games.replaceChildren();
    loadGames()
      .then((list) => {
        if (!games.isConnected) return; // Bildschirm wurde inzwischen gewechselt
        list.forEach((g, i) => games.append(spielKarte(g, i)));
      })
      .catch(() => {
        if (!games.isConnected) return;
        const fehler = el("div", "glass info-card load-error");
        fehler.setAttribute("role", "alert");
        fehler.append(el("p", "info-card__title", "Spiele konnten nicht geladen werden"), button("Erneut versuchen", ladeSpiele, "btn btn--primary"));
        games.replaceChildren(fehler);
      });
  };
  ladeSpiele();
});
