// Wiederkehrende Layout-Bausteine aller Bildschirme (Klassen in css/components.css): Seitengerüst, Segment, Schalter, Stepper, Einklappbereich, Sheet.
import { el } from "./dom.js";
import { icon } from "./icons.js";

let zaehler = 0;
const neueId = (p) => `${p}-${++zaehler}`;

/** Seitengerüst: Kopfzeile, scrollbarer Inhalt, feste Primärleiste unten (safe-area). */
export function screen({ title, back, actions = [] } = {}) {
  const root = el("div", "app-screen");
  const bar = el("header", "app-bar");
  if (back) {
    const b = el("button", "btn btn--ghost btn--icon");
    b.type = "button";
    b.setAttribute("aria-label", "Zurück");
    b.append(icon("back"));
    b.addEventListener("click", back);
    bar.append(b);
  }
  if (title) bar.append(el("h1", "app-title", title));
  const rechts = el("div", "app-actions");
  rechts.append(...actions);
  bar.append(rechts);
  const body = el("div", "app-body");
  const footer = el("footer", "footer-bar");
  root.append(bar, body, footer);
  return { root, body, footer };
}

/** Segment-Steuerelement (Radiogruppe). onChange(value) bei Wechsel. */
export function segmented({ options, value, onChange }) {
  const root = el("div", "seg");
  root.setAttribute("role", "radiogroup");
  const knoepfe = options.map((o) => {
    const b = el("button", "seg__item");
    b.type = "button";
    b.setAttribute("role", "radio");
    b.dataset.value = String(o.value);
    if (o.icon) b.append(icon(o.icon, { size: 18 }));
    b.append(el("span", "seg__label", o.label));
    return b;
  });
  const setze = (v) => {
    knoepfe.forEach((b, i) => {
      const an = options[i].value === v;
      b.setAttribute("aria-checked", String(an));
      b.tabIndex = an ? 0 : -1;
    });
    root.dataset.value = String(v);
  };
  const wahl = (i) => {
    const v = options[i].value;
    if (root.dataset.value === String(v)) return;
    setze(v);
    onChange?.(v);
  };
  knoepfe.forEach((b, i) => {
    b.addEventListener("click", () => wahl(i));
    b.addEventListener("keydown", (e) => {
      const schritt = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!schritt) return;
      e.preventDefault?.();
      const n = (i + schritt + knoepfe.length) % knoepfe.length;
      wahl(n);
      knoepfe[n].focus?.();
    });
  });
  root.append(...knoepfe);
  setze(value);
  root.setValue = setze;
  return root;
}

/** Schalter im iOS-Stil (role="switch"). onChange(neu) → false setzt zurück. */
export function toggle({ label, hint, checked = false, onChange }) {
  const root = el("div", "switch-row");
  const text = el("div", "switch-row__text");
  const id = neueId("sw");
  const l = el("span", "switch-row__label", label);
  l.id = id;
  text.append(l);
  if (hint) text.append(el("span", "hint", hint));
  const b = el("button", "switch");
  b.type = "button";
  b.setAttribute("role", "switch");
  b.setAttribute("aria-labelledby", id);
  const setze = (v) => b.setAttribute("aria-checked", String(v));
  setze(checked);
  b.addEventListener("click", () => {
    const neu = b.getAttribute("aria-checked") !== "true";
    setze(neu);
    if (onChange?.(neu) === false) setze(!neu);
  });
  root.append(text, b);
  root.setChecked = setze;
  return root;
}

/** Zahlen-Stepper mit − und +. onChange(neuerWert). */
export function stepper({ value, min, max, step = 1, onChange }) {
  const root = el("div", "stepper");
  const minus = el("button", "btn btn--ghost btn--icon");
  const plus = el("button", "btn btn--ghost btn--icon");
  minus.type = plus.type = "button";
  minus.setAttribute("aria-label", "Weniger");
  plus.setAttribute("aria-label", "Mehr");
  minus.append(icon("minus"));
  plus.append(icon("plus"));
  const out = el("output", "stepper__value");
  out.setAttribute("aria-live", "polite");
  let aktuell = value;
  const zeige = () => {
    out.textContent = String(aktuell);
    minus.disabled = aktuell <= min;
    plus.disabled = aktuell >= max;
  };
  const aendere = (d) => {
    const neu = Math.min(max, Math.max(min, aktuell + d * step));
    if (neu === aktuell) return;
    aktuell = neu;
    zeige();
    onChange?.(aktuell);
  };
  minus.addEventListener("click", () => aendere(-1));
  plus.addEventListener("click", () => aendere(1));
  zeige();
  root.append(minus, out, plus);
  root.setValue = (v) => { aktuell = Math.min(max, Math.max(min, v)); zeige(); };
  return root;
}

