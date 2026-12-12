// Eigene Karten: Liste, Editor, Schnelleingabe und eigene Preisverleihungs-Titel.
import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { store, persistent } from "../store.js";
import { fillText } from "../../core/deck.js";
import { stufeName } from "../components/card.js";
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
  [1, "1 Warm-up"],
  [2, "2 Flirt"],
  [3, "3 Heiß"],
  [4, "4 Ohne Grenzen (nur eigene, in Einstellungen freischalten)"],
];
const FALLBACK_NAMEN = ["Anna", "Ben", "Chris"];

function chips(options, value, onPick) {
  const row = el("div", "chips");
  for (const [v, label] of options) {
    const b = button(label, () => onPick(v), "btn chip");
    b.setAttribute("aria-pressed", String(v === value));
    row.append(b);
  }
  return row;
}

function feld(label, control, hint) {
  const r = el("div", "setup-row cc-row");
  const t = el("div", "setup-label");
  t.append(el("span", "label", label));
  if (hint) t.append(el("span", "muted small", hint));
  r.append(t, control);
  return r;
}

function stepper(value, min, max, onChange, unit = "") {
  const c = el("div", "counter");
  const minus = button("−", () => onChange(value - 1), "btn chip");
  const plus = button("+", () => onChange(value + 1), "btn chip");
  minus.setAttribute("aria-label", "weniger");
  plus.setAttribute("aria-label", "mehr");
  minus.disabled = value <= min;
  plus.disabled = value >= max;
  c.append(minus, el("span", "counter-value", `${value}${unit}`), plus);
  return c;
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
  const tags = [ART_LABEL[k.art], `Stufe ${k.stufe}`, TYP_LABEL[k.typ]];
  if (k.auszieh) tags.push(`${k.auszieh.wer === "partner" ? "Partner" : "Ich"} zieht ${k.auszieh.anzahl} aus`);
  if (k.timer) tags.push(`${k.timer} s`);
  if (k.nurNackt) tags.push("nur nackt");
  return tags;
}

