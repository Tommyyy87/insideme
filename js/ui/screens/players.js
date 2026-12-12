import { registerScreen, go } from "../router.js";
import { store, persistent } from "../store.js";
import { createPlayer, validatePlayer, setPair } from "../../core/players.js";
import { bestaetige } from "../bestaetigen.js";

const GENDER_LABEL = { m: "männlich", w: "weiblich", d: "divers" };
const GENDERS = ["m", "w", "d"];
export const SAVE_FAIL_HINT = "Speichern nicht möglich – Backup erstellen";

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(label, onClick, cls = "btn") {
  const b = el("button", cls, label);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

function chips(options, selected, onToggle) {
  const row = el("div", "chips");
  for (const o of options) {
    const b = button(GENDER_LABEL[o] ?? o, () => onToggle(o), "btn chip");
    b.setAttribute("aria-pressed", String(selected.includes(o)));
    row.append(b);
  }
  return row;
}

function field(label, control) {
  const wrap = el("div", "field");
  wrap.append(el("span", "label", label), control);
  return wrap;
}

registerScreen("spieler", (root, params = {}) => {
  const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
  const rawPlayers = store.get("spieler", []);
  let players = (Array.isArray(rawPlayers) ? rawPlayers.filter(isObj) : []).map((p) => createPlayer(p));
  const rawGroups = store.get("gruppen", []);
  let groups = (Array.isArray(rawGroups) ? rawGroups.filter(isObj) : []).map((g) => ({
    name: String(g.name ?? ""),
    spielerIds: Array.isArray(g.spielerIds) ? g.spielerIds : [],
  }));
  let selected = new Set(players.map((p) => p.id)); // „heute dabei“
  let draft = null; // Formular: neuer oder bearbeiteter Spieler
  let errors = [];
  let saveFailed = !persistent;

  const persist = (key, value) => {
    if (!store.set(key, value)) saveFailed = true; // Arbeit läuft im Speicher weiter
  };
  const savePlayers = () => persist("spieler", players);
  const saveGroups = () => persist("gruppen", groups);

  function submitDraft() {
    draft.name = draft.name.trim();
    errors = validatePlayer(draft);
    if (errors.length) return render();
    const isNew = !players.some((p) => p.id === draft.id);
    const { paarMit, ...rest } = draft;
    if (isNew) {
      players = [...players, { ...rest, paarMit: null }];
      selected.add(draft.id);
    } else {
      players = players.map((p) => (p.id === draft.id ? { ...rest, paarMit: p.paarMit } : p));
    }
    players = setPair(players, draft.id, paarMit ?? null);
    savePlayers();
    draft = null;
    render();
  }

  function removePlayer(id) {
    players = players.filter((p) => p.id !== id).map((p) => (p.paarMit === id ? { ...p, paarMit: null } : p));
    selected.delete(id);
    groups = groups.map((g) => ({ ...g, spielerIds: g.spielerIds.filter((x) => x !== id) }));
    savePlayers();
    saveGroups();
    render();
  }

  function renderForm() {
    const form = el("form", "panel panel--form player-form");
    form.noValidate = true;
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      submitDraft();
    });
    form.append(el("h2", "", players.some((p) => p.id === draft.id) ? "Spieler bearbeiten" : "Neuer Spieler"));

    const name = el("input", "input");
    name.type = "text";
    name.value = draft.name;
    name.placeholder = "Name";
    name.autocomplete = "off";
    name.addEventListener("input", () => (draft.name = name.value));
    form.append(field("Name", name));

    form.append(
      field(
        "Geschlecht",
        chips(GENDERS, [draft.geschlecht], (g) => {
          draft.geschlecht = g;
          render();
        }),
      ),
      field(
        "Aufgaben mit",
        chips(GENDERS, draft.mag, (g) => {
          draft.mag = draft.mag.includes(g) ? draft.mag.filter((x) => x !== g) : [...draft.mag, g];
          render();
        }),
      ),
    );

    const counter = el("div", "counter");
    const value = el("span", "counter-value", String(draft.kleidung));
    value.setAttribute("aria-live", "polite");
    const bump = (d) => {
      draft.kleidung = Math.min(10, Math.max(0, draft.kleidung + d));
      value.textContent = String(draft.kleidung);
    };
    const minus = button("−", () => bump(-1), "btn counter-btn");
    minus.setAttribute("aria-label", "Ein Kleidungsstück weniger");
    const plus = button("+", () => bump(1), "btn counter-btn");
    plus.setAttribute("aria-label", "Ein Kleidungsstück mehr");
    counter.append(minus, value, plus);
    form.append(field("Kleidungsstücke (0–10)", counter));

    const pair = el("select", "input");
    pair.append(new Option("Keine Paarung", ""));
    for (const p of players.filter((p) => p.id !== draft.id)) pair.append(new Option(p.name, p.id));
    pair.value = draft.paarMit ?? "";
    pair.addEventListener("change", () => (draft.paarMit = pair.value || null));
    form.append(field("Paar mit", pair));

    if (errors.length) {
      const box = el("ul", "errors");
      box.setAttribute("role", "alert");
      for (const e of errors) box.append(el("li", "", e));
      form.append(box);
    }
    const actions = el("div", "row");
    const save = button("Speichern", () => {}, "btn primary");
    save.type = "submit";
    actions.append(
      save,
      button("Abbrechen", () => {
        draft = null;
        errors = [];
        render();
      }),
    );
    form.append(actions);
    return form;
  }

  function renderList() {
    const list = el("ul", "player-list");
    for (const p of players) {
      const li = el("li", "player-row");
      const check = el("input");
      check.type = "checkbox";
      check.checked = selected.has(p.id);
      check.setAttribute("aria-label", `${p.name} ist heute dabei`);
      check.addEventListener("change", () => {
        check.checked ? selected.add(p.id) : selected.delete(p.id);
        render();
      });
      const partner = players.find((x) => x.id === p.paarMit);
      const info = el(
        "span",
        "player-info",
        `${p.name} · ${GENDER_LABEL[p.geschlecht]} · ${p.kleidung} Teile${partner ? ` · Paar mit ${partner.name}` : ""}`,
      );
      li.append(
        check,
        info,
        button("Bearbeiten", () => {
          draft = { ...p, mag: [...p.mag] };
          errors = [];
          render();
        }),
        button("Löschen", async () => {
          if (await bestaetige({ titel: `${p.name} löschen?`, text: "Der Spieler wird aus allen Gruppen entfernt. Das lässt sich nicht rückgängig machen.", ja: "Ja, löschen" })) removePlayer(p.id);
        }),
      );
      list.append(li);
    }
    return list;
  }

  function renderGroups() {
    const box = el("div", "panel panel--form groups");
    box.append(el("h2", "", "Spielergruppen"));
    for (const g of groups) {
      const row = el("div", "row");
      row.append(
        button(`${g.name} laden`, () => {
          selected = new Set(g.spielerIds.filter((id) => players.some((p) => p.id === id)));
          render();
        }),
        button("Löschen", () => {
          groups = groups.filter((x) => x !== g);
          saveGroups();
          render();
        }),
      );
      box.append(row);
    }
    const row = el("div", "row");
    const nameInput = el("input", "input");
    nameInput.placeholder = "Name der Gruppe";
    row.append(
      nameInput,
      button("Auswahl als Gruppe speichern", () => {
        const name = nameInput.value.trim();
        if (!name || selected.size === 0) return;
        groups = [...groups.filter((g) => g.name !== name), { name, spielerIds: [...selected] }];
        saveGroups();
        render();
      }),
    );
    box.append(row);
    return box;
  }

  function render() {
    const s = el("section", "screen players-screen");
    if (saveFailed) {
      const hint = el("div", "hint-bar", SAVE_FAIL_HINT);
      hint.setAttribute("role", "status");
      s.append(hint);
    }
    s.append(el("h1", "title", "Wer spielt heute?"));
    if (draft) {
      s.append(renderForm());
    } else {
      const panel = el("div", "panel panel--form");
      panel.append(players.length ? renderList() : el("p", "muted", "Noch keine Spieler. Lege mindestens zwei an."));
      panel.append(
        button("Spieler hinzufügen", () => {
          draft = createPlayer({ name: "", geschlecht: "d" });
          errors = [];
          render();
        }),
      );
      s.append(panel, renderGroups());
    }
    const nav = el("div", "row nav");
    nav.append(button("Zurück", () => go("home")));
    if (!draft) {
      const next = button(`Weiter (${selected.size} dabei)`, () => go("setup", { ...params, spielerIds: [...selected] }), "btn primary");
      next.disabled = selected.size < 2;
      nav.append(next);
      if (selected.size < 2) nav.append(el("span", "muted", "Mindestens 2 Spieler wählen."));
    }
    s.append(nav);
    root.replaceChildren(s);
  }

  render();
});