/** Aufklappbarer Bereich (Kopf als Knopf, aria-expanded). */
export function collapsible({ title, content, open = false }) {
  const root = el("div", "collapsible");
  const id = neueId("col");
  const head = el("button", "collapsible__head");
  head.type = "button";
  head.setAttribute("aria-controls", id);
  head.append(el("span", "collapsible__title", title), icon("chevron-down"));
  const panel = el("div", "collapsible__panel");
  panel.id = id;
  panel.append(content);
  const setze = (an) => {
    head.setAttribute("aria-expanded", String(an));
    panel.hidden = !an;
    root.classList.toggle("is-open", an);
  };
  head.addEventListener("click", () => setze(head.getAttribute("aria-expanded") !== "true"));
  setze(open);
  root.append(head, panel);
  return root;
}

const FOKUSBAR = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const stapel = []; // offene Sheets, oberstes zuletzt: nur das oberste ist bedienbar (Rest inert), nur dieses reagiert auf Escape

/** Bottom-Sheet: Fokus auf erstes Fokussierbares (autofocus:false: auf das Sheet selbst, z. B. damit keine Bildschirmtastatur aufgeht), Escape/Hintergrund schließt, Tab bleibt im Sheet, #app und darunterliegende Sheets sind inert. role="alertdialog" für Rückfragen. */
export function sheet({ title, content, onClose, autofocus = true, role = "dialog" }) {
  const vorher = document.activeElement;
  const app = document.getElementById?.("app");
  const backdrop = el("div", "sheet-backdrop");
  const dlg = el("div", "sheet");
  dlg.setAttribute("role", role);
  dlg.setAttribute("aria-modal", "true");
  const tid = neueId("sheet");
  dlg.setAttribute("aria-labelledby", tid);
  const kopf = el("div", "sheet__head");
  const t = el("h2", "sheet__title", title);
  t.id = tid;
  const x = el("button", "btn btn--ghost btn--icon");
  x.type = "button";
  x.setAttribute("aria-label", "Schließen");
  x.append(icon("close"));
  kopf.append(el("span", "sheet__grip"), t, x);
  const inhalt = el("div", "sheet__body");
  inhalt.append(content);
  dlg.append(kopf, inhalt);
  backdrop.append(dlg);

  const eintrag = { backdrop, close: null };
  let zu = false;
  const close = () => {
    if (zu) return;
    zu = true;
    document.removeEventListener("keydown", taste);
    backdrop.remove?.();
    const i = stapel.indexOf(eintrag);
    const warOben = i === stapel.length - 1;
    if (i >= 0) stapel.splice(i, 1);
    const oben = stapel[stapel.length - 1];
    if (oben) oben.backdrop.inert = false;
    else if (app) app.inert = false;
    if (warOben) vorher?.focus?.();
    onClose?.();
  };
  const taste = (e) => {
    if (stapel[stapel.length - 1] !== eintrag) return;
    if (e.key === "Escape") {
      e.stopPropagation?.();
      close();
    } else if (e.key === "Tab" && dlg.querySelectorAll) {
      const f = [...dlg.querySelectorAll(FOKUSBAR)].filter((n) => !n.hidden);
      if (!f.length) return;
      const erstes = f[0];
      const letztes = f[f.length - 1];
      const aktiv = document.activeElement;
      if (e.shiftKey && (aktiv === erstes || aktiv === dlg)) { e.preventDefault?.(); letztes.focus(); }
      else if (!e.shiftKey && aktiv === letztes) { e.preventDefault?.(); erstes.focus(); }
    }
  };
  eintrag.close = close;
  x.addEventListener("click", close);
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });
  document.addEventListener("keydown", taste);
  document.body.append(backdrop);
  for (const e of stapel) e.backdrop.inert = true;
  stapel.push(eintrag);
  if (app) app.inert = true;
  if (autofocus) {
    (inhalt.querySelector(FOKUSBAR) || x).focus?.();
  } else {
    dlg.setAttribute("tabindex", "-1");
    dlg.focus?.();
  }
  return { close };
}

/** Schließt alle offenen Sheets (oberstes zuerst), z. B. beim Bildschirmwechsel, damit #app nie inert bleibt. */
export function schliesseAlleSheets() {
  while (stapel.length) {
    const n = stapel.length;
    stapel[n - 1].close();
    if (stapel.length === n) stapel.pop(); // Sicherung gegen Endlosschleife
  }
  const app = document.getElementById?.("app");
  if (app) app.inert = false;
}
