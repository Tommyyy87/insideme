import { registerScreen, go } from "../router.js";
import { store, persistent } from "../store.js";
import { createPlayer, validatePlayer, setPair } from "../../core/players.js";
import { bestaetige } from "../bestaetigen.js";
import { el, button } from "../dom.js";
import { icon } from "../icons.js";
import { screen, segmented, stepper, sheet } from "../layout.js";

const GENDERS = ["m", "w", "d"];
// Symbol als Text (mit sprechendem Namen für Screenreader), nie als Emoji-Bild.
const GENDER = {
  w: { symbol: "♀", name: "weiblich", frau: "Frau", plural: "Frauen" },
  m: { symbol: "♂", name: "männlich", frau: "Mann", plural: "Männer" },
  d: { symbol: "⚧", name: "divers", frau: "Divers", plural: "Divers" },
};
const REIHE = ["w", "m", "d"];
export const SAVE_FAIL_HINT = "Speichern nicht möglich – Backup erstellen";

function symbol(g) {
  const s = el("span", "gender-sym", GENDER[g]?.symbol ?? "?");
  s.setAttribute("aria-label", GENDER[g]?.name ?? "unbekannt");
  s.setAttribute("role", "img");
  return s;
}

function field(label, control, { inline = false } = {}) {
  const wrap = el("div", inline ? "field field--inline" : "field");
  wrap.append(el("span", "label", label), control);
  return wrap;
}

