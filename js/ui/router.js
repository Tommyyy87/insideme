// Minimaler Bildschirm-Router ohne Neuladen.
const screens = new Map();
let root = null;
let current = null;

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

/** Wechselt den Bildschirm mit kurzer Überblendung. Unbekannte Namen zeigen „Kommt bald“. */
export function go(name, params = {}) {
  if (!root) throw new Error("Router nicht initialisiert");
  current = name;
  root.replaceChildren();
  const render = screens.get(name);
  if (render) render(root, params);
  else placeholder(root, name);
  // Animation neu starten
  root.classList.remove("screen-enter");
  void root.offsetWidth;
  root.classList.add("screen-enter");
  window.scrollTo(0, 0);
}
