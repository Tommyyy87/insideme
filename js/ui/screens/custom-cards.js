// Eigene Karten: Liste, Editor (Sheet), Schnelleingabe (Sheet), Kartenpakete und eigene Preisverleihungs-Titel.
import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { icon } from "../icons.js";
import { screen, segmented, stepper, toggle, sheet } from "../layout.js";
import { store, persistent } from "../store.js";
import { bestaetige } from "../bestaetigen.js";
import { oeffneTitelSheet } from "../titel-form.js";
import { fillText } from "../../core/deck.js";
import { stufeName, flammen } from "../components/card.js";
import { ladeEigeneTitel, schreibeEigeneTitel } from "../../core/awards.js";
import { validateCard, newCard, parseBulk, trenneEigene, artenFuerSpiel, MAX_TEXT } from "../../core/customcards.js";
import { exportPack, parsePack, importPack } from "../../core/backup.js";
import { standardName } from "../../core/saves.js";
import { speichereDatei, leseDatei } from "../datei.js";

const KEY = "eigeneKarten";
const SPIELE = [
  ["wahrheit-oder-pflicht", "Wahrheit oder Pflicht"],
  ["ich-hab-noch-nie", "Ich hab noch nie"],
];
const ART_LABEL = { wahrheit: "Wahrheit", pflicht: "Pflicht", aussage: "Aussage" };
const TYP_LABEL = { solo: "Solo", partner: "Partner", gruppe: "Gruppe" };
const STUFEN = [
  [1, "Warm-up"],
  [2, "Flirt"],
  [3, "Heiß"],
  [4, "Ohne Grenzen"],
];
const FALLBACK_NAMEN = ["Anna", "Ben", "Chris"];

/** Segment aus [wert, label]-Paaren; Stufen zeigen Flammen. */
function seg(paare, value, onPick, { flammen: mitFlammen = false, label } = {}) {
  const s = segmented({ options: paare.map(([v, l]) => ({ value: v, label: l })), value, onChange: onPick });
  s.classList.add("seg--tight");
  if (label) s.setAttribute("aria-label", label);
  if (mitFlammen) {
    [...s.querySelectorAll(".seg__item")].forEach((b, i) => {
      const reihe = el("span", "flames");
      reihe.setAttribute("aria-hidden", "true");
      for (let k = 0; k < Number(paare[i][0]); k++) reihe.append(icon("flame", { size: 15 }));
      b.prepend(reihe);
      b.setAttribute("aria-label", `Stufe ${paare[i][0]}: ${paare[i][1]}`);
    });
  }
  return s;
}

function feld(label, control, hint) {
  const r = el("div", "opt cc-field");
  r.append(el("span", "opt__label", label), control);
  if (hint) r.append(el("span", "hint", hint));
  return r;
}

/** Vorschau-Namen: echte Spieler zuerst, mit Anna/Ben/Chris aufgefüllt. */
function vorschauNamen() {
  const roh = store.get("spieler", []);
  const echte = (Array.isArray(roh) ? roh : []).map((p) => (typeof p?.name === "string" ? p.name.trim() : "")).filter(Boolean);
  const out = echte.slice(0, 3);
  for (const n of FALLBACK_NAMEN) if (out.length < 3 && !out.includes(n)) out.push(n);
  return out;
}

const kurz = (t, n = 110) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

function kartenInfo(k) {
  const tags = [ART_LABEL[k.art], TYP_LABEL[k.typ]];
  if (k.auszieh) tags.push(`${k.auszieh.wer === "partner" ? "Partner" : "Ich"} zieht ${k.auszieh.anzahl} aus`);
  if (k.timer) tags.push(`${k.timer} s`);
  if (k.nurNackt) tags.push("nur nackt");
  return tags;
}

function symbolKnopf(name, label, onClick, extra = "") {
  const b = el("button", `btn btn--ghost btn--icon${extra}`);
  b.type = "button";
  b.setAttribute("aria-label", label);
  b.append(icon(name, { size: 22 }));
  b.addEventListener("click", onClick);
  return b;
}