/** Mehrfachauswahl als Chips (aria-pressed); onChange(neueListe). */
function mehrfachChips(selected, onChange) {
  const row = el("div", "chips chips--fill");
  let aktuell = [...selected];
  for (const g of REIHE) {
    const b = el("button", "btn chip");
    b.type = "button";
    const zeige = () => {
      const an = aktuell.includes(g);
      b.setAttribute("aria-pressed", String(an));
      b.replaceChildren(symbol(g), el("span", "", GENDER[g].plural));
    };
    b.addEventListener("click", () => {
      aktuell = aktuell.includes(g) ? aktuell.filter((x) => x !== g) : [...aktuell, g];
      zeige();
      onChange(aktuell);
    });
    zeige();
    row.append(b);
  }
  return row;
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
  let saveFailed = !persistent;

  const persist = (key, value) => {
    if (!store.set(key, value)) saveFailed = true; // Arbeit läuft im Speicher weiter
  };
  const savePlayers = () => persist("spieler", players);
  const saveGroups = () => persist("gruppen", groups);

  const { root: app, body, footer } = screen({ title: "Wer spielt heute?", back: () => go("home") });
  app.classList.add("players-screen");
  root.append(app);

  function removePlayer(id) {
    players = players.filter((p) => p.id !== id).map((p) => (p.paarMit === id ? { ...p, paarMit: null } : p));
    selected.delete(id);
    groups = groups.map((g) => ({ ...g, spielerIds: g.spielerIds.filter((x) => x !== id) }));
    savePlayers();
    saveGroups();
  }

  /** Bottom-Sheet für neuen oder vorhandenen Spieler. */
  function oeffneFormular(start) {
    const draft = { ...start, mag: [...start.mag] };
    const istNeu = !players.some((p) => p.id === draft.id);
    let dlg = null;

    const form = el("form", "form-sheet");
    form.noValidate = true;

    const name = el("input", "input");
    name.type = "text";
    name.value = draft.name;
    name.placeholder = "Name";
    name.autocomplete = "off";
    name.enterKeyHint = "done";
    name.addEventListener("input", () => (draft.name = name.value));
    form.append(field("Name", name));

    const geschlecht = segmented({
      options: REIHE.map((g) => ({ value: g, label: `${GENDER[g].symbol} ${GENDER[g].frau}` })),
      value: draft.geschlecht,
      onChange: (g) => (draft.geschlecht = g),
    });
    [...geschlecht.querySelectorAll(".seg__item")].forEach((b, i) => b.setAttribute("aria-label", `${GENDER[REIHE[i]].frau} (${GENDER[REIHE[i]].name})`));
    form.append(field("Geschlecht", geschlecht));

    form.append(field("Aufgaben mit", mehrfachChips(draft.mag, (liste) => (draft.mag = liste))));

    form.append(
      field(
        "Kleidungsstücke",
        stepper({ value: draft.kleidung, min: 0, max: 10, onChange: (v) => (draft.kleidung = v) }),
        { inline: true },
      ),
    );

    const pair = el("select", "input input--select");
    pair.append(new Option("Keine Paarung", ""));
    for (const p of players.filter((p) => p.id !== draft.id)) pair.append(new Option(p.name, p.id));
    pair.value = draft.paarMit ?? "";
    pair.addEventListener("change", () => (draft.paarMit = pair.value || null));
    form.append(field("Paar mit", pair));

    const box = el("ul", "errors");
    box.setAttribute("role", "alert");
    box.hidden = true;
    form.append(box);

    const save = button("Speichern", () => {}, "btn btn--primary");
    save.type = "submit";
    const actions = el("div", "form-sheet__actions");
    actions.append(save);
    if (!istNeu) {
      const del = button("Löschen", async () => {
        if (await bestaetige({ titel: `${start.name} löschen?`, text: "Der Spieler wird aus allen Gruppen entfernt. Das lässt sich nicht rückgängig machen.", ja: "Ja, löschen" })) {
          removePlayer(start.id);
          dlg.close();
          render();
          app.querySelector(".add-player")?.focus();
        }
      }, "btn btn--danger");
      del.prepend(icon("trash", { size: 20 }));
      del.setAttribute("aria-label", `${start.name} löschen`);
      actions.prepend(del);
    }
    form.append(actions);

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      draft.name = draft.name.trim();
      name.value = draft.name;
      const errors = validatePlayer(draft);
      box.replaceChildren(...errors.map((t) => el("li", "", t)));
      box.hidden = errors.length === 0;
      if (errors.length) {
        box.scrollIntoView?.({ block: "nearest" });
        return;
      }
      const { paarMit, ...rest } = draft;
      if (istNeu) {
        players = [...players, { ...rest, paarMit: null }];
        selected.add(draft.id);
      } else {
        players = players.map((p) => (p.id === draft.id ? { ...rest, paarMit: p.paarMit } : p));
      }
      players = setPair(players, draft.id, paarMit ?? null);
      savePlayers();
      dlg.close();
      render(draft.id);
    });

    dlg = sheet({ title: istNeu ? "Neuer Spieler" : "Spieler bearbeiten", content: form, autofocus: istNeu });
  }

  function oeffneGruppeSpeichern() {
    let dlg = null;
    const form = el("form", "form-sheet");
    form.noValidate = true;
    const input = el("input", "input");
    input.type = "text";
    input.placeholder = "Name der Gruppe";
    input.maxLength = 40;
    input.autocomplete = "off";
    form.append(field("Name der Gruppe", input), el("p", "hint", `Gespeichert wird die aktuelle Auswahl (${selected.size} Spieler).`));
    const meldung = el("p", "form-error");
    meldung.setAttribute("role", "alert");
    meldung.hidden = true;
    const save = button("Gruppe speichern", () => {}, "btn btn--primary");
    save.type = "submit";
    const actions = el("div", "form-sheet__actions");
    actions.append(save);
    form.append(meldung, actions);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const n = input.value.trim();
      if (!n || selected.size === 0) {
        meldung.textContent = !n ? "Bitte einen Namen eingeben." : "Wähle zuerst mindestens einen Spieler aus.";
        meldung.hidden = false;
        return;
      }
      groups = [...groups.filter((g) => g.name !== n), { name: n, spielerIds: [...selected] }];
      saveGroups();
      dlg.close();
      render();
    });
    dlg = sheet({ title: "Auswahl als Gruppe speichern", content: form });
  }

  function gruppenLeiste() {
    const wrap = el("div", "group-bar");
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", "Spielergruppen");
    for (const g of groups) {
      const chip = el("div", "group-chip");
      const laden = button(g.name, () => {
        selected = new Set(g.spielerIds.filter((id) => players.some((p) => p.id === id)));
        render();
      }, "group-chip__load");
      laden.setAttribute("aria-label", `${g.name} laden`);
      const weg = el("button", "group-chip__del");
      weg.type = "button";
      weg.setAttribute("aria-label", `${g.name} löschen`);
      weg.append(icon("close", { size: 16 }));
      weg.addEventListener("click", async () => {
        if (!(await bestaetige({ titel: `Gruppe „${g.name}“ löschen?`, text: "Die Spieler bleiben erhalten, nur die gespeicherte Gruppe wird entfernt.", ja: "Ja, löschen" }))) return;
        groups = groups.filter((x) => x !== g);
        saveGroups();
        render();
      });
      chip.append(laden, weg);
      wrap.append(chip);
    }
    const neu = el("button", "btn chip chip--dashed");
    neu.type = "button";
    neu.append(icon("plus", { size: 16 }), el("span", "", "Als Gruppe merken"));
    neu.addEventListener("click", oeffneGruppeSpeichern);
    wrap.append(neu);
    return wrap;
  }

  function spielerZeile(p) {
    const li = el("li", "list-row player-row");
    const main = el("button", "player-row__main");
    main.type = "button";
    main.dataset.id = p.id;
    main.setAttribute("aria-label", `${p.name} bearbeiten`);
    const partner = players.find((x) => x.id === p.paarMit);
    const text = el("span", "list-row__main");
    text.append(el("span", "list-row__title", p.name));
    const meta = el("span", "player-meta");
    const teile = el("span", "player-meta__item");
    teile.setAttribute("aria-label", `${p.kleidung} Kleidungsstücke`);
    teile.append(icon("hanger", { size: 16 }), el("span", "", String(p.kleidung)));
    meta.append(symbol(p.geschlecht), teile);
    if (partner) meta.append(el("span", "player-meta__partner", `Paar mit ${partner.name}`));
    text.append(meta);
    main.append(el("span", "avatar", [...String(p.name).trim()][0] ?? "?"), text);
    main.addEventListener("click", () => oeffneFormular(p));

    const dabei = selected.has(p.id);
    const check = el("button", "check-disc");
    check.type = "button";
    check.setAttribute("aria-pressed", String(dabei));
    check.setAttribute("aria-label", `${p.name} ist heute dabei`);
    check.append(icon("check", { size: 22 }));
    check.addEventListener("click", () => {
      dabei ? selected.delete(p.id) : selected.add(p.id);
      render();
      app.querySelector(`.player-row__main[data-id="${CSS.escape(p.id)}"]`)?.parentElement.querySelector(".check-disc")?.focus();
    });
    li.append(main, check);
    return li;
  }

  function render(fokusId = null) {
    const scroll = body.scrollTop;
    body.replaceChildren();
    footer.replaceChildren();

    if (saveFailed) {
      const hint = el("div", "hint-bar", SAVE_FAIL_HINT);
      hint.setAttribute("role", "status");
      body.append(hint);
    }

    if (players.length || groups.length) body.append(gruppenLeiste());

    if (players.length) {
      const n = selected.size;
      const status = el("p", "hint players-status", `${n} von ${players.length} dabei`);
      status.setAttribute("aria-live", "polite");
      body.append(status);
      const list = el("ul", "list player-list");
      list.setAttribute("aria-label", "Spieler");
      for (const p of players) list.append(spielerZeile(p));
      body.append(list);
    } else {
      const leer = el("div", "glass empty-card");
      const disc = el("span", "icon-disc icon-disc--quiet icon-disc--lg");
      disc.append(icon("users", { size: 28 }));
      leer.append(disc, el("p", "empty-card__text", "Noch keine Spieler. Lege mindestens zwei an."));
      body.append(leer);
    }

    const neu = el("button", "btn btn--dashed add-player");
    neu.type = "button";
    neu.append(icon("plus", { size: 20 }), el("span", "", "Spieler hinzufügen"));
    neu.addEventListener("click", () => oeffneFormular(createPlayer({ name: "", geschlecht: "d" })));
    body.append(neu);

    const next = button(`Weiter (${selected.size} Spieler)`, () => go("setup", { ...params, spielerIds: [...selected] }), "btn btn--primary big");
    next.disabled = selected.size < 2;
    footer.classList.toggle("footer-bar--hint", next.disabled);
    if (next.disabled) footer.append(el("p", "hint footer-hint", "Mindestens 2 Spieler wählen"));
    footer.append(next);

    body.scrollTop = scroll;
    if (fokusId) app.querySelector(`.player-row__main[data-id="${CSS.escape(fokusId)}"]`)?.focus();
  }

  render();
});
