// Preisverleihung: geheime Abstimmung reihum, Titel einzeln aufdecken, Übersicht.
import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { store } from "../store.js";
import { clearAutosave } from "../../core/saves.js";
import { computeAwards, abstimmungMoeglich, ladeEigeneTitel, schreibeEigeneTitel } from "../../core/awards.js";
import { startConfetti } from "../components/confetti.js";
import { bewegungErlaubt } from "../theme.js";

const DRUMROLL_MS = 2200;
const MAX_LEN = 40;

const nameVon = (session, id) => session.spieler.find((p) => p.id === id)?.name ?? id;
const gewinnerText = (session, ids) => ids.map((id) => nameVon(session, id)).join(" & ");

registerScreen("awards", (root, params) => {
  const session = params?.session;
  if (!session?.spieler?.length) {
    const p = el("div", "panel narrow");
    p.append(el("h1", "", "Keine Spieldaten"), el("p", "", "Für die Preisverleihung fehlt ein Spielstand."), button("Zur Startseite", () => go("home"), "btn primary"));
    const s = el("section", "screen center");
    s.append(p);
    root.append(s);
    return;
  }
  let titel = [];
  const geladeneTitel = ladeEigeneTitel(store);
  let eigene = geladeneTitel.gueltig;
  const ungueltigeTitel = geladeneTitel.ungueltig; // bleibt beim Speichern erhalten
  const speichereTitel = () => schreibeEigeneTitel(store, { gueltig: eigene, ungueltig: ungueltigeTitel });
  const darfAbstimmen = abstimmungMoeglich(session);
  let stimmen = {};
  let ergebnisse = [];
  const timers = new Set();
  let stopConfetti = () => {};
  let weg = false;

  const screen = el("section", "screen awards-screen");
  root.append(screen);
  const warte = (fn, ms) => {
    const t = setTimeout(() => {
      timers.delete(t);
      if (!weg) fn();
    }, ms);
    timers.add(t);
  };
  const zeige = (...kinder) => {
    stopConfetti();
    stopConfetti = () => {};
    for (const t of timers) clearTimeout(t);
    timers.clear();
    screen.replaceChildren(...kinder);
    window.scrollTo(0, 0);
  };
  const alleTitel = () => [...titel, ...eigene];
  const abstimmTitel = () => (darfAbstimmen ? alleTitel().filter((t) => t.regel === "abstimmung") : []);

  // ---------- 1. Einführung + eigene Titel ----------
  function intro() {
    const abst = abstimmTitel();
    const kopf = el("h1", "title", "Preisverleihung");
    const panel = el("div", "panel panel--form narrow awards-panel");
    if (!darfAbstimmen) {
      panel.append(el("p", "", "Gleich werden die Titel des Abends vergeben."), el("p", "muted award-note", "Abstimmung ab 3 Personen"));
      const nav = el("div", "row nav");
      nav.append(button("Titel aufdecken", () => aufdecken(), "btn primary big"));
      zeige(kopf, panel, nav);
      return;
    }
    panel.append(el("p", "", "Gleich werden die Titel des Abends vergeben. Über einige stimmt ihr geheim ab – jeder für jemand anderen als sich selbst."));
    const liste = el("ul", "award-list");
    for (const t of abst) {
      const li = el("li", "award-list-item");
      li.append(el("span", "", t.titel));
      if (t.id.startsWith("eigen-")) {
        const x = button("Entfernen", () => {
          li.replaceChildren(
            el("span", "", `„${t.titel}“ entfernen?`),
            button("Abbrechen", () => intro(), "btn mini-text"),
            button("Ja, entfernen", () => {
              eigene = eigene.filter((e) => e.id !== t.id);
              speichereTitel();
              intro();
            }, "btn mini-text primary"),
          );
        }, "btn mini-text");
        x.setAttribute("aria-label", `Titel „${t.titel}“ entfernen`);
        li.append(x);
      }
      liste.append(li);
    }
    panel.append(liste);

    const form = el("form", "award-form");
    form.setAttribute("novalidate", "");
    const f1 = el("label", "field");
    f1.append(el("span", "label", "Eigener Titel"));
    const inTitel = el("input", "input");
    inTitel.type = "text";
    inTitel.maxLength = MAX_LEN;
    inTitel.placeholder = "z. B. Beste Tanzeinlage";
    f1.append(inTitel);
    const f2 = el("label", "field");
    f2.append(el("span", "label", "Beschreibung (optional)"));
    const inBeschr = el("input", "input");
    inBeschr.type = "text";
    inBeschr.maxLength = 80;
    f2.append(inBeschr);
    const fehler = el("p", "form-error");
    fehler.setAttribute("role", "alert");
    const add = button("Titel hinzufügen", () => form.requestSubmit(), "btn");
    form.append(f1, f2, fehler, add);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = inTitel.value.trim();
      if (!name) {
        fehler.textContent = "Bitte einen Titel eingeben.";
        return;
      }
      eigene = [...eigene, { id: `eigen-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, titel: name, beschreibung: inBeschr.value.trim(), regel: "abstimmung" }];
      speichereTitel();
      intro();
    });
    panel.append(form);

    const nav = el("div", "row nav");
    nav.append(
      button("Ohne Abstimmung", () => aufdecken(), "btn"),
      button("Abstimmung starten", () => weiterstimmen(0), "btn primary big"),
    );
    zeige(kopf, panel, nav);
  }

  // ---------- 2./3. Geheime Abstimmung ----------
  function weiterstimmen(i) {
    if (i >= session.spieler.length) return aufdecken();
    const person = session.spieler[i];
    const panel = el("div", "panel narrow handoff");
    panel.append(el("h1", "", `Gib das iPad an ${person.name}`), el("p", "muted", "Nur anschauen, wer dran ist – die Wahl bleibt geheim."));
    zeige(panel, button(`Ich bin ${person.name}`, () => waehlen(i), "btn primary big"));
  }

  function waehlen(i) {
    const person = session.spieler[i];
    const titelListe = abstimmTitel();
    const wahl = {};
    const kopf = el("h1", "title", `${person.name}, deine Stimmen`);
    const panel = el("div", "panel panel--form vote-panel");
    const fertig = button(i + 1 < session.spieler.length ? "Weiter" : "Fertig", () => {
      for (const t of titelListe) (stimmen[t.id] ??= []).push({ von: person.id, fuer: wahl[t.id] });
      weiterstimmen(i + 1);
    }, "btn primary big");
    fertig.disabled = titelListe.length > 0;
    for (const t of titelListe) {
      const block = el("div", "vote-block");
      block.append(el("h2", "", t.titel));
      if (t.beschreibung) block.append(el("p", "muted", t.beschreibung));
      const chips = el("div", "chips");
      for (const p of session.spieler) {
        if (p.id === person.id) continue;
        const b = button(p.name, () => {
          wahl[t.id] = p.id;
          for (const c of chips.children) c.setAttribute("aria-pressed", String(c === b));
          fertig.disabled = !titelListe.every((x) => wahl[x.id]);
        }, "btn chip");
        b.setAttribute("aria-pressed", "false");
        chips.append(b);
      }
      block.append(chips);
      panel.append(block);
    }
    const nav = el("div", "row nav");
    nav.append(fertig);
    zeige(kopf, panel, nav);
  }

  // ---------- 4. Aufdecken ----------
  function aufdecken() {
    ergebnisse = computeAwards(session, alleTitel(), stimmen);
    if (ergebnisse.length === 0) return uebersicht();
    titelAufdecken(0);
  }

  function titelAufdecken(k) {
    const r = ergebnisse[k];
    const t = alleTitel().find((x) => x.id === r.titelId);
    const bühne = el("div", "panel stage");
    bühne.append(el("p", "stage-count muted", `Titel ${k + 1} von ${ergebnisse.length}`), el("h1", "stage-title", r.titel));
    if (t?.beschreibung) bühne.append(el("p", "stage-desc", t.beschreibung));
    const slot = el("div", "stage-slot");
    slot.setAttribute("aria-live", "polite");
    bühne.append(slot);

    const letzter = k + 1 >= ergebnisse.length;
    const weiter = button(letzter ? "Zur Übersicht" : "Nächster Titel", () => (letzter ? uebersicht() : titelAufdecken(k + 1)), "btn primary big");
    weiter.hidden = true;
    const nav = el("div", "row nav");
    const skip = button("Alle überspringen", () => uebersicht(), "btn");
    nav.append(skip, weiter);

    const enthuelle = () => {
      slot.replaceChildren();
      const sieger = el("div", "winner reveal-pop");
      sieger.append(el("p", "winner-name", gewinnerText(session, r.gewinner)));
      if (r.gewinner.length > 1) sieger.append(el("p", "winner-shared muted", "geteilt"));
      slot.append(sieger);
      weiter.hidden = false;
      weiter.focus({ preventScroll: true });
      stopConfetti = startConfetti();
    };
    zeige(bühne, nav);
    if (!bewegungErlaubt()) return enthuelle();
    const wirbel = el("p", "drumroll", "Und der Titel geht an");
    wirbel.append(el("span", "dots", "…"));
    slot.append(wirbel);
    warte(enthuelle, DRUMROLL_MS);
  }

  // ---------- 5. Übersicht ----------
  function uebersicht() {
    const kopf = el("h1", "title", "Die Titel des Abends");
    const liste = el("div", "overview");
    if (ergebnisse.length === 0) {
      liste.append(el("p", "panel narrow center-text", "Diesmal wurde kein Titel vergeben – spielt einfach noch eine Runde!"));
    }
    for (const r of ergebnisse) {
      const karte = el("div", "panel award-card");
      karte.append(el("span", "award-card-title", r.titel), el("span", "award-card-winner", gewinnerText(session, r.gewinner)));
      liste.append(karte);
    }
    const nav = el("div", "row nav");
    nav.append(button("Zur Startseite", () => { clearAutosave(store); go("home"); }, "btn primary big")); // Spiel ist zu Ende: kein „Fortsetzen“ mehr
    zeige(kopf, liste, nav);
  }

  // Titel laden, dann starten.
  screen.append(el("p", "muted center-text", "Einen Moment …"));
  fetch("./data/awards.json")
    .then((res) => {
      if (!res.ok) throw new Error("Titel konnten nicht geladen werden");
      return res.json();
    })
    .then((daten) => {
      if (weg) return;
      titel = daten;
      intro();
    })
    .catch((err) => {
      if (weg) return;
      const p = el("div", "panel narrow");
      p.append(el("p", "", String(err?.message ?? err)), button("Zur Startseite", () => go("home"), "btn primary"));
      zeige(p);
    });

  return () => {
    weg = true;
    stopConfetti();
    for (const t of timers) clearTimeout(t);
  };
});
