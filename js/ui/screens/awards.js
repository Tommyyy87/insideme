// Preisverleihung: geheime Abstimmung reihum, Titel einzeln aufdecken, Übersicht.
import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { icon } from "../icons.js";
import { screen } from "../layout.js";
import { store } from "../store.js";
import { bestaetige } from "../bestaetigen.js";
import { oeffneTitelSheet } from "../titel-form.js";
import { anfangsbuchstabe } from "../components/player-strip.js";
import { clearAutosave } from "../../core/saves.js";
import { computeAwards, abstimmungMoeglich, ladeEigeneTitel, schreibeEigeneTitel } from "../../core/awards.js";
import { startConfetti } from "../components/confetti.js";
import { bewegungErlaubt } from "../theme.js";

const DRUMROLL_MS = 2200;

const nameVon = (session, id) => session.spieler.find((p) => p.id === id)?.name ?? id;
const gewinnerText = (session, ids) => ids.map((id) => nameVon(session, id)).join(" & ");

function infoKarte(symbol, titel, text) {
  const k = el("div", "glass info-card awards-note");
  const kopf = el("div", "info-card__head");
  const disc = el("span", "icon-disc icon-disc--quiet");
  disc.append(icon(symbol, { size: 24 }));
  const t = el("div", "info-card__text");
  t.append(el("p", "info-card__title", titel));
  if (text) t.append(el("p", "hint", text));
  kopf.append(disc, t);
  k.append(kopf);
  return k;
}

