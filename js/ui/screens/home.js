import { registerScreen, go } from "../router.js";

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

registerScreen("home", (root) => {
  const s = document.createElement("section");
  s.className = "screen";
  s.innerHTML = `<h1 class="title">Spieleabend</h1>
    <div class="tiles games"></div>
    <div class="tiles more"></div>`;
  const games = s.querySelector(".games");
  const more = s.querySelector(".more");
  more.append(
    tile("Eigene Karten", () => go("eigene-karten")),
    tile("Spielstände", () => go("spielstaende")),
    tile("Einstellungen", () => go("einstellungen")),
  );
  root.append(s);

  loadGames()
    .then((list) => {
      list.forEach((g, i) => {
        const t = tile(g.titel, () => go("spieler", { spiel: g.id }), "primary game");
        t.style.setProperty("--i", i);
        games.append(t);
      });
    })
    .catch(() => {
      games.textContent = "Spiele konnten nicht geladen werden.";
    });
});
