// Minimaler Bildschirm-Router ohne Neuladen.
import { schliesseAlleSheets } from "./layout.js";
const screens = new Map();
let root = null;
let current = null;
let cleanup = null;

export function registerScreen(name, render) {
  screens.set(name, render);
}

export function mountRouter(el) {
  root = el;
}

export function currentScreen() {
  return current;
}

function placeholder(el, name) {
  const wrap = document.createElement("section");
  wrap.className = "screen center";
  wrap.innerHTML = `<h1>Kommt bald</h1><p class="muted"></p><button class="btn primary" type="button">Zurück zum Start</button>`;
  wrap.querySelector("p").textContent = `„${name}“ ist noch nicht verfügbar.`;
  wrap.querySelector("button").addEventListener("click", () => go("home"));
  el.append(wrap);
}

function errorPanel(el, err) {
  console.error(err);
  const wrap = document.createElement("section");
  wrap.className = "screen center";
  wrap.innerHTML = `<h1>Hoppla, da ist etwas schiefgelaufen</h1><p class="muted"></p><button class="btn primary" type="button">Zur Startseite</button>`;
  wrap.querySelector("p").textContent = String(err?.message ?? err);
  wrap.querySelector("button").addEventListener("click", () => go("home"));
  el.replaceChildren(wrap);
}

/**
 * Wechselt den Bildschirm mit kurzer Überblendung. Unbekannte Namen zeigen „Kommt bald“.
 * Gibt render eine Funktion zurück, wird sie vor dem nächsten Bildschirm aufgerufen (Aufräumen).
 * Wirft render, erscheint eine Fehlerseite mit „Zur Startseite“.
 */
export function go(name, params = {}) {
  if (!root) throw new Error("Router nicht initialisiert");
  if (cleanup) {
    const fn = cleanup;
    cleanup = null;
    try {
      fn();
    } catch (err) {
      console.error(err);
    }
  }
  try {
    schliesseAlleSheets(); // offene Sheets nie in den nächsten Bildschirm mitnehmen (#app bliebe sonst inert)
  } catch (err) {
    console.error(err);
  }
  current = name;
  root.replaceChildren();
  const render = screens.get(name);
  try {
    if (render) {
      const result = render(root, params);
      if (typeof result === "function") cleanup = result;
    } else placeholder(root, name);
  } catch (err) {
    errorPanel(root, err);
  }
  // Animation neu starten
  root.classList.remove("screen-enter");
  void root.offsetWidth;
  root.classList.add("screen-enter");
  window.scrollTo(0, 0);
}
