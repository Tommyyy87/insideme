import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { store } from "../store.js";
import { loadAutosave, clearAutosave, formatZeit, spielTitel } from "../../core/saves.js";
import { needsReminder } from "../../core/backup.js";
import { setzeSpielFort } from "../resume.js";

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

function tile(label, onClick, extra = "") {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `tile ${extra}`.trim();
  b.textContent = label;
  b.addEventListener("click", onClick);
  return b;
}

/** Banner „Spiel vom … fortsetzen?“ mit Fortsetzen / Verwerfen (Verwerfen fragt nach). */
function resumeBanner(snapshot) {
  const box = el("div", "panel banner resume-banner");
  const zeigeFrage = (fehler = "") => {
    box.replaceChildren();
    const text = el("div", "banner-text");
    text.append(el("strong", "", `Spiel vom ${formatZeit(snapshot.zeit)} fortsetzen?`), el("span", "muted", `${spielTitel(snapshot.spielId)} · ${snapshot.gameState.session.spieler.map((p) => p.name).join(", ")}`));
    if (fehler) {
      const f = el("span", "form-error", fehler);
      f.setAttribute("role", "alert");
      text.append(f);
    }
    const actions = el("div", "row");
    const weiter = button("Fortsetzen", async () => {
      weiter.disabled = true;
      try {
        await setzeSpielFort(snapshot);
      } catch (err) {
        weiter.disabled = false;
        zeigeFrage(err.message);
      }
    }, "btn primary big");
    actions.append(weiter, button("Verwerfen", zeigeBestaetigung, "btn"));
    box.append(text, actions);
  };
  const zeigeBestaetigung = () => {
    box.replaceChildren();
    const text = el("div", "banner-text");
    text.append(el("strong", "", "Spiel wirklich verwerfen?"), el("span", "muted", "Der Stand dieses Spiels ist danach weg. Spielstände und Spieler bleiben erhalten."));
    const actions = el("div", "row");
    actions.append(
      button("Abbrechen", () => zeigeFrage(), "btn"),
      button("Ja, verwerfen", () => { clearAutosave(store); box.remove(); }, "btn primary"),
    );
    box.append(text, actions);
  };
  zeigeFrage();
  return box;
}

/** Erinnerung an das Backup (letztes Backup > 14 Tage her und seitdem Änderungen). */
function backupBanner() {
  const letztes = store.get("letztesBackup", null);
  const box = el("div", "panel banner backup-banner");
  const text = el("div", "banner-text");
  text.append(el("strong", "", "Zeit für ein Backup"), el("span", "muted", letztes ? `Das letzte Backup ist vom ${formatZeit(letztes)}. Seitdem hat sich etwas geändert.` : "Es gibt noch kein Backup deiner Spieler, Karten und Spielstände."));
  const actions = el("div", "row");
  actions.append(
    button("Backup erstellen", () => go("spielstaende"), "btn primary"),
    button("Später", () => { erinnerungAus = true; box.remove(); }, "btn"),
  );
  box.append(text, actions);
  return box;
}

registerScreen("home", (root) => {
  const s = document.createElement("section");
  s.className = "screen";
  s.innerHTML = `<h1 class="title">Spieleabend</h1>
    <div class="tiles games"></div>
    <div class="tiles more"></div>`;
  const laufend = loadAutosave(store);
  if (laufend) s.querySelector("h1").after(resumeBanner(laufend));
  if (!erinnerungAus && needsReminder(store.get("letztesBackup", null), store.get("letzteAenderung", null), new Date())) {
    s.querySelector(".tiles.more").after(backupBanner());
  }
  const games = s.querySelector(".games");
  const more = s.querySelector(".more");
  more.append(
    tile("Eigene Karten", () => go("eigene-karten")),
    tile("Spielstände", () => go("spielstaende")),
    tile("Einstellungen", () => go("einstellungen")),
  );
  root.append(s);

  const ladeSpiele = () => {
    games.replaceChildren();
    loadGames()
      .then((list) => {
        if (!games.isConnected) return; // Bildschirm wurde inzwischen gewechselt
        list.forEach((g, i) => {
          const t = tile(g.titel, () => go("spieler", { spiel: g.id }), "primary game");
          t.style.setProperty("--i", i);
          games.append(t);
        });
      })
      .catch(() => {
        if (!games.isConnected) return;
        const fehler = el("div", "panel load-error");
        fehler.setAttribute("role", "alert");
        fehler.append(el("p", "", "Spiele konnten nicht geladen werden"), button("Erneut versuchen", ladeSpiele, "btn primary"));
        games.replaceChildren(fehler);
      });
  };
  ladeSpiele();
});
