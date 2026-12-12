# Partyspiel-Web-App (insideme) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** iPad-taugliche Offline-Web-App mit „Wahrheit oder Pflicht“ und „Ich hab noch nie“ (18+), Spielerregeln, Kleidungszähler, Punkten, Preisverleihung, eigenen Karten und Backup – ausgeliefert über GitHub Pages.

**Architecture:** Statische Seite aus ES-Modulen ohne Build-Schritt. Reine Logik (Spieler, Kartenauswahl, Punkte, Titel, Backup, Speicher) liegt in Modulen ohne DOM-Zugriff und wird mit `node --test` getestet; UI-Module (`js/ui/*`) rendern Bildschirme und rufen nur die Logik. Spiele hängen sich über `data/games.json` und eine gemeinsame Schnittstelle ein.

**Tech Stack:** HTML, CSS, JavaScript (ES2022-Module), Service Worker + Web-Manifest, localStorage. Tests: Node ≥ 20 (`node --test`), keine npm-Abhängigkeiten.

**Spec:** `docs/superpowers/specs/2026-12-12-partyspiel-design.md`

## Global Constraints
- Keine Frameworks, keine npm-Abhängigkeiten, kein Build-Schritt; die Seite läuft direkt aus dem Repo-Root unter `https://tommyyy87.github.io/insideme/` → alle Pfade relativ (`./…`).
- Logik-Module (`js/core/*`) greifen nie auf `window`, `document` oder `localStorage` direkt zu; Zufall kommt als Parameter `rng: () => number` (Standard `Math.random`).
- UI-Sprache Deutsch. Keine Töne, keine Musik.
- Mitgelieferte Karten: frech, sinnlich, nicht explizit (öffentliches Repo, GitHub-Pages-Bedingungen).
- Eigene Karten und Backups werden nie ins Repo geschrieben.
- Joker und Ablehnen kosten nie Punkte.
- Manifest-Name „Spieleabend“. Farben ausschließlich über CSS-Variablen `--c-bg` (60 %), `--c-surface` (30 %), `--c-accent` (10 %) plus berechnete `--c-on-bg`, `--c-on-surface`, `--c-on-accent`; Schemata und Hex-Werte exakt laut Spec-Tabelle „Farbschemata“, Standard „Mitternacht“. Akzentfarbe nur für klickbare Hauptelemente.
- Animationen nur per CSS und kleinem Canvas-Konfetti; bei `prefers-reduced-motion: reduce` oder Einstellung `animationen: false` (Klasse `no-motion` auf `<html>`) keine Bewegung außer Farbwechsel.
- Stufen: 1 = Warm-up, 2 = Flirt, 3 = Heiß, 4 = Ohne Grenzen. Punkte = Stufe. Stufe 4 enthält ausschließlich eigene Karten (mitgelieferte Karten haben nie Stufe 4), ist nur wählbar, wenn in den Einstellungen „Stufe 4 freischalten“ an ist, und `autoSteigen` geht nie über 3 hinaus. Statistik `stufe3Punkte` zählt Punkte auf Stufe ≥ 3.
- Geschlecht: `"m" | "w" | "d"`.

## Review Focus
1. Nur eine Person im Spiel passt zu niemandem (Vorlieben schließen alles aus) → Partner-Karten werden übersprungen, Solo-/Gruppenkarten kommen weiter, nie Endlosschleife (Task 4).
2. Alle Karten der Stufe passen nicht / Stapel leer → `drawCard` liefert `null`, UI zeigt „Keine passenden Karten – Stufe oder Einstellungen ändern“ statt zu hängen (Task 4, 6).
3. Kaputte oder fremde JSON-Datei beim Backup-Import → klare Fehlermeldung, vorhandene Daten bleiben unangetastet (Task 10).
4. Spieler wird mitten im gespeicherten Spiel gelöscht oder geändert → Fortsetzen nutzt die Spieler aus dem Spielstand, nicht die aktuelle Liste (Task 10).
5. localStorage voll oder nicht verfügbar (Privatmodus) → Spiel läuft weiter, Hinweis „Speichern nicht möglich – Backup erstellen“ (Task 2).

