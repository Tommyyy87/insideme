import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

// Minimale DOM-Attrappen: der Router braucht nur createElement, replaceChildren/append, classList, scrollTo.
function fakeEl() {
  const e = {
    children: [],
    className: "",
    textContent: "",
    listeners: {},
    classList: { remove() {}, add() {} },
    offsetWidth: 0,
    replaceChildren(...k) { e.children = k; },
    append(...k) { e.children.push(...k); },
    addEventListener(t, f) { e.listeners[t] = f; },
    cache: {},
    querySelector(sel) { return (e.cache[sel] ??= fakeEl()); },
  };
  let html = "";
  Object.defineProperty(e, "innerHTML", { get: () => html, set: (v) => { html = v; } });
  return e;
}
globalThis.document = { createElement: () => fakeEl() };
globalThis.window = { scrollTo() {} };

const { registerScreen, mountRouter, go, currentScreen } = await import("../js/ui/router.js");
const root = fakeEl();
mountRouter(root);

let quiet;
beforeEach(() => {
  quiet = console.error;
  console.error = () => {};
});
const restore = () => (console.error = quiet);

test("Cleanup des alten Bildschirms läuft vor dem nächsten Render, genau einmal", () => {
  const log = [];
  registerScreen("a", () => { log.push("render a"); return () => log.push("cleanup a"); });
  registerScreen("b", () => { log.push("render b"); });
  go("a");
  go("b");
  go("b");
  restore();
  assert.deepEqual(log, ["render a", "cleanup a", "render b", "render b"]);
});

test("Cleanup, das wirft, blockiert die Navigation nicht", () => {
  registerScreen("c", () => () => { throw new Error("kaputt"); });
  registerScreen("d", () => {});
  go("c");
  go("d");
  restore();
  assert.equal(currentScreen(), "d");
});

test("Wirft render: Fehlerseite mit „Zur Startseite“, Router bleibt benutzbar", () => {
  registerScreen("boom", () => { throw new Error("Test-Fehler"); });
  let wentHome = false;
  registerScreen("home", () => { wentHome = true; });
  go("boom");
  restore();
  const panel = root.children[0];
  assert.match(panel.innerHTML, /Zur Startseite/);
  assert.equal(panel.querySelector("p").textContent, "Test-Fehler");
  panel.querySelector("button").listeners.click();
  assert.ok(wentHome);
});