registerScreen("eigene-karten", (root) => {
  const s = el("section", "screen cc-screen");
  root.append(s);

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
  let paket = null; // Kartenpaket: { modus: "export" } oder { modus: "import", pack, ungueltig }

  const arten = () => artenFuerSpiel(spiel);

  function sichern(key, wert) {
    if (!store.set(key, wert)) speicherFehler = true;
  }
  const sichereTitel = () => { if (!schreibeEigeneTitel(store, { gueltig: titel, ungueltig: ungueltigeTitel })) speicherFehler = true; };
  const sichereKarten = () => sichern(KEY, [...karten, ...ungueltig]);

  function kopf(text, zurueck) {
    const top = el("div", "row cc-top");
    top.append(button("Zurück", zurueck), el("h1", "", text));
    s.append(top);
    if (speicherFehler) {
      const w = el("p", "hint-bar", "Speichern nicht möglich – Backup erstellen");
      w.setAttribute("role", "alert");
      s.append(w);
    }
  }

  function tabs(onPick) {
    return chips(SPIELE, spiel, (v) => { spiel = v; onPick(); });
  }

  // ---------- Liste ----------
  function liste() {
    s.replaceChildren();
    kopf("Eigene Karten", () => go("home"));
    if (hinweis) {
      const h = el("p", "hint-bar", hinweis);
      h.setAttribute("role", "status");
      s.append(h);
      hinweis = "";
    }
    const panel = el("div", "panel panel--form cc-panel");
    if (ungueltig.length) {
      const z = el("div", "row cc-invalid");
      z.append(el("span", "form-error", `${ungueltig.length} ${ungueltig.length === 1 ? "Karte" : "Karten"} ungültig und ausgeblendet`), button("Anzeigen", ungueltigAnsicht, "btn mini-text"));
      panel.append(z);
    }
    panel.append(tabs(liste));

    const aktionen = el("div", "row");
    aktionen.append(
      button("Neue Karte", () => editor(null), "btn primary"),
      button("Schnelleingabe", () => bulk(), "btn"),
      button("Eigene Titel verwalten", () => titelAnsicht(), "btn"),
      button("Paket exportieren", () => { paket = { modus: "export" }; liste(); }, "btn"),
      paketWahl(),
    );
    panel.append(aktionen);
    if (paket) panel.append(paketBox());

    const suchfeld = el("input", "input");
    suchfeld.type = "search";
    suchfeld.placeholder = "Karten durchsuchen";
    suchfeld.setAttribute("aria-label", "Karten durchsuchen");
    suchfeld.value = suche;
    const ul = el("ul", "cc-list");
    const zaehler = el("p", "muted small");
    const fuelle = () => {
      const q = suche.trim().toLowerCase();
      const treffer = karten.filter((k) => arten().includes(k.art) && (!q || k.text.toLowerCase().includes(q)));
      const gesamt = karten.filter((k) => arten().includes(k.art)).length;
      zaehler.textContent = gesamt === 0 ? "Noch keine eigenen Karten für dieses Spiel." : `${treffer.length} von ${gesamt} Karten`;
      ul.replaceChildren(...treffer.map(zeile));
    };
    suchfeld.addEventListener("input", () => { suche = suchfeld.value; fuelle(); });
    panel.append(suchfeld, zaehler, ul);
    s.append(panel);
    fuelle();

    function zeile(k) {
      const li = el("li", `cc-item${k.aktiv ? "" : " off"}`);
      const bearbeite = (aenderung) => {
        karten = karten.map((x) => (x.id === k.id ? { ...x, ...aenderung } : x));
        sichereKarten();
        liste();
      };
      const text = el("div", "cc-text");
      text.append(el("span", "cc-main", kurz(k.text)), el("span", "muted small", kartenInfo(k).join(" · ")));
      const sw = button(k.aktiv ? "An" : "Aus", () => bearbeite({ aktiv: !k.aktiv }), "btn chip switch");
      sw.setAttribute("aria-pressed", String(k.aktiv));
      sw.setAttribute("aria-label", `Karte ${k.aktiv ? "ausschalten" : "einschalten"}: ${kurz(k.text, 40)}`);
      const edit = button("Bearbeiten", () => editor(k), "btn mini-text");
      const del = button("Löschen", () => {
        li.replaceChildren(
          el("span", "cc-main", "Diese Karte löschen?"),
          button("Abbrechen", () => fuelle(), "btn mini-text"),
          button("Ja, löschen", () => {
            karten = karten.filter((x) => x.id !== k.id);
            sichereKarten();
            liste();
          }, "btn mini-text primary"),
        );
        li.classList.add("confirm");
      }, "btn mini-text");
      li.append(text, sw, edit, del);
      return li;
    }
  }

  // ---------- Kartenpakete ----------
  function paketWahl() {
    const wahl = el("label", "btn file-pick");
    wahl.append(document.createTextNode("Paket importieren"));
    const input = el("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.setAttribute("aria-label", "Kartenpaket auswählen");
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
      if (r.ok) paket = { modus: "import", pack: r.pack, ungueltig: r.ungueltig };
      else {
        paket = null;
        hinweis = `${r.fehler} Es wurde nichts verändert.`;
      }
      liste();
    });
    wahl.append(input);
    return wahl;
  }

  function paketBox() {
    const box = el("div", "panel sv-preview");
    const abbrechen = button("Abbrechen", () => { paket = null; liste(); }, "btn");
    const row = el("div", "row");
    if (paket.modus === "export") {
      const eigene = karten.filter((k) => arten().includes(k.art));
      const spielName = SPIELE.find(([id]) => id === spiel)[1];
      box.append(el("strong", "", "Paket exportieren"), el("span", "muted", `${eigene.length} ${eigene.length === 1 ? "Karte" : "Karten"} für „${spielName}“ (nur gültige, mit allen Einstellungen).`));
      const input = el("input", "input");
      input.type = "text";
      input.maxLength = 60;
      input.value = standardName(spiel);
      input.setAttribute("aria-label", "Name des Pakets");
      const los = button("Exportieren", async () => {
        if (!eigene.length) { paket = null; hinweis = "Keine Karten zum Exportieren."; return liste(); }
        const name = input.value.trim() || standardName(spiel);
        const dateiName = `insideme-paket-${name.toLowerCase().replace(/[^a-z0-9äöüß]+/g, "-").replace(/^-|-$/g, "") || "karten"}.json`;
        const r = await speichereDatei(dateiName, JSON.stringify(exportPack(eigene, name), null, 2));
        paket = null;
        hinweis = r === "fehler" ? "Das Paket konnte nicht exportiert werden." : r === "abgebrochen" ? "Export abgebrochen." : r === "geteilt" ? "Paket geteilt." : `Paket „${dateiName}“ wurde heruntergeladen.`;
        liste();
      }, "btn primary");
      row.append(abbrechen, los);
      box.append(input, row);
    } else {
      const n = paket.pack.karten.length;
      box.append(el("strong", "", `Paket „${paket.pack.name}“`), el("span", "", `${n} ${n === 1 ? "Karte" : "Karten"}${paket.ungueltig ? ` · ${paket.ungueltig} ungültige übersprungen` : ""}`));
      const los = button("Hinzufügen", () => {
        const r = importPack(store, paket.pack);
        paket = null;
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
      }, "btn primary");
      row.append(abbrechen, los);
      box.append(row);
    }
    return box;
  }

  // ---------- Ungültige Einträge ----------
  function ungueltigAnsicht() {
    if (!ungueltig.length) { liste(); return; }
    s.replaceChildren();
    kopf("Ungültige Karten", liste);
    const panel = el("div", "panel panel--form cc-panel");
    panel.append(el("p", "muted", "Diese gespeicherten Einträge sind ungültig und werden im Spiel nicht benutzt. Sie bleiben gespeichert, bis du sie löschst."));
    const ul = el("ul", "cc-list");
    for (const k of ungueltig) {
      const li = el("li", "cc-item");
      const grund = validateCard(k)[0] ?? "Doppelte ID.";
      const roh = typeof k?.text === "string" && k.text ? k.text : JSON.stringify(k);
      const text = el("div", "cc-text");
      text.append(el("span", "cc-main", kurz(roh, 160)), el("span", "muted small", grund));
      li.append(text, button("Löschen", () => {
        li.replaceChildren(
          el("span", "cc-main", "Diesen Eintrag löschen?"),
          button("Abbrechen", ungueltigAnsicht, "btn mini-text"),
          button("Ja, löschen", () => { ungueltig = ungueltig.filter((x) => x !== k); sichereKarten(); ungueltigAnsicht(); }, "btn mini-text primary"),
        );
        li.classList.add("confirm");
      }, "btn mini-text"));
      ul.append(li);
    }
    panel.append(ul);
    s.append(panel);
  }

  // ---------- Editor ----------
  function editor(vorhanden, text = "") {
    const istNeu = !vorhanden;
    let k = vorhanden ? { ...vorhanden } : newCard({ ...vorlage, art: arten().includes(vorlage.art) ? vorlage.art : arten()[0], text });
    let versucht = false;
    s.replaceChildren();
    if (vorhanden) spiel = SPIELE.find(([id]) => artenFuerSpiel(id).includes(vorhanden.art))?.[0] ?? spiel;
    kopf(istNeu ? "Neue Karte" : "Karte bearbeiten", liste);

    const panel = el("div", "panel panel--form cc-panel");
    if (istNeu) panel.append(tabs(() => { vorlage = { ...vorlage, art: undefined }; editor(null, k.text); }));
    else panel.append(el("p", "hint-bar cc-game", SPIELE.find(([id]) => id === spiel)?.[1] ?? ""));

    const ta = el("textarea", "input textarea");
    ta.rows = 4;
    ta.maxLength = MAX_TEXT + 50;
    ta.value = k.text;
    ta.placeholder = "Kartentext, z. B. {name}, was war dein peinlichster Moment?";
    ta.setAttribute("aria-label", "Kartentext");
    const zeichen = el("p", "muted small cc-count");

    const ersatz = el("div", "row cc-ph");
    ersatz.append(el("span", "label", "Einfügen:"));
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
      b.addEventListener("pointerdown", (ev) => ev.preventDefault()); // Tastatur/Cursor bleiben im Textfeld
      ersatz.append(b);
    }
    panel.append(ta, zeichen, ersatz);

    const steuer = el("div", "cc-controls");
    const vorschau = el("div", "cc-preview");
    vorschau.setAttribute("aria-live", "polite");
    const fehler = el("ul", "errors cc-errors");
    fehler.setAttribute("role", "alert");
    panel.append(steuer, vorschau, fehler);

    ta.addEventListener("input", () => { k.text = ta.value; frisch(); });

    const set = (aenderung) => { k = { ...k, ...aenderung }; frisch(); };

    function steuerung() {
      const aussage = k.art === "aussage";
      const teile = [];
      teile.push(feld("Art", chips(arten().map((a) => [a, ART_LABEL[a]]), k.art, (a) => set({ art: a }))));
      teile.push(feld("Stufe", chips(STUFEN, k.stufe, (v) => set({ stufe: v }))));
      const typen = aussage ? ["solo", "gruppe"] : ["solo", "partner", "gruppe"];
      teile.push(feld("Typ", chips(typen.map((t) => [t, TYP_LABEL[t]]), k.typ, (t) => set({ typ: t })), aussage ? "Gruppe: gilt für alle" : "Partner: braucht {partner} im Text"));
      if (!aussage) {
        const wer = k.auszieh?.wer ?? null;
        const ausz = el("div", "cc-inline");
        ausz.append(chips([[null, "Aus"], ["name", "Ich"], ["partner", "Partner"]], wer, (w) => {
          if (w === null) { const { auszieh, ...rest } = k; k = rest; frisch(); return; }
          set({ auszieh: { wer: w, anzahl: k.auszieh?.anzahl ?? 1 }, typ: w === "partner" && k.typ === "solo" ? "partner" : k.typ });
        }));
        if (k.auszieh) ausz.append(stepper(k.auszieh.anzahl, 1, 3, (n) => set({ auszieh: { ...k.auszieh, anzahl: Math.max(1, Math.min(3, n)) } }), " Teil(e)"));
        teile.push(feld("Ausziehen", ausz, "Wer zieht etwas aus?"));
        teile.push(feld("Timer", chips([[null, "Aus"], [30, "30 s"], [60, "60 s"], [120, "120 s"]], k.timer, (t) => set({ timer: t }))));
        const nn = button(k.nurNackt ? "An" : "Aus", () => set({ nurNackt: !k.nurNackt }), "btn chip switch");
        nn.setAttribute("aria-pressed", String(!!k.nurNackt));
        nn.setAttribute("aria-label", `Nur wenn nackt: ${k.nurNackt ? "an" : "aus"}`);
        teile.push(feld("Nur wenn schon nackt", nn));
      }
      teile.push(feld("Mindestens Spieler", stepper(k.minSpieler, 2, 10, (n) => set({ minSpieler: Math.max(2, Math.min(10, n)) }))));
      steuer.replaceChildren(...teile);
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
      zeichen.textContent = `${k.text.trim().length} / ${MAX_TEXT} Zeichen`;
      steuerung();
      const namen = vorschauNamen();
      const text = fillText(k.text.trim() || "Dein Kartentext erscheint hier.", { name: namen[0], partner: namen[1], zufall: namen[2] });
      const pv = el("div", "cc-pv");
      pv.append(el("span", "label", "Vorschau"), el("p", "cc-pv-text", text), el("p", "muted small", kartenInfo(normalisiert()).join(" · ") + ` · ${stufeName(k.stufe)}`));
      vorschau.replaceChildren(pv);
      const errs = validateCard(normalisiert()).filter((m) => versucht || k.text.trim() || m !== "Bitte einen Text eingeben.");
      fehler.replaceChildren(...errs.map((m) => el("li", "", m)));
    }

    const nav = el("div", "row nav");
    const speichern = (weiter) => {
      const karte = normalisiert();
      if (validateCard(karte).length) { versucht = true; frisch(); return; }
      vorlage = { art: karte.art, stufe: karte.stufe, typ: karte.typ, timer: karte.timer, minSpieler: karte.minSpieler };
      karten = istNeu ? [...karten, karte] : karten.map((x) => (x.id === karte.id ? karte : x));
      sichereKarten();
      if (weiter) {
        hinweis = "";
        editor(null);
        const t = s.querySelector("textarea");
        t?.focus();
      } else {
        hinweis = istNeu ? "Karte gespeichert." : "Änderungen gespeichert.";
        liste();
      }
    };
    nav.append(button("Abbrechen", liste), ...(istNeu ? [button("Speichern & nächste", () => speichern(true), "btn")] : []), button("Speichern", () => speichern(false), "btn primary big"));
    s.append(panel, nav);
    frisch();
    if (istNeu) ta.focus({ preventScroll: true });
  }

  // ---------- Schnelleingabe ----------
  function bulk() {
    s.replaceChildren();
    kopf("Schnelleingabe", liste);
    let d = { art: arten()[0], stufe: vorlage.stufe ?? 2, typ: vorlage.typ === "partner" && arten()[0] === "aussage" ? "solo" : vorlage.typ ?? "solo", timer: null, minSpieler: 2 };
    if (!arten().includes(d.art)) d.art = arten()[0];
    const panel = el("div", "panel panel--form cc-panel");
    panel.append(tabs(() => bulk()));
    panel.append(el("p", "muted", "Eine Karte pro Zeile. Zeilen mit # am Anfang und leere Zeilen werden ignoriert. Für Partner-Karten muss {partner} in jeder Zeile stehen."));
    const ta = el("textarea", "input textarea cc-bulk");
    ta.rows = 8;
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
      liste();
    }, "btn primary big");

    const aktualisiere = () => {
      const aussage = d.art === "aussage";
      steuer.replaceChildren(
        feld("Art", chips(arten().map((a) => [a, ART_LABEL[a]]), d.art, (a) => { d = { ...d, art: a, typ: a === "aussage" && d.typ === "partner" ? "solo" : d.typ }; aktualisiere(); })),
        feld("Stufe", chips(STUFEN, d.stufe, (v) => { d = { ...d, stufe: v }; aktualisiere(); })),
        feld("Typ", chips((aussage ? ["solo", "gruppe"] : ["solo", "partner", "gruppe"]).map((t) => [t, TYP_LABEL[t]]), d.typ, (t) => { d = { ...d, typ: t }; aktualisiere(); })),
      );
      const karten2 = parseBulk(ta.value, d);
      const fehlerhaft = karten2.map((c) => [c, validateCard(c)]).filter(([, e]) => e.length);
      const gueltig = karten2.length - fehlerhaft.length;
      const teile = [el("p", "cc-count-big", `${gueltig} ${gueltig === 1 ? "Karte" : "Karten"} bereit`)];
      if (fehlerhaft.length) {
        teile.push(el("p", "", `${fehlerhaft.length} ${fehlerhaft.length === 1 ? "Zeile ist" : "Zeilen sind"} ungültig und ${fehlerhaft.length === 1 ? "wird" : "werden"} übersprungen:`));
        const ul = el("ul", "errors");
        for (const [c, e] of fehlerhaft.slice(0, 5)) ul.append(el("li", "", `„${kurz(c.text, 40)}“ – ${e[0]}`));
        teile.push(ul);
      }
      ergebnis.replaceChildren(...teile);
      add.disabled = gueltig === 0;
    };
    ta.addEventListener("input", aktualisiere);
    panel.append(ta, steuer, ergebnis);
    const nav = el("div", "row nav");
    nav.append(button("Abbrechen", liste), add);
    s.append(panel, nav);
    aktualisiere();
    ta.focus({ preventScroll: true });
  }

  // ---------- Eigene Titel (Preisverleihung) ----------
  function titelAnsicht() {
    s.replaceChildren();
    kopf("Eigene Titel", liste);
    const panel = el("div", "panel panel--form cc-panel");
    panel.append(el("p", "muted", "Eigene Titel erscheinen in der Preisverleihung, über sie wird geheim abgestimmt."));
    const ul = el("ul", "award-list");
    const fuelle = () => {
      if (!titel.length) { ul.replaceChildren(el("li", "muted", "Noch keine eigenen Titel.")); return; }
      ul.replaceChildren(...titel.map((t) => {
        const li = el("li", "award-list-item");
        li.append(el("span", "", t.beschreibung ? `${t.titel} – ${t.beschreibung}` : t.titel));
        li.append(button("Entfernen", () => {
          li.replaceChildren(
            el("span", "", `„${t.titel}“ entfernen?`),
            button("Abbrechen", fuelle, "btn mini-text"),
            button("Ja, entfernen", () => { titel = titel.filter((x) => x.id !== t.id); sichereTitel(); titelAnsicht(); }, "btn mini-text primary"),
          );
        }, "btn mini-text"));
        return li;
      }));
    };
    panel.append(ul);
    const form = el("form", "award-form");
    form.setAttribute("novalidate", "");
    const f1 = el("label", "field");
    const i1 = el("input", "input");
    i1.type = "text"; i1.maxLength = 40; i1.placeholder = "z. B. Beste Tanzeinlage";
    f1.append(el("span", "label", "Neuer Titel"), i1);
    const f2 = el("label", "field");
    const i2 = el("input", "input");
    i2.type = "text"; i2.maxLength = 80;
    f2.append(el("span", "label", "Beschreibung (optional)"), i2);
    const err = el("p", "form-error");
    err.setAttribute("role", "alert");
    form.append(f1, f2, err, button("Titel hinzufügen", () => form.requestSubmit(), "btn primary"));
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const name = i1.value.trim();
      if (!name) { err.textContent = "Bitte einen Titel eingeben."; return; }
      titel = [...titel, { id: `eigen-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, titel: name, beschreibung: i2.value.trim(), regel: "abstimmung" }];
      sichereTitel();
      titelAnsicht();
    });
    panel.append(form);
    s.append(panel);
    fuelle();
  }

  liste();
});