---

### Task 1: Grundgerüst, Router, Altersbestätigung

**Files:**
- Create: `index.html`, `css/style.css`, `css/animations.css`, `js/app.js`, `js/ui/router.js`, `js/ui/theme.js`, `js/core/themes.js`, `js/ui/screens/age-gate.js`, `js/ui/screens/home.js`, `data/games.json`, `tests/games.test.mjs`, `tests/themes.test.mjs`, `README.md`, `.nojekyll`

**Interfaces:**
- Produces: `registerScreen(name: string, render: (root: HTMLElement, params: object) => void)`, `go(name: string, params?: object)` in `js/ui/router.js` (Bildschirmwechsel mit Überblend-Animation).
- Produces (`js/core/themes.js`): `THEMES: { id, name, bg, surface, accent }[]` (5 Schemata laut Spec, Standard-ID `"mitternacht"`); `contrastRatio(hexA, hexB) -> number` (WCAG); `onColor(hex) -> "#111111" | "#FFFFFF"` (die Variante mit höherem Kontrast); `themeVars(theme) -> {[cssVar]: string}`.
- Produces (`js/ui/theme.js`): `applyTheme(id)` setzt die Variablen auf `<html>`, `setMotion(on: boolean)`.
- Test `tests/themes.test.mjs`: genau 5 Schemata mit den Hex-Werten der Spec; `onColor("#0E1A3A") === "#FFFFFF"`, `onColor("#C8FD03") === "#111111"`; für jedes Schema hat `onColor` auf bg, surface und accent Kontrast ≥ 4.5. `data/games.json`: `[{ "id": "wahrheit-oder-pflicht", "titel": "Wahrheit oder Pflicht", "modul": "./js/games/wahrheit-oder-pflicht.js", "karten": "./data/wahrheit-oder-pflicht.json" }, { "id": "ich-hab-noch-nie", … }]`.

- [ ] **Step 1: Test** `tests/games.test.mjs`: liest `data/games.json`, erwartet genau die zwei IDs `wahrheit-oder-pflicht`, `ich-hab-noch-nie`, jedes Feld `titel`, `modul`, `karten` beginnt mit `./`.
- [ ] **Step 2:** `node --test tests/` → FAIL (Datei fehlt).
- [ ] **Step 3:** `games.json` anlegen; `index.html` (viewport mit `viewport-fit=cover`, `apple-mobile-web-app-capable`, Link auf Manifest folgt in Task 11, `<main id="app">`, `<script type="module" src="./js/app.js">`); Router mit Bildschirm-Wechsel ohne Neuladen; Altersbestätigung (Text „Alle Mitspielenden sind mindestens 18 Jahre alt.“, Knopf „Bestätigen“, merkt sich `insideme.ageOk` in localStorage); Startbildschirm mit Kacheln aus `games.json` plus „Eigene Karten“, „Spielstände“, „Einstellungen“. CSS: dunkles Theme mit den Farben aus Global Constraints, Mindest-Touch-Fläche 56 px, Schrift ≥ 20 px. README: Kurzbeschreibung + Installationsanleitung iPad (aus Spec).
- [ ] **Step 4:** `node --test tests/` → PASS; `python3 -m http.server` lokal, Seite lädt ohne Konsolenfehler (Playwright-Screenshot).
- [ ] **Step 5:** Commit `feat: Grundgerüst, Router, Altersbestätigung`.

### Task 2: Speicher und Spieler-Verwaltung

**Files:**
- Create: `js/core/storage.js`, `js/core/players.js`, `js/ui/screens/players.js`, `tests/storage.test.mjs`, `tests/players.test.mjs`

