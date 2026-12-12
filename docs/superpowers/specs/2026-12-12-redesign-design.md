# Redesign: modern, professionell, mobil – Design

Stand: 12.12.2026, freigegeben von Thomas („probieren wir es aus, es soll professionell und intuitiv aussehen und sein“).

## Warum
Die App funktioniert, wirkt aber wie ein Formular: flache Vollton-Blöcke, keine Symbole, keine Tiefe. „Runde einrichten“ ist auf dem Handy über sechs Bildschirmlängen lang, Auswahlknöpfe stehen untereinander, „Los geht's“ liegt ganz unten. Ziel: Die App soll sich wie eine hochwertige, intuitive App anfühlen – auf dem iPad und auf normalen Handys (360–430 px Breite).

## Ziele
- Mobile-first, responsiv von 360 px Handy bis iPad quer (1180 px); keine horizontale Scrollleiste, Notch/Home-Leiste berücksichtigt (safe-area-insets).
- Moderner Look: dunkler Hintergrund mit weichem, langsam wanderndem Farbschein in der Akzentfarbe; Karten/Panels wie mattes Glas (halbtransparente Fläche, Unschärfe, feiner Rand, weicher Schatten); moderne fette Schrift (mitgeliefert, offline); schlichte Linien-Symbole (Flamme, Kleiderbügel, Joker, Zahnrad, Karten, Speichern …).
- 60/30/10 bleibt: 60 % Hintergrund, 30 % Flächen, 10 % Akzent nur für Primäraktionen und Auswahl. Die 5 Farbschemata bleiben, Werte unverändert; abgeleitete Töne (Glas, Schein, Rand) werden aus ihnen berechnet.
- Intuitiv: eine Primäraktion pro Bildschirm, immer im Daumenbereich (feste Leiste unten); Auswahlen als Segment-Steuerelemente nebeneinander; Schalter im iOS-Stil; seltene Optionen eingeklappt.

## Bildschirme
- **Start:** Kopf „Spieleabend“ + Zahnrad. Ggf. Karte „Spiel fortsetzen“ oben. Zwei große Spielkarten (Symbol, Titel, Kurzbeschreibung, Verlauf). Darunter zwei kompakte Kacheln „Eigene Karten“, „Spielstände“. Backup-Erinnerung als dezente Hinweiskarte.
- **Runde einrichten:** Stufe als Segment (🔥 Warm-up / 🔥🔥 Flirt / 🔥🔥🔥 Heiß / ggf. Ohne Grenzen), Ausziehtempo als Segment, Punkte zählen als Schalter, Karten-Modus als Segment; „Mehr Einstellungen“ (aufklappbar): Stufe steigt automatisch, Partner-Regel, Joker, Strafe frei wählbar, gemeinsames Konto, IHNN-Optionen. Feste Leiste unten: „Zurück“ + „Los geht's“.
- **Spieler:** Liste als Karten mit Avatar-Kreis (Initiale), Geschlechtssymbol, Kleidungszahl; Antippen öffnet Bearbeiten als Bottom-Sheet; „heute dabei“ als Häkchen-Kreis; feste Leiste unten „Weiter (n Spieler)“.
- **Spiel (beide):** Oben: wer dran ist (Avatar + Name) und kompakte Kleidungs-/Punkte-Chips aller Spieler (horizontal scrollbar). Mitte: große Karte, füllt den verfügbaren Platz, dreht sich beim Ziehen um. Unten feste Aktionsleiste im Daumenbereich (Wahrheit/Pflicht bzw. Erledigt/Joker/Strafe; IHNN: Namenskacheln + Weiter). Stopp als Symbol oben rechts.
- **Zwischenstand, Preisverleihung, Eigene Karten, Spielstände, Einstellungen, Altersbestätigung, PIN:** gleiche Komponenten (Glas-Panels, Listen-Zeilen, Segment, Schalter, feste Primärleiste, Bottom-Sheets für Editoren/Dialoge).

## Nicht-Ziele
Keine Funktionsänderungen, keine neuen Spiele, keine Änderung an Spiellogik, Speicher, Karten oder Tests der Logik. Keine Frameworks, keine Laufzeit-Abhängigkeiten, keine externen Schriften/CDNs zur Laufzeit.

## Anti-Ziele
- Lesbarkeit leidet (Kontrast < 4.5:1 für Text) oder Bedienflächen < 44 px.
- Animationen ruckeln auf dem iPad oder laufen trotz „Bewegung reduzieren“/Animationen aus.
- Irgendein Bildschirm braucht auf 360 px horizontales Scrollen oder versteckt die Primäraktion.

## Ansätze
- **A (gewählt): Design-System in CSS (Tokens + Komponentenklassen) + gezielte Umbauten der Bildschirm-Markups.** Bleibt bei der bestehenden No-Build-Architektur; jede Komponente einmal definiert.
- B: CSS-Framework (Tailwind, Bootstrap) – verworfen: Build-Schritt bzw. Abhängigkeit, widerspricht den Global Constraints.
- C: Nur CSS umfärben ohne Markup-Änderungen – verworfen: löst das Kernproblem (lange Setup-Seite, Aktionen unten) nicht.

## Entscheidungen von Claude (prüfbar)
- Schrift: „Plus Jakarta Sans“ (variable, OFL) als woff2 im Repo, geladen aus dem npm-Paket @fontsource-variable/plus-jakarta-sans; Fallback system-ui.
- Symbole: eigene Inline-SVG-Linien-Symbole in einem Modul (keine Emoji außer den Flammen in den Stufen).
- Animierter Hintergrund: CSS-Verlauf mit 2 unscharfen Farbflecken, sehr langsam; bei Bewegung aus statisch.
- Version des Service Workers auf v2 (Pflicht nach README „Release“).
