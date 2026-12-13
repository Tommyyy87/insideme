import { test } from "node:test";
import assert from "node:assert/strict";

// DOM-Stub (Muster aus tests/router.test.mjs), erweitert um Attribute, Ereignisse, einfache Selektorsuche.
function fakeEl(tag) {
  const e = {
    tagName: tag,
    attrs: {},
    children: [],
    listeners: {},
    dataset: {},
    hidden: false,
    disabled: false,
    id: "",
    className: "",
    textContent: "",
    parent: null,
    focused: false,
    classList: {
      toggle(c, on) {
        const set = new Set(e.className.split(/\s+/).filter(Boolean));
        if (on) set.add(c); else set.delete(c);
        e.className = [...set].join(" ");
      },
    },
    setAttribute(k, v) { e.attrs[k] = String(v); },
    getAttribute(k) { return k in e.attrs ? e.attrs[k] : null; },
    append(...k) { for (const c of k) { c.parent = e; e.children.push(c); } },
    remove() { if (e.parent) e.parent.children = e.parent.children.filter((c) => c !== e); e.removed = true; },
    addEventListener(t, f) { e.listeners[t] = f; },
    focus() { e.focused = true; document.activeElement = e; },
    querySelector(sel) { return find(e, sel); },
    click() { e.listeners.click?.({ target: e }); },
    key(k) { let prevented = false; e.listeners.keydown?.({ key: k, preventDefault() { prevented = true; } }); return prevented; },
  };
  Object.defineProperty(e, "tabIndex", { get: () => Number(e.attrs.tabindex ?? 0), set: (v) => { e.attrs.tabindex = String(v); } });
  return e;
}
function find(root, sel) {
  const tags = sel.split(",").map((s) => s.trim());
  const passt = (n) => tags.some((s) => {
    const t = s.replace(/:not\(.*\)$/, "").replace(/\[.*$/, "");
    return t && n.tagName === t && !n.disabled;
  });
  for (const c of root.children) {
    if (passt(c)) return c;
    const r = find(c, sel);
    if (r) return r;
  }
  return null;
}
const doc = {
  listeners: {},
  activeElement: null,
  app: fakeEl("main"),
  body: fakeEl("body"),
  createElement: (t) => fakeEl(t),
  createElementNS: (_n, t) => fakeEl(t),
  getElementById: (id) => (id === "app" ? doc.app : null),
  addEventListener(t, f) { doc.listeners[t] = f; },
  removeEventListener(t, f) { if (doc.listeners[t] === f) delete doc.listeners[t]; },
};
globalThis.document = doc;

const { screen, segmented, toggle, stepper, collapsible, sheet, schliesseAlleSheets } = await import("../js/ui/layout.js");

test("screen: Kopfzeile, Inhalt, Leiste; Zurück-Knopf ruft back", () => {
  let n = 0;
  const s = screen({ title: "Spieler", back: () => n++ });
  assert.equal(s.root.children.length, 3);
  assert.equal(s.root.children[1], s.body);
  assert.equal(s.root.children[2], s.footer);
  const bar = s.root.children[0];
  assert.equal(bar.children[0].getAttribute("aria-label"), "Zurück");
  bar.children[0].click();
  assert.equal(n, 1);
  assert.equal(bar.children[1].textContent, "Spieler");
});

test("segmented: Auswahl setzt aria-checked, ruft onChange einmal pro Wechsel", () => {
  const log = [];
  const s = segmented({ options: [{ value: "a", label: "A" }, { value: "b", label: "B" }, { value: "c", label: "C" }], value: "a", onChange: (v) => log.push(v) });
  const [a, b, c] = s.children;
  assert.deepEqual([a, b, c].map((x) => x.getAttribute("aria-checked")), ["true", "false", "false"]);
  b.click();
  assert.deepEqual([a, b, c].map((x) => x.getAttribute("aria-checked")), ["false", "true", "false"]);
  b.click();
  assert.deepEqual(log, ["b"]);
  assert.equal(s.getAttribute("role"), "radiogroup");
  assert.equal(b.getAttribute("role"), "radio");
});

test("segmented: Pfeiltasten wechseln (rund) und Roving-Tabindex", () => {
  const log = [];
  const s = segmented({ options: [{ value: 1, label: "1" }, { value: 2, label: "2" }], value: 1, onChange: (v) => log.push(v) });
  const [x, y] = s.children;
  assert.equal(x.tabIndex, 0);
  assert.equal(y.tabIndex, -1);
  assert.equal(x.key("ArrowRight"), true);
  assert.equal(y.focused, true);
  y.key("ArrowRight");
  assert.deepEqual(log, [2, 1]);
  assert.equal(x.key("a"), false);
});

test("toggle: Klick schaltet aria-checked um und meldet den neuen Wert", () => {
  const log = [];
  const t = toggle({ label: "Punkte zählen", hint: "x", checked: false, onChange: (v) => log.push(v) });
  const sw = t.children[1];
  assert.equal(sw.getAttribute("role"), "switch");
  assert.equal(sw.getAttribute("aria-checked"), "false");
  sw.click();
  assert.equal(sw.getAttribute("aria-checked"), "true");
  sw.click();
  assert.equal(sw.getAttribute("aria-checked"), "false");
  assert.deepEqual(log, [true, false]);
  assert.equal(t.children[0].children[0].id, sw.getAttribute("aria-labelledby"));
});

test("toggle: onChange false setzt den Schalter zurück", () => {
  const t = toggle({ label: "L", checked: false, onChange: () => false });
  const sw = t.children[1];
  sw.click();
  assert.equal(sw.getAttribute("aria-checked"), "false");
});

test("stepper: respektiert min/max und deaktiviert die Knöpfe an den Grenzen", () => {
  const log = [];
  const s = stepper({ value: 1, min: 1, max: 2, onChange: (v) => log.push(v) });
  const [minus, out, plus] = s.children;
  assert.equal(minus.disabled, true);
  plus.click();
  assert.equal(out.textContent, "2");
  assert.equal(plus.disabled, true);
  plus.click();
  minus.click();
  assert.deepEqual(log, [2, 1]);
});

test("collapsible: Kopf klappt auf und zu (aria-expanded, hidden)", () => {
  const inhalt = fakeEl("div");
  const c = collapsible({ title: "Mehr", content: inhalt });
  const [head, panel] = c.children;
  assert.equal(head.getAttribute("aria-expanded"), "false");
  assert.equal(panel.hidden, true);
  head.click();
  assert.equal(head.getAttribute("aria-expanded"), "true");
  assert.equal(panel.hidden, false);
  assert.equal(head.getAttribute("aria-controls"), panel.id);
});

test("sheet: Fokus auf erstes Bedienelement, #app inert, Escape schließt genau einmal", () => {
  const eingabe = fakeEl("input");
  const inhalt = fakeEl("div");
  inhalt.append(eingabe);
  let zu = 0;
  const s = sheet({ title: "Spieler", content: inhalt, onClose: () => zu++ });
  assert.equal(eingabe.focused, true);
  assert.equal(doc.app.inert, true);
  assert.equal(doc.body.children.length, 1);
  assert.equal(doc.body.children[0].children[0].getAttribute("role"), "dialog");
  doc.listeners.keydown({ key: "Enter" });
  assert.equal(zu, 0);
  doc.listeners.keydown({ key: "Escape" });
  assert.equal(zu, 1);
  assert.equal(doc.app.inert, false);
  assert.equal(doc.listeners.keydown, undefined);
  assert.equal(doc.body.children.length, 0);
  s.close();
  assert.equal(zu, 1);
});

test("sheet: autofocus:false fokussiert das Sheet statt des ersten Feldes", () => {
  const eingabe = fakeEl("input");
  const inhalt = fakeEl("div");
  inhalt.append(eingabe);
  const s = sheet({ title: "Spieler", content: inhalt, autofocus: false });
  assert.equal(eingabe.focused, false);
  const dlg = doc.body.children[0].children[0];
  assert.equal(dlg.focused, true);
  assert.equal(dlg.getAttribute("tabindex"), "-1");
  s.close();
});

test("sheet: Klick auf den Hintergrund und auf Schließen schließt", () => {
  let zu = 0;
  const s1 = sheet({ title: "A", content: fakeEl("div"), onClose: () => zu++ });
  const backdrop = doc.body.children[0];
  backdrop.listeners.click({ target: fakeEl("div") });
  assert.equal(zu, 0);
  backdrop.listeners.click({ target: backdrop });
  assert.equal(zu, 1);
  const s2 = sheet({ title: "B", content: fakeEl("div"), onClose: () => zu++ });
  const x = doc.body.children[0].children[0].children[0].children[2];
  x.click();
  assert.equal(zu, 2);
  s1.close();
  s2.close();
});

test("sheet: Fokus kehrt nur zurück, wenn das schließende Sheet das oberste war", () => {
  const knopf = fakeEl("button");
  knopf.focus();
  const a = sheet({ title: "A", content: fakeEl("div") });
  const b = sheet({ title: "B", content: fakeEl("div") });
  const bFokus = document.activeElement;
  assert.notEqual(bFokus, knopf);
  a.close(); // unteres Sheet: Fokus bleibt im oberen, springt nicht zum Auslöser von A
  assert.equal(document.activeElement, bFokus);
  assert.equal(knopf.focused, true); // (nur vom ersten focus() oben)
  assert.equal(doc.app.inert, true);
  b.close();
  assert.equal(doc.app.inert, false);
});

test("schliesseAlleSheets: schließt alle Sheets, ruft onClose je einmal, #app nicht mehr inert", () => {
  let zu = 0;
  sheet({ title: "A", content: fakeEl("div"), onClose: () => zu++ });
  sheet({ title: "B", content: fakeEl("div"), onClose: () => zu++ });
  assert.equal(doc.app.inert, true);
  schliesseAlleSheets();
  assert.equal(zu, 2);
  assert.equal(doc.app.inert, false);
  assert.equal(doc.body.children.length, 0);
  schliesseAlleSheets(); // leer: kein Fehler
});

test("Router: go() schließt offene Sheets vor dem Rendern", async () => {
  globalThis.window = { scrollTo() {} };
  const { registerScreen, mountRouter, go } = await import("../js/ui/router.js");
  const root = fakeEl("div");
  root.replaceChildren = () => {};
  root.classList = { remove() {}, add() {} };
  mountRouter(root);
  let inertBeimRender = null;
  registerScreen("x", () => { inertBeimRender = doc.app.inert; });
  let zu = 0;
  sheet({ title: "A", content: fakeEl("div"), onClose: () => zu++ });
  assert.equal(doc.app.inert, true);
  go("x");
  assert.equal(zu, 1);
  assert.equal(inertBeimRender, false);
  assert.equal(doc.app.inert, false);
});