**Interfaces:**
- Produces (`storage.js`): `createStore(backend: {getItem,setItem,removeItem}) -> { get(key, fallback), set(key, value) -> boolean, remove(key) }` – JSON-Serialisierung, Präfix `insideme.`, `set` gibt `false` statt zu werfen (Quota/Privatmodus). `memoryBackend()` für Tests.
- Produces (`players.js`): Typ `Player = { id: string, name: string, geschlecht: "m"|"w"|"d", mag: ("m"|"w"|"d")[], kleidung: number, paarMit: string|null }`; `createPlayer(partial) -> Player` (Defaults: `mag: ["m","w","d"]`, `kleidung: 5`, `paarMit: null`, `id` via `crypto.randomUUID()`); `validatePlayer(p) -> string[]` (Fehlertexte); `setPair(players, idA, idB|null) -> Player[]` (setzt beidseitig, löst alte Paare).

- [ ] **Step 1: Tests** – `storage`: set/get Roundtrip; `set` mit Backend, das wirft → `false`; `get` mit kaputtem JSON → fallback. `players`: Defaults; `validatePlayer` meldet leeren Namen und `kleidung` außerhalb 0–10; `setPair(A,B)` setzt beide, danach `setPair(A,C)` löst B.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren; Spieler-Bildschirm mit Liste, Formular (Felder laut Spec), „heute dabei“-Haken, gespeicherte Spielergruppen (`insideme.gruppen`: `{name, spielerIds[]}`), Hinweisleiste, wenn `set` `false` liefert.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: Speicher und Spieler`.

### Task 3: Partner-Regeln

**Files:**
- Modify: `js/core/players.js`; Test: `tests/pairing.test.mjs`

**Interfaces:**
- Produces: `canPair(a: Player, b: Player, stufe: 1|2|3, regeln: { nurPartnerAbStufe: 1|2|3|null }) -> boolean`; `eligiblePartners(aktiv: Player, alle: Player[], stufe, regeln, { brauchtKleidung: boolean }) -> Player[]`.

- [ ] **Step 1: Tests:** a≠b nötig; `canPair` true nur wenn `a.mag` enthält `b.geschlecht` UND `b.mag` enthält `a.geschlecht`; mit `nurPartnerAbStufe: 2` → Stufe 1 jeder passende, Stufe 2/3 nur `a.paarMit === b.id`; Spieler ohne Paar bei aktiver Regel → leere Liste; `brauchtKleidung` filtert `kleidung === 0` heraus.
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5:** Commit `feat: Partner-Regeln`.

### Task 4: Kartenauswahl (`deck.js`)

**Files:**
- Create: `js/core/deck.js`, `tests/deck.test.mjs`, `tests/fixtures/cards.json` (kleiner Teststapel)

**Interfaces:**
- Consumes: `eligiblePartners` (Task 3).
- Produces: Typ `Card` laut Spec. `TEMPO = { gemuetlich: 1, normal: 2.5, schnell: 4 }` (Gewicht für Ausziehen-Karten, sonst 1). `createDeckState() -> { gezogen: string[] }`. `drawCard({ karten: Card[], art?: "wahrheit"|"pflicht"|"aussage", stufe, aktiv: Player|null, spieler: Player[], regeln: { nurPartnerAbStufe, tempo }, deckState, rng }) -> { card: Card, text: string, partner: Player|null, zufall: Player|null } | null`. `fillText(text, { name, partner, zufall }) -> string`.

Algorithmus: Kandidaten = Karten mit passender `art`, `stufe === stufe`, `minSpieler <= spieler.length`, nicht in `gezogen`; `nurNackt` nur wenn betroffene Person `kleidung === 0`; Ausziehen mit `wer:"name"` nur wenn `aktiv.kleidung >= anzahl`; `typ:"partner"` nur wenn `eligiblePartners(…, {brauchtKleidung: auszieh?.wer === "partner"})` nicht leer. Gewichteter Zufall (Ausziehen = `TEMPO[tempo]`), Partner zufällig aus der Liste, `zufall` = zufällige andere Person. Sind alle Karten der Auswahl gezogen, `gezogen` für diese art/stufe leeren und einmal neu versuchen; danach `null`.

- [ ] **Step 1: Tests:** Stufen-Filter; `minSpieler: 3` bei 2 Spielern nie; Ausziehen-Karte nie bei `kleidung: 0`; `nurNackt` nur bei 0; Partner respektiert Vorlieben (Spieler mag nur „w“, einzige andere Person „m“ → keine Partnerkarte, Solo kommt); keine Wiederholung bevor Stapel durch; leerer Stapel → `null`; mit festem `rng` und Tempo `schnell` ist Anteil Ausziehen in 1000 Zügen (ohne Gezogen-Sperre, `gezogen` jeweils neu) deutlich höher als bei `gemuetlich`; `fillText` ersetzt alle drei Platzhalter.
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5:** Commit `feat: Kartenauswahl`.

### Task 5: Punkte, Kleidung, Statistik (`scoring.js`)

**Files:**
- Create: `js/core/scoring.js`, `tests/scoring.test.mjs`

**Interfaces:**
- Produces: `createSession({ spieler: Player[], einstellungen }) -> Session` mit `Session = { spieler: Player[] (Kopie), punkte: {[id]: number}, joker: {[id]: number}, stats: {[id]: { pflichtPunkte, wahrheitPunkte, stufe3Punkte, jokerGenutzt, kleidungVerloren, ersteNacktZug: number|null, ihnnGetroffen, ihnnRunden, getrunken }}, zug: number, gemeinsam: { ziel: number, belohnung: string } | null }`. `einstellungen = { punkteAn: boolean, jokerProPerson: number (Standard 3), strafeFrei: boolean, gemeinsamesKonto: boolean, ziel: number (100), belohnung: string }`.
- `applyResult(session, { spielerId, card, ergebnis: "erledigt"|"joker"|"strafe"|"gelogen", zufallBonus: boolean, strafeWahl?: "kleidung"|"trinken" }) -> { session, meldung: string }` (rein, gibt neue Session zurück).
- `adjustClothing(session, spielerId, delta) -> Session` (Grenzen 0–10).
- `totalPoints(session) -> number`.

Regeln: erledigt → `card.stufe` Punkte (+1 bei Zufall), Pflicht/Wahrheit-Statistik, bei `auszieh` Kleidung der betroffenen Person −anzahl (Minimum 0, `kleidungVerloren` +, `ersteNacktZug` beim Erreichen von 0). joker → 0 Punkte, Joker −1; bei 0 Jokern wird `ergebnis:"joker"` abgelehnt (Rückgabe unverändert, meldung „Keine Joker mehr“). strafe → Kleidung −1 wenn > 0, sonst `getrunken` +1; mit `strafeFrei` gilt `strafeWahl`. gelogen → −1. Bei `punkteAn: false` bleiben Punkte 0, Statistik läuft weiter.

- [ ] **Step 1: Tests** für jede Regel oben, inklusive: Joker kostet nie Punkte; Strafe bei 0 Kleidung → trinken; `ersteNacktZug` wird gesetzt; Kleidung nie negativ; gemeinsames Konto `totalPoints` summiert.
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5:** Commit `feat: Punkte und Kleidung`.

### Task 6: Spiel „Wahrheit oder Pflicht“ + Runde einrichten + Spielbildschirm

**Files:**
- Create: `js/games/wahrheit-oder-pflicht.js`, `js/ui/screens/setup.js`, `js/ui/screens/play.js`, `js/ui/components/card.js`, `js/ui/components/timer.js`, `js/ui/screens/standings.js`, `data/wahrheit-oder-pflicht.json` (vorerst 12 Testkarten), `tests/wop.test.mjs`

**Interfaces:**
- Consumes: `drawCard`, `fillText` (Task 4), `createSession`, `applyResult`, `adjustClothing` (Task 5).
- Produces: Spiel-Schnittstelle, die alle Spiele erfüllen: `export function start(session, ctx) -> GameState`, `export function naechsteKarte(state, auswahl, ctx) -> { state, anzeige: { titel, text, timer: number|null, aktionen: string[] } | null }`, `export function abschliessen(state, aktion, ctx) -> { state, meldung }`. `ctx = { karten, regeln, rng }`. `GameState = { session, deckState, aktivIndex, aktuelleKarte, stufe }`.
- Setup-Einstellungen `rundenEinstellungen = { stufe, autoSteigen: boolean (+1 Stufe nach je 2 vollen Runden), punkteAn, jokerProPerson, nurPartnerAbStufe, tempo, strafeFrei, kartenModus: "gemischt"|"eigene"|"mitgeliefert", ihnnFolge, erzaehlAn, gemeinsamesKonto, ziel, belohnung }`.

- [ ] **Step 1: Tests:** reihum (aktivIndex rotiert, auch bei 3 Spielern); `naechsteKarte` mit `"zufall"` wählt art per rng und setzt Bonus; `autoSteigen` erhöht Stufe nach 2 vollen Runden, nie über 3; `abschliessen("joker")` ohne Joker → Meldung, kein Weiterschalten.
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5:** UI: Setup-Bildschirm mit allen Feldern; Spielbildschirm laut Spec (Leiste mit Kleidungszählern +/−, Abzeichen „nackt“, Karte mit CSS-Flip, Knöpfe, Stopp-Knopf → Zwischenstand mit „Beenden“ / „Weiter“), Timer blinkt am Ende, Wake Lock (`navigator.wakeLock`, Fehler ignorieren), „Keine passenden Karten“-Hinweis bei `null`. Abstimmung „gelogen“: Knopf öffnet Ja/Nein reihum. Playwright-Screenshot im iPad-Format (1180×820 und 820×1180).
- [ ] **Step 6:** Commit `feat: Wahrheit oder Pflicht spielbar`.

### Task 7: Spiel „Ich hab noch nie“

**Files:**
- Create: `js/games/ich-hab-noch-nie.js`, `data/ich-hab-noch-nie.json` (vorerst 10 Testkarten), `tests/ihnn.test.mjs`

**Interfaces:**
- Consumes: Spiel-Schnittstelle (Task 6), `drawCard` (`art: "aussage"`, `aktiv: null`).
- Produces: `resolveRound(session, getroffenIds: string[], { folge: "trinken"|"ausziehen"|"abwechselnd", erzaehlAn: boolean, runde: number }, rng) -> { session, erzaehler: string|null }`. „abwechselnd“: gerade Runde ausziehen, ungerade trinken. Ausziehen bei 0 → trinken. Erzähl: mit `rng() < 0.2` eine zufällige getroffene Person, +2 Punkte nach Bestätigung (`bestaetigeErzaehlung(session, id)`).

- [ ] **Step 1: Tests:** jede Folge; 0 Kleidung → trinken; `ihnnGetroffen`/`ihnnRunden` zählen; Erzähl nur aus Getroffenen; keine Getroffenen → kein Erzähler.
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5:** UI: Namenskacheln zum Antippen, „Weiter“, Erzähl-Hinweis mit 30-s-Timer. Commit `feat: Ich hab noch nie spielbar`.

### Task 8: Preisverleihung

**Files:**
- Create: `js/core/awards.js`, `data/awards.json`, `js/ui/screens/awards.js`, `tests/awards.test.mjs`

**Interfaces:**
- Consumes: `Session.stats`, `Session.spieler`.
- Produces: `awards.json`: `[{ "id", "titel", "beschreibung", "regel": "<regelname>" | "abstimmung" }]` mit den 12 Titeln aus der Spec; Regelnamen `kleidungVerloren` (Gleichstand → kleinstes `ersteNacktZug`), `kleidungUebrig`, `nullJoker` (alle mit 0 Jokern), `jokerMax`, `pflichtMax`, `wahrheitMax`, `ihnnMax`, `ihnnMin` (nur wer ≥ 1 Runde IHNN hatte), `stufe3Max`. `computeAwards(session, titel, stimmen: {[titelId]: string[] /*SpielerIds*/}) -> [{ titelId, titel, gewinner: string[] }]`.
- Regeln: Maximum 0 oder keine Daten → Titel entfällt; Gleichstand → alle Gewinner; Abstimmungen: meiste Stimmen, Selbstwahl wird ignoriert.

- [ ] **Step 1: Tests** je Regel, Gleichstand, entfallende Titel ohne IHNN-Runden, Selbststimme ignoriert.
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5:** UI: geheime Abstimmung reihum („Gib das iPad an …“), dann Titel einzeln mit Animation, Übersicht. Eigene Titel (nur Abstimmungs-Titel) in Eigene-Karten-Bereich anlegbar, gespeichert unter `insideme.eigeneTitel`. Commit `feat: Preisverleihung`.

### Task 9: Eigene Karten

**Files:**
- Create: `js/core/customcards.js`, `js/ui/screens/custom-cards.js`, `tests/customcards.test.mjs`

**Interfaces:**
- Produces: `validateCard(card) -> string[]`; `newCard(partial) -> Card` (id `eigen-<uuid>`, Defaults `stufe 2`, `typ "solo"`, `timer null`, `minSpieler 2`, `aktiv: true`); `parseBulk(text: string, defaults: Partial<Card>) -> Card[]` (eine Karte pro nicht-leerer Zeile, getrimmt); `mergeCardPool(mitgeliefert, eigene, modus) -> Card[]` (nur aktive eigene).
- Speicher: `insideme.eigeneKarten` (Array).

- [ ] **Step 1: Tests:** Pflichtfelder/erlaubte Werte; `typ:"partner"` ohne `{partner}` im Text → Fehler; Bulk ignoriert Leerzeilen; Modus „eigene“ ohne eigene Karten → leer (UI warnt).
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5:** UI: Liste mit Suche, Filter nach Spiel, An/Aus, Bearbeiten, Löschen (mit Bestätigung); Editor mit Platzhalter-Knöpfen, allen Merkmalen, Vorschau mit echten Spielernamen; Schnelleingabe. Commit `feat: eigene Karten`.

### Task 10: Spielstände und Backup

**Files:**
- Create: `js/core/backup.js`, `js/core/saves.js`, `js/ui/screens/saves.js`, `tests/backup.test.mjs`, `tests/saves.test.mjs`

**Interfaces:**
- Produces (`saves.js`): `autosave(store, gameState)` → `insideme.laufend` (`{ spielId, gameState, rundenEinstellungen, zeit: ISO }`); `loadAutosave(store)`; `saveNamed(store, name, snapshot)`, `listSaves(store)`, `renameSave`, `deleteSave` (`insideme.spielstaende`). Snapshot enthält die Spieler-Kopie aus der Session.
- Produces (`backup.js`): `createBackup(store, now: Date) -> { format: "insideme-backup", version: 1, erstellt, daten: { spieler, gruppen, einstellungen, eigeneKarten, eigeneTitel, spielstaende } }`; `backupFilename(now) -> "insideme-backup-JJJJ-MM-TT.json"`; `parseBackup(text) -> { ok: true, backup, vorschau: { spieler, karten, spielstaende } } | { ok: false, fehler: string }`; `applyBackup(store, backup, modus: "zusammenfuehren"|"ersetzen")` (Zusammenführen nach `id`, Backup gewinnt bei Konflikt); `needsReminder(letztesBackup: string|null, letzteAenderung: string|null, now) -> boolean` (> 14 Tage und Änderung danach); `exportPack(karten, name)` / Import über `parseBackup`-ähnlich `parsePack`.

- [ ] **Step 1: Tests:** Roundtrip create→parse→apply ersetzen ergibt gleiche Daten; Zusammenführen behält lokale Einträge mit anderen ids; kaputtes JSON / falsches `format` → `ok:false` und Store unverändert; Fortsetzen nutzt Spieler aus Snapshot, auch wenn Spieler danach gelöscht wurde; Reminder-Grenzfälle (13/15 Tage, keine Änderung).
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5:** UI: Autosave nach jedem `abschliessen`/Runde; Start fragt „Spiel vom … fortsetzen?“; Spielstände-Bildschirm; Backup erstellen (`navigator.share({files})`, Fallback Download-Link); Wiederherstellen (`<input type=file accept=".json">`, Vorschau, Modus-Wahl); Reminder-Banner auf Start. `letzteAenderung` wird bei jedem Speichern von Spielern/Karten/Einstellungen gesetzt. Commit `feat: Spielstände und Backup`.

### Task 11: Offline-App, Diskretion, Einstellungen

**Files:**
- Create: `manifest.webmanifest`, `sw.js`, `icons/icon-180.png`, `icons/icon-192.png`, `icons/icon-512.png`, `js/ui/screens/settings.js`, `tests/sw.test.mjs`
- Modify: `index.html`, `js/app.js`

**Interfaces:**
- `sw.js` exportiert nichts; enthält `const VERSION = "v1"` und `const DATEIEN = [...]` (alle App-Dateien inkl. `data/*.json`, Icons). Strategie: Install cached `DATEIEN`, Activate löscht alte Caches, Fetch cache-first. App zeigt „Neue Version verfügbar – neu laden“ bei `controllerchange`/wartendem Worker.

- [ ] **Step 1: Test** `tests/sw.test.mjs`: jede Datei in `DATEIEN` existiert im Repo, und jede `.js`/`.json`/`.css`-Datei unter `js/`, `data/`, `css/` steht in `DATEIEN`.
- [ ] **Step 2–4:** FAIL → implementieren → PASS.
- [ ] **Step 5:** Manifest (`name`/`short_name` „Spieleabend“, `display: standalone`, `start_url: "./"`, `scope: "./"`, Farben), Apple-Touch-Icon, neutrale Icons (dunkles Rot, goldene Spielkarte, ohne Text). Einstellungen: Farbschema-Auswahl als Kacheln (je 60/30/10-Vorschau wie die Farbkarten der Vorlage, Live-Umschalten, gespeichert unter `insideme.theme`), Schalter „Animationen“ (`insideme.animationen`), optionale 4-stellige PIN (`insideme.pin`, Abfrage beim Start), Altersbestätigung zurücksetzen, Speicher-Hinweis. Commit `feat: Offline-App und Einstellungen`.

### Task 12: Startkarten und Veröffentlichung

**Files:**
- Modify: `data/wahrheit-oder-pflicht.json`, `data/ich-hab-noch-nie.json`, `README.md`
- Create: `tests/content.test.mjs`

- [ ] **Step 1: Test** `tests/content.test.mjs`: jede Karte besteht `validateCard`; ids eindeutig; WoP ≥ 45 Karten je Stufe, davon je Stufe sowohl wahrheit als auch pflicht ≥ 20; Stufe 2–3 je ≥ 12 Ausziehen-Karten mit `wer:"name"` und ≥ 6 mit `wer:"partner"`; ≥ 4 `nurNackt`-Karten; IHNN ≥ 35 je Stufe; Partner-Karten enthalten `{partner}`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Karten schreiben (deutsch, frech, sinnlich, nicht explizit), Typen solo/partner/gruppe gemischt, Timer bei passenden Pflichten.
- [ ] **Step 4:** Alle Tests PASS; manueller Durchlauf im Browser (beide Spiele, 3 Spieler, bis jemand nackt ist, Preisverleihung, Backup-Roundtrip).
- [ ] **Step 5:** Commit `feat: Startkarten`, Push auf `main`, GitHub Pages aktivieren (Branch `main`, `/`), Seite unter `https://tommyyy87.github.io/insideme/` prüfen.