registerScreen("eigene-karten", (root) => {
  let ziel = () => go("home"); // Ziel des Zurück-Pfeils, je Ansicht
  const ui = screen({ title: "Eigene Karten", back: () => ziel() });
  ui.root.classList.add("cc-screen");
  root.append(ui.root);
  const { body, footer } = ui;
  body.classList.add("app-body--col");
  const titelZeile = ui.root.querySelector(".app-title");

  const getrennt = trenneEigene(store.get(KEY, []));
  let karten = getrennt.gueltig;
  let ungueltig = getrennt.ungueltig; // bleibt beim Speichern erhalten
  const geladeneTitel = ladeEigeneTitel(store);
  let titel = geladeneTitel.gueltig;
  const ungueltigeTitel = geladeneTitel.ungueltig; // bleibt beim Speichern erhalten
  let spiel = SPIELE[0][0];
  let suche = "";
  let hinweis = "";
  let speicherFehler = !persistent;
  let vorlage = {}; // zuletzt benutzte Merkmale für die nächste neue Karte
  let ansicht = "liste";

  const arten = () => artenFuerSpiel(spiel);

  function sichern(key, wert) {
    if (!store.set(key, wert)) speicherFehler = true;
  }
  const sichereTitel = () => { if (!schreibeEigeneTitel(store, { gueltig: titel, ungueltig: ungueltigeTitel })) speicherFehler = true; };
  const sichereKarten = () => sichern(KEY, [...karten, ...ungueltig]);

  /** Setzt Ansicht, Titel, Zurück-Ziel und leert Inhalt/Leiste. */
  function ansichtStart(name, text, zurueckZiel) {
    ansicht = name;
    titelZeile.textContent = text;
    body.replaceChildren();
    footer.replaceChildren();
    if (speicherFehler) {
      const w = el("p", "hint--box hint--warn", "Speichern nicht möglich – Backup erstellen");
      w.setAttribute("role", "alert");
      body.append(w);
    }
    ziel = zurueckZiel;
  }

  function meldungsBox(text, rolle = "status") {
    const h = el("p", "hint--box", text);
    h.setAttribute("role", rolle);
    return h;
  }

  function spielWahl(onPick) {
    const s = seg(SPIELE, spiel, (v) => { spiel = v; onPick(v); }, { label: "Spiel" });
    s.classList.add("seg--spiel"); // volle Spielnamen: einzeilig, gleich hohe Segmente
    return s;
  }

  // ---------- Liste ----------
  function liste() {
    const scroll = ansicht === "liste" ? body.scrollTop : 0;
    ansichtStart("liste", "Eigene Karten", () => go("home"));
    if (hinweis) {
      body.append(meldungsBox(hinweis));
      hinweis = "";
    }
    if (ungueltig.length) {
      const z = el("div", "hint--box hint--warn cc-invalid");
      z.append(el("span", "", `${ungueltig.length} ${ungueltig.length === 1 ? "Karte" : "Karten"} ungültig und ausgeblendet`), button("Anzeigen", ungueltigAnsicht, "btn"));
      body.append(z);
    }
    body.append(spielWahl(() => liste()));

    const werkzeuge = el("div", "cc-tools");
    const tool = (name, kurzText, lang, onClick) => {
      const b = el("button", "btn btn--stack");
      b.type = "button";
      b.setAttribute("aria-label", lang);
      b.append(icon(name, { size: 22 }), el("span", "btn__label", kurzText));
      b.addEventListener("click", onClick);
      return b;
    };
    werkzeuge.append(
      tool("trophy", "Eigene Titel", "Eigene Titel verwalten", () => titelAnsicht()),
      tool("download", "Exportieren", "Paket exportieren", () => paketExport()),
      paketWahl(),
    );
    body.append(werkzeuge);

    const suchfeld = el("input", "input");
    suchfeld.type = "search";
    suchfeld.placeholder = "Karten durchsuchen";
    suchfeld.setAttribute("aria-label", "Karten durchsuchen");
    suchfeld.value = suche;
    const ul = el("ul", "list cc-list");
    const zaehler = el("p", "hint cc-count");
    zaehler.setAttribute("aria-live", "polite");
    const fuelle = () => {
      const q = suche.trim().toLowerCase();
      const treffer = karten.filter((k) => arten().includes(k.art) && (!q || k.text.toLowerCase().includes(q)));
      const gesamt = karten.filter((k) => arten().includes(k.art)).length;
      if (gesamt === 0) {
        zaehler.textContent = "";
        const leer = el("li", "glass empty-card");
        const disc = el("span", "icon-disc icon-disc--quiet icon-disc--lg");
        disc.append(icon("cards", { size: 28 }));
        leer.append(disc, el("p", "empty-card__text", "Noch keine eigenen Karten für dieses Spiel."));
        ul.replaceChildren(leer);
        return;
      }
      zaehler.textContent = `${treffer.length} von ${gesamt} Karten`;
      ul.replaceChildren(...treffer.map(zeile));
    };
    suchfeld.addEventListener("input", () => { suche = suchfeld.value; fuelle(); });
    body.append(suchfeld, zaehler, ul);
    fuelle();

    const neu = el("button", "btn btn--primary");
    neu.type = "button";
    neu.append(icon("plus", { size: 20 }), el("span", "", "Neue Karte"));
    neu.addEventListener("click", () => editor(null));
    footer.append(button("Schnelleingabe", () => bulk(), "btn"), neu);
    body.scrollTop = scroll;

    function zeile(k) {
      const li = el("li", `list-row item-card cc-item${k.aktiv ? "" : " off"}`);
      const oben = el("div", "item-card__main cc-text");
      const meta = el("div", "cc-meta");
      meta.append(flammen(k.stufe, { size: 16 }));
      for (const tag of kartenInfo(k)) meta.append(el("span", "badge", tag));
      oben.append(el("p", "cc-main", kurz(k.text)), meta);
      const sw = toggle({
        label: "Aktiv",
        checked: !!k.aktiv,
        onChange: (an) => {
          karten = karten.map((x) => (x.id === k.id ? { ...x, aktiv: an } : x));
          const vorher = speicherFehler;
          sichereKarten();
          li.classList.toggle("off", !an);
          if (speicherFehler !== vorher) liste();
        },
      });
      const schalter = sw.querySelector(".switch");
      schalter.removeAttribute("aria-labelledby");
      schalter.setAttribute("aria-label", `Karte aktiv: ${kurz(k.text, 40)}`);
      sw.classList.add("cc-switch");
      const aktionen = el("div", "item-card__actions");
      aktionen.append(
        sw,
        symbolKnopf("edit", `Karte bearbeiten: ${kurz(k.text, 40)}`, () => editor(k)),
        symbolKnopf("trash", `Karte löschen: ${kurz(k.text, 40)}`, async () => {
          if (!(await bestaetige({ titel: "Diese Karte löschen?", text: kurz(k.text, 120), ja: "Ja, löschen" }))) return;
          karten = karten.filter((x) => x.id !== k.id);
          sichereKarten();
          liste();
        }),
      );
      li.append(oben, aktionen);
      return li;
    }
  }

  // ---------- Kartenpakete ----------
  function paketWahl() {
    const wahl = el("label", "btn btn--stack file-pick");
    wahl.append(icon("upload", { size: 22 }), el("span", "btn__label", "Importieren"));
    const input = el("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.setAttribute("aria-label", "Paket importieren: Kartenpaket auswählen");
    input.addEventListener("change", async () => {
      const datei = input.files?.[0];
      input.value = "";
      if (!datei) return;
      let r;
      try {
        r = parsePack(await leseDatei(datei));
      } catch {
        r = { ok: false, fehler: "Die Datei konnte nicht gelesen werden." };
      }
      if (r.ok) paketImport(r.pack, r.ungueltig);
      else {
        hinweis = `${r.fehler} Es wurde nichts verändert.`;
        liste();
      }
    });
    wahl.append(input);
    return wahl;
  }

  function paketExport() {
    const eigene = karten.filter((k) => arten().includes(k.art));
    const spielName = SPIELE.find(([id]) => id === spiel)[1];
    const box = el("div", "form-sheet");
    box.append(el("p", "hint", `${eigene.length} ${eigene.length === 1 ? "Karte" : "Karten"} für „${spielName}“ (nur gültige, mit allen Einstellungen).`));
    const input = el("input", "input");
    input.type = "text";
    input.maxLength = 60;
    input.value = standardName(spiel);
    input.setAttribute("aria-label", "Name des Pakets");
    const los = button("Exportieren", async () => {
      los.disabled = true;
      const name = input.value.trim() || standardName(spiel);
      if (!eigene.length) { h.close(); hinweis = "Keine Karten zum Exportieren."; liste(); return; }
      const dateiName = `insideme-paket-${name.toLowerCase().replace(/[^a-z0-9äöüß]+/g, "-").replace(/^-|-$/g, "") || "karten"}.json`;
      // Kein await vor speichereDatei: Teilen braucht die Nutzeraktion des Klicks.
      const r = await speichereDatei(dateiName, JSON.stringify(exportPack(eigene, name), null, 2));
      h.close();
      hinweis = r === "fehler" ? "Das Paket konnte nicht exportiert werden." : r === "abgebrochen" ? "Export abgebrochen." : r === "geteilt" ? "Paket geteilt." : `Paket „${dateiName}“ wurde heruntergeladen.`;
      liste();
    }, "btn btn--primary");
    const reihe = el("div", "form-sheet__actions");
    reihe.append(button("Abbrechen", () => h.close(), "btn"), los);
    box.append(feld("Name", input), reihe);
    const h = sheet({ title: "Paket exportieren", content: box, autofocus: false });
  }

  function paketImport(pack, ungueltigeAnzahl) {
    const n = pack.karten.length;
    const box = el("div", "form-sheet");
    const info = el("div", "glass cc-pack");
    info.append(el("strong", "", `Paket „${pack.name}“`), el("span", "", `${n} ${n === 1 ? "Karte" : "Karten"}${ungueltigeAnzahl ? ` · ${ungueltigeAnzahl} ungültige übersprungen` : ""}`));
    const los = button("Hinzufügen", () => {
      h.close();
      const r = importPack(store, pack);
      if (!r.ok) {
        speicherFehler = true;
        hinweis = r.fehler;
      } else {
        const g = trenneEigene(store.get(KEY, []));
        karten = g.gueltig;
        ungueltig = g.ungueltig;
        hinweis = `${r.hinzugefuegt} ${r.hinzugefuegt === 1 ? "Karte" : "Karten"} hinzugefügt${r.uebersprungen ? `, ${r.uebersprungen} schon vorhanden` : ""}.`;
      }
      liste();
    }, "btn btn--primary");
    const reihe = el("div", "form-sheet__actions");
    reihe.append(button("Abbrechen", () => h.close(), "btn"), los);
    box.append(info, reihe);
    const h = sheet({ title: "Paket importieren", content: box, autofocus: false });
  }

  // ---------- Ungültige Einträge ----------
  function ungueltigAnsicht() {
    if (!ungueltig.length) { liste(); return; }
    ansichtStart("ungueltig", "Ungültige Karten", liste);
    body.append(el("p", "hint", "Diese gespeicherten Einträge sind ungültig und werden im Spiel nicht benutzt. Sie bleiben gespeichert, bis du sie löschst."));
    const ul = el("ul", "list cc-list");
    for (const k of ungueltig) {
      const li = el("li", "list-row item-card cc-item");
      const grund = validateCard(k)[0] ?? "Doppelte ID.";
      const roh = typeof k?.text === "string" && k.text ? k.text : JSON.stringify(k);
      const text = el("div", "item-card__main cc-text");
      text.append(el("p", "cc-main", kurz(roh, 160)), el("p", "hint", grund));
      const aktionen = el("div", "item-card__actions");
      aktionen.append(symbolKnopf("trash", "Eintrag löschen", async () => {
        if (!(await bestaetige({ titel: "Diesen Eintrag löschen?", text: kurz(roh, 120), ja: "Ja, löschen" }))) return;
        ungueltig = ungueltig.filter((x) => x !== k);
        sichereKarten();
        ungueltigAnsicht();
      }));
      li.append(text, aktionen);
      ul.append(li);
    }
    body.append(ul);
  }

  // ---------- Editor (Sheet) ----------
  function editor(vorhanden, text = "") {
    const istNeu = !vorhanden;
    if (vorhanden) spiel = SPIELE.find(([id]) => artenFuerSpiel(id).includes(vorhanden.art))?.[0] ?? spiel;
    let k = vorhanden ? { ...vorhanden } : newCard({ ...vorlage, art: arten().includes(vorlage.art) ? vorlage.art : arten()[0], text });
    let versucht = false;
    let h = null;

    const form = el("form", "form-sheet cc-editor");
    form.noValidate = true;
    const notiz = el("p", "hint--box sheet-note");
    notiz.setAttribute("role", "status");
    notiz.hidden = true;
    const spielSlot = el("div", "cc-gamebox");
    const ta = el("textarea", "input textarea");
    ta.rows = 4;
    ta.maxLength = MAX_TEXT + 50;
    ta.value = k.text;
    ta.placeholder = "Kartentext, z. B. {name}, was war dein peinlichster Moment?";
    ta.setAttribute("aria-label", "Kartentext");
    const zeichen = el("p", "hint cc-chars");

    const ersatz = el("div", "chips cc-ph");
    const einfuegen = (ph) => {
      const a = ta.selectionStart ?? ta.value.length;
      const b = ta.selectionEnd ?? a;
      ta.value = ta.value.slice(0, a) + ph + ta.value.slice(b);
      const pos = a + ph.length;
      ta.focus();
      ta.setSelectionRange(pos, pos);
      k.text = ta.value;
      if (ph === "{partner}" && k.art !== "aussage") k.typ = "partner";
      frisch();
    };
    for (const ph of ["{name}", "{partner}", "{zufall}"]) {
      const b = button(ph, () => einfuegen(ph), "btn chip");
      b.setAttribute("aria-label", `${ph} einfügen`);
      b.addEventListener("pointerdown", (ev) => ev.preventDefault()); // Tastatur/Cursor bleiben im Textfeld
      ersatz.append(b);
    }
    const textBlock = el("div", "cc-textblock");
    const zeile = el("div", "cc-textmeta");
    zeile.append(el("span", "hint", "Einfügen:"), zeichen);
    textBlock.append(ta, zeile, ersatz);

    const steuer = el("div", "cc-controls");
    const vorschau = el("div", "cc-preview");
    vorschau.setAttribute("aria-live", "polite");
    const fehler = el("ul", "errors cc-errors");
    fehler.setAttribute("role", "alert");

    ta.addEventListener("input", () => { k.text = ta.value; frisch(); });
    const set = (aenderung) => { k = { ...k, ...aenderung }; frisch(); };

    function spielAuswahl() {
      if (istNeu) {
        spielSlot.replaceChildren(spielWahl(() => {
          vorlage = { ...vorlage, art: undefined };
          k = newCard({ ...vorlage, art: arten()[0], text: k.text });
          versucht = false;
          frisch();
        }));
      } else {
        spielSlot.replaceChildren(el("p", "hint--box cc-game", SPIELE.find(([id]) => id === spiel)?.[1] ?? ""));
      }
    }

    function steuerung() {
      const knoepfe = [...steuer.querySelectorAll("button")];
      const fokusIndex = knoepfe.indexOf(document.activeElement);
      const aussage = k.art === "aussage";
      const teile = [];
      teile.push(feld("Art", seg(arten().map((a) => [a, ART_LABEL[a]]), k.art, (a) => set({ art: a }), { label: "Art" })));
      teile.push(feld("Stufe", seg(STUFEN, k.stufe, (v) => set({ stufe: v }), { flammen: true, label: "Stufe" }), k.stufe === 4 ? "Stufe 4 gilt nur mit eigenen Karten und wird in den Einstellungen freigeschaltet." : undefined));
      const typen = aussage ? ["solo", "gruppe"] : ["solo", "partner", "gruppe"];
      teile.push(feld("Typ", seg(typen.map((t) => [t, TYP_LABEL[t]]), k.typ, (t) => set({ typ: t }), { label: "Typ" }), aussage ? "Gruppe: gilt für alle" : "Partner: braucht {partner} im Text"));
      if (!aussage) {
        const wer = k.auszieh?.wer ?? null;
        const ausz = el("div", "cc-inline");
        ausz.append(seg([[null, "Aus"], ["name", "Ich"], ["partner", "Partner"]], wer, (w) => {
          if (w === null) { const { auszieh, ...rest } = k; k = rest; frisch(); return; }
          set({ auszieh: { wer: w, anzahl: k.auszieh?.anzahl ?? 1 }, typ: w === "partner" && k.typ === "solo" ? "partner" : k.typ });
        }, { label: "Ausziehen" }));
        if (k.auszieh) {
          const st = stepper({ value: k.auszieh.anzahl, min: 1, max: 3, onChange: (n) => set({ auszieh: { ...k.auszieh, anzahl: n } }) });
          const reihe = el("div", "cc-stepline");
          reihe.append(el("span", "", "Anzahl Kleidungsstücke"), st);
          ausz.append(reihe);
        }
        teile.push(feld("Ausziehen", ausz, "Wer zieht etwas aus?"));
        teile.push(feld("Timer", seg([[null, "Aus"], [30, "30 s"], [60, "60 s"], [120, "120 s"]], k.timer, (t) => set({ timer: t }), { label: "Timer" })));
        const nn = toggle({ label: "Nur wenn schon nackt", checked: !!k.nurNackt, onChange: (an) => { k = { ...k, nurNackt: an }; frisch(); } });
        nn.classList.add("cc-switchline");
        teile.push(nn);
      }
      const mins = el("div", "cc-stepline");
      mins.append(el("span", "opt__label", "Mindestens Spieler"), stepper({ value: k.minSpieler, min: 2, max: 10, onChange: (n) => set({ minSpieler: n }) }));
      teile.push(mins);
      steuer.replaceChildren(...teile);
      if (fokusIndex >= 0) steuer.querySelectorAll("button")[fokusIndex]?.focus?.({ preventScroll: true });
    }

    function normalisiert() {
      const out = { ...k, text: k.text.trim() };
      if (out.art === "aussage") { delete out.auszieh; delete out.nurNackt; out.timer = null; }
      if (!out.nurNackt) delete out.nurNackt;
      return out;
    }

    function frisch() {
      const aussage = k.art === "aussage";
      if (aussage && (k.auszieh || k.typ === "partner")) {
        const { auszieh, ...rest } = k;
        k = { ...rest, typ: k.typ === "partner" ? "solo" : k.typ };
      }
      spielAuswahl();
      zeichen.textContent = `${k.text.trim().length} / ${MAX_TEXT} Zeichen`;
      steuerung();
      const namen = vorschauNamen();
      const t = fillText(k.text.trim() || "Dein Kartentext erscheint hier.", { name: namen[0], partner: namen[1], zufall: namen[2] });
      const pv = el("div", "cc-pv");
      const kopfzeile = el("div", "cc-pv-head");
      kopfzeile.append(el("span", "label", "Vorschau"), flammen(k.stufe, { size: 16 }));
      pv.append(kopfzeile, el("p", "cc-pv-text", t), el("p", "muted small", `${kartenInfo(normalisiert()).join(" · ")} · ${stufeName(k.stufe)}`));
      vorschau.replaceChildren(pv);
      const errs = validateCard(normalisiert()).filter((m) => versucht || k.text.trim() || m !== "Bitte einen Text eingeben.");
      fehler.replaceChildren(...errs.map((m) => el("li", "", m)));
    }

    const speichern = (weiter) => {
      const karte = normalisiert();
      if (validateCard(karte).length) { versucht = true; frisch(); return; }
      vorlage = { art: karte.art, stufe: karte.stufe, typ: karte.typ, timer: karte.timer, minSpieler: karte.minSpieler };
      karten = istNeu ? [...karten, karte] : karten.map((x) => (x.id === karte.id ? karte : x));
      sichereKarten();
      if (weiter) {
        // Nächste Karte im selben Sheet: Merkmale bleiben, Text leer
        k = newCard({ ...vorlage, text: "" });
        versucht = false;
        ta.value = "";
        notiz.textContent = "Karte gespeichert. Die nächste kann folgen.";
        notiz.hidden = false;
        frisch();
        ta.focus({ preventScroll: true });
        form.parentElement?.scrollTo?.(0, 0);
      } else {
        hinweis = istNeu ? "Karte gespeichert." : "Änderungen gespeichert.";
        h.close();
      }
    };

    const ok = button("Speichern", () => speichern(false), "btn btn--primary");
    const aktionen = el("div", "form-sheet__actions form-sheet__actions--sticky");
    aktionen.append(istNeu ? button("Speichern & nächste", () => speichern(true), "btn") : button("Abbrechen", () => h.close(), "btn"), ok);
    form.append(notiz, spielSlot, textBlock, vorschau, fehler, steuer, aktionen);
    form.addEventListener("submit", (e) => e.preventDefault());
    frisch();
    h = sheet({ title: istNeu ? "Neue Karte" : "Karte bearbeiten", content: form, autofocus: false, onClose: () => liste() });
    if (istNeu) ta.focus({ preventScroll: true });
  }

  // ---------- Schnelleingabe (Sheet) ----------
  function bulk() {
    let d = { art: arten()[0], stufe: vorlage.stufe ?? 2, typ: vorlage.typ === "partner" && arten()[0] === "aussage" ? "solo" : vorlage.typ ?? "solo", timer: null, minSpieler: 2 };
    if (!arten().includes(d.art)) d.art = arten()[0];
    let h = null;
    const form = el("form", "form-sheet cc-editor");
    form.noValidate = true;
    const spielSlot = el("div", "cc-gamebox");
    const ta = el("textarea", "input textarea cc-bulk");
    ta.rows = 6;
    ta.placeholder = "{name}, was war dein peinlichster Moment?\nWer in der Runde küsst am besten?\n# Kommentar";
    ta.setAttribute("aria-label", "Karten, eine pro Zeile");
    const steuer = el("div", "cc-controls");
    const ergebnis = el("div", "cc-result");
    ergebnis.setAttribute("aria-live", "polite");
    const add = button("Hinzufügen", () => {
      const gueltig = parseBulk(ta.value, d).filter((c) => !validateCard(c).length);
      karten = [...karten, ...gueltig];
      sichereKarten();
      hinweis = `${gueltig.length} ${gueltig.length === 1 ? "Karte" : "Karten"} hinzugefügt.`;
      h.close();
    }, "btn btn--primary");

    const aktualisiere = () => {
      const aussage = d.art === "aussage";
      const knoepfe = [...steuer.querySelectorAll("button")];
      const fokusIndex = knoepfe.indexOf(document.activeElement);
      spielSlot.replaceChildren(spielWahl(() => {
        d = { ...d, art: arten()[0], typ: arten()[0] === "aussage" && d.typ === "partner" ? "solo" : d.typ };
        aktualisiere();
      }));
      steuer.replaceChildren(
        feld("Art", seg(arten().map((a) => [a, ART_LABEL[a]]), d.art, (a) => { d = { ...d, art: a, typ: a === "aussage" && d.typ === "partner" ? "solo" : d.typ }; aktualisiere(); }, { label: "Art" })),
        feld("Stufe", seg(STUFEN, d.stufe, (v) => { d = { ...d, stufe: v }; aktualisiere(); }, { flammen: true, label: "Stufe" })),
        feld("Typ", seg((aussage ? ["solo", "gruppe"] : ["solo", "partner", "gruppe"]).map((t) => [t, TYP_LABEL[t]]), d.typ, (t) => { d = { ...d, typ: t }; aktualisiere(); }, { label: "Typ" })),
      );
      if (fokusIndex >= 0) steuer.querySelectorAll("button")[fokusIndex]?.focus?.({ preventScroll: true });
      const karten2 = parseBulk(ta.value, d);
      const fehlerhaft = karten2.map((c) => [c, validateCard(c)]).filter(([, e]) => e.length);
      const gueltig = karten2.length - fehlerhaft.length;
      const teile = [el("p", "cc-count-big", `${gueltig} ${gueltig === 1 ? "Karte" : "Karten"} bereit`)];
      if (fehlerhaft.length) {
        teile.push(el("p", "hint", `${fehlerhaft.length} ${fehlerhaft.length === 1 ? "Zeile ist" : "Zeilen sind"} ungültig und ${fehlerhaft.length === 1 ? "wird" : "werden"} übersprungen:`));
        const ul = el("ul", "errors");
        for (const [c, e] of fehlerhaft.slice(0, 5)) ul.append(el("li", "", `„${kurz(c.text, 40)}“ – ${e[0]}`));
        teile.push(ul);
      }
      ergebnis.replaceChildren(...teile);
      add.disabled = gueltig === 0;
    };
    ta.addEventListener("input", aktualisiere);
    const aktionen = el("div", "form-sheet__actions form-sheet__actions--sticky");
    aktionen.append(button("Abbrechen", () => h.close(), "btn"), add);
    form.append(
      el("p", "hint", "Eine Karte pro Zeile. Zeilen mit # am Anfang und leere Zeilen werden ignoriert. Für Partner-Karten muss {partner} in jeder Zeile stehen."),
      spielSlot, ta, ergebnis, steuer, aktionen,
    );
    form.addEventListener("submit", (e) => e.preventDefault());
    aktualisiere();
    h = sheet({ title: "Schnelleingabe", content: form, autofocus: false, onClose: () => liste() });
    ta.focus({ preventScroll: true });
  }

  // ---------- Eigene Titel (Preisverleihung) ----------
  function titelAnsicht() {
    ansichtStart("titel", "Eigene Titel", liste);
    body.append(el("p", "hint", "Eigene Titel erscheinen in der Preisverleihung, über sie wird geheim abgestimmt."));
    if (!titel.length) {
      const leer = el("div", "glass empty-card");
      const disc = el("span", "icon-disc icon-disc--quiet icon-disc--lg");
      disc.append(icon("trophy", { size: 28 }));
      leer.append(disc, el("p", "empty-card__text", "Noch keine eigenen Titel."));
      body.append(leer);
    } else {
      const ul = el("ul", "list");
      for (const t of titel) {
        const li = el("li", "list-row");
        const text = el("span", "list-row__main");
        text.append(el("span", "cc-main", t.titel));
        if (t.beschreibung) text.append(el("span", "hint", t.beschreibung));
        li.append(text, symbolKnopf("trash", `Titel „${t.titel}“ entfernen`, async () => {
          if (!(await bestaetige({ titel: `„${t.titel}“ entfernen?`, text: "Der eigene Titel wird aus der Preisverleihung gelöscht.", ja: "Ja, entfernen" }))) return;
          titel = titel.filter((x) => x.id !== t.id);
          sichereTitel();
          titelAnsicht();
        }));
        ul.append(li);
      }
      body.append(ul);
    }
    const neu = el("button", "btn btn--primary");
    neu.type = "button";
    neu.append(icon("plus", { size: 20 }), el("span", "", "Titel hinzufügen"));
    neu.addEventListener("click", () => oeffneTitelSheet({
      onSpeichern: (t) => {
        titel = [...titel, t];
        sichereTitel();
        titelAnsicht();
      },
    }));
    footer.append(neu);
  }

  liste();
});