registerScreen("awards", (root, params) => {
  const session = params?.session;
  const ui = screen({ title: "Preisverleihung" });
  ui.root.classList.add("awards-screen");
  ui.body.classList.add("app-body--col");
  root.append(ui.root);
  const titelZeile = ui.root.querySelector(".app-title");
  const zeigeUnten = (...kinder) => ui.footer.replaceChildren(...kinder);

  if (!session?.spieler?.length) {
    titelZeile.textContent = "Keine Spieldaten";
    ui.body.append(infoKarte("trophy", "Keine Spieldaten", "Für die Preisverleihung fehlt ein Spielstand."));
    zeigeUnten(button("Zur Startseite", () => go("home"), "btn btn--primary"));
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

  const warte = (fn, ms) => {
    const t = setTimeout(() => {
      timers.delete(t);
      if (!weg) fn();
    }, ms);
    timers.add(t);
  };
  /** Ersetzt Kopfzeilen-Titel, Inhalt und feste Leiste. modus: "buehne" zentriert den Inhalt. */
  const zeige = ({ titel: kopf, body = [], footer = [], modus = "" }) => {
    stopConfetti();
    stopConfetti = () => {};
    for (const t of timers) clearTimeout(t);
    timers.clear();
    titelZeile.textContent = kopf;
    ui.body.className = `app-body app-body--col${modus ? ` app-body--${modus}` : ""}`;
    ui.body.replaceChildren(...body);
    zeigeUnten(...footer);
    ui.body.scrollTop = 0;
  };
  const alleTitel = () => [...titel, ...eigene];
  const abstimmTitel = () => (darfAbstimmen ? alleTitel().filter((t) => t.regel === "abstimmung") : []);

  // ---------- 1. Einführung + eigene Titel ----------
  function intro() {
    const abst = abstimmTitel();
    const hero = el("div", "glass award-hero");
    const disc = el("span", "icon-disc icon-disc--quiet icon-disc--xl");
    disc.append(icon("trophy", { size: 36 }));
    hero.append(disc);
    if (!darfAbstimmen) {
      hero.append(el("p", "award-hero__text", "Gleich werden die Titel des Abends vergeben."), el("p", "hint award-note", "Abstimmung ab 3 Personen"));
      zeige({ titel: "Preisverleihung", body: [hero], footer: [button("Titel aufdecken", () => aufdecken(), "btn btn--primary")] });
      return;
    }
    hero.append(el("p", "award-hero__text", "Gleich werden die Titel des Abends vergeben. Über einige stimmt ihr geheim ab – jeder für jemand anderen als sich selbst."));

    const kopf = el("h2", "section-title", "Titel zur Abstimmung");
    const liste = el("ul", "list glass-list award-list");
    for (const t of abst) {
      const li = el("li", "award-list-item");
      const text = el("span", "list-row__main");
      text.append(el("span", "award-list-item__title", t.titel));
      if (t.beschreibung) text.append(el("span", "hint", t.beschreibung));
      li.append(text);
      if (t.id.startsWith("eigen-")) {
        const x = el("button", "btn btn--ghost btn--icon");
        x.type = "button";
        x.setAttribute("aria-label", `Titel „${t.titel}“ entfernen`);
        x.append(icon("trash", { size: 20 }));
        x.addEventListener("click", async () => {
          if (!(await bestaetige({ titel: `„${t.titel}“ entfernen?`, text: "Der eigene Titel wird aus der Liste gelöscht.", ja: "Ja, entfernen" }))) return;
          eigene = eigene.filter((e) => e.id !== t.id);
          speichereTitel();
          intro();
        });
        li.append(x);
      }
      liste.append(li);
    }
    const neu = el("button", "btn btn--dashed add-title");
    neu.type = "button";
    neu.append(icon("plus", { size: 20 }), el("span", "", "Eigener Titel"));
    neu.addEventListener("click", () => oeffneTitelSheet({
      onSpeichern: (t) => {
        eigene = [...eigene, t];
        speichereTitel();
        intro();
      },
    }));

    zeige({
      titel: "Preisverleihung",
      body: [hero, kopf, liste, neu],
      footer: [button("Ohne Abstimmung", () => aufdecken(), "btn"), button("Abstimmung starten", () => weiterstimmen(0), "btn btn--primary")],
    });
  }

  // ---------- 2./3. Geheime Abstimmung ----------
  function weiterstimmen(i) {
    if (i >= session.spieler.length) return aufdecken();
    const person = session.spieler[i];
    const box = el("div", "handoff");
    box.append(el("span", "avatar handoff__avatar", anfangsbuchstabe(person.name)));
    const h = el("h2", "handoff__text");
    h.append(el("span", "handoff__lead", "Gib das iPad an "), el("span", "handoff__name", person.name));
    box.append(h, el("p", "hint handoff__hint", "Nur anschauen, wer dran ist – die Wahl bleibt geheim."));
    zeige({
      titel: `Stimme ${i + 1} von ${session.spieler.length}`,
      body: [box],
      footer: [button(`Ich bin ${person.name}`, () => waehlen(i), "btn btn--primary")],
      modus: "buehne",
    });
  }

  function waehlen(i) {
    const person = session.spieler[i];
    const titelListe = abstimmTitel();
    const wahl = {};
    const fertig = button(i + 1 < session.spieler.length ? "Weiter" : "Fertig", () => {
      for (const t of titelListe) (stimmen[t.id] ??= []).push({ von: person.id, fuer: wahl[t.id] });
      weiterstimmen(i + 1);
    }, "btn btn--primary");
    fertig.disabled = titelListe.length > 0;
    const bloecke = titelListe.map((t) => {
      const block = el("section", "glass vote-block");
      block.append(el("h2", "vote-block__title", t.titel));
      if (t.beschreibung) block.append(el("p", "hint", t.beschreibung));
      const raster = el("div", "vote-grid");
      raster.setAttribute("role", "group");
      raster.setAttribute("aria-label", t.titel);
      for (const p of session.spieler) {
        if (p.id === person.id) continue;
        const b = el("button", "vote-pick");
        b.type = "button";
        b.setAttribute("aria-pressed", "false");
        b.append(el("span", "avatar", anfangsbuchstabe(p.name)), el("span", "vote-pick__name", p.name));
        b.addEventListener("click", () => {
          wahl[t.id] = p.id;
          for (const c of raster.children) c.setAttribute("aria-pressed", String(c === b));
          fertig.disabled = !titelListe.every((x) => wahl[x.id]);
        });
        raster.append(b);
      }
      block.append(raster);
      return block;
    });
    zeige({ titel: `${person.name}, deine Stimmen`, body: bloecke, footer: [fertig] });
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
    const buehne = el("div", "glass stage");
    const pips = el("div", "stage-pips");
    pips.setAttribute("role", "img");
    pips.setAttribute("aria-label", `Titel ${k + 1} von ${ergebnisse.length}`);
    ergebnisse.forEach((_, n) => pips.append(el("span", `stage-pip${n < k ? " done" : n === k ? " now" : ""}`)));
    const pokal = el("span", "icon-disc icon-disc--xl stage-trophy");
    pokal.append(icon("trophy", { size: 40 }));
    buehne.append(pips, pokal, el("h2", "stage-title", r.titel));
    if (t?.beschreibung) buehne.append(el("p", "stage-desc", t.beschreibung));
    const slot = el("div", "stage-slot");
    slot.setAttribute("aria-live", "polite");
    buehne.append(slot);

    const letzter = k + 1 >= ergebnisse.length;
    const weiter = button(letzter ? "Zur Übersicht" : "Nächster Titel", () => (letzter ? uebersicht() : titelAufdecken(k + 1)), "btn btn--primary");
    weiter.hidden = true;
    const skip = button("Alle überspringen", () => uebersicht(), "btn");

    const enthuelle = () => {
      slot.replaceChildren();
      buehne.classList.remove("is-waiting");
      buehne.classList.add("is-revealed");
      const sieger = el("div", "winner reveal-pop");
      sieger.append(el("p", "winner-name", gewinnerText(session, r.gewinner)));
      if (r.gewinner.length > 1) sieger.append(el("p", "winner-shared", "geteilt"));
      slot.append(sieger);
      weiter.hidden = false;
      weiter.focus({ preventScroll: true });
      stopConfetti = startConfetti();
    };
    zeige({ titel: `Titel ${k + 1} von ${ergebnisse.length}`, body: [buehne], footer: [skip, weiter], modus: "buehne" });
    if (!bewegungErlaubt()) return enthuelle();
    buehne.classList.add("is-waiting");
    const wirbel = el("p", "drumroll", "Und der Titel geht an");
    wirbel.append(el("span", "dots", "…"));
    slot.append(wirbel);
    warte(enthuelle, DRUMROLL_MS);
  }

  // ---------- 5. Übersicht ----------
  function uebersicht() {
    const kinder = [];
    if (ergebnisse.length === 0) {
      kinder.push(infoKarte("trophy", "Kein Titel vergeben", "Diesmal wurde kein Titel vergeben – spielt einfach noch eine Runde!"));
    } else {
      const liste = el("ul", "list overview");
      for (const r of ergebnisse) {
        const li = el("li", "list-row award-card");
        const disc = el("span", "icon-disc icon-disc--quiet");
        disc.append(icon("trophy", { size: 22 }));
        const text = el("span", "list-row__main");
        text.append(el("span", "award-card-title", r.titel), el("span", "award-card-winner", gewinnerText(session, r.gewinner)));
        li.append(disc, text);
        liste.append(li);
      }
      kinder.push(liste);
    }
    zeige({
      titel: "Die Titel des Abends",
      body: kinder,
      // Spiel ist zu Ende: kein „Fortsetzen“ mehr
      footer: [button("Zur Startseite", () => { clearAutosave(store); go("home"); }, "btn btn--primary")],
    });
  }

  // Titel laden, dann starten.
  zeige({ titel: "Preisverleihung", body: [el("p", "hint center-text", "Einen Moment …")] });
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
      zeige({
        titel: "Preisverleihung",
        body: [infoKarte("trophy", "Laden fehlgeschlagen", String(err?.message ?? err))],
        footer: [button("Zur Startseite", () => go("home"), "btn btn--primary")],
      });
    });

  return () => {
    weg = true;
    stopConfetti();
    for (const t of timers) clearTimeout(t);
  };
});
