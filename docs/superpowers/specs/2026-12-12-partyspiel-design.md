# Partyspiel-Web-App für Erwachsene (insideme) – Design

Stand: 12.12.2026. Ausführliche Fassung mit Beispielkarten: Claude-Dokument "Partyspiel-Web-App für Erwachsene – Plan".

## Zweck
Eigene Partyspiel-Web-App für Erwachsene (18+), ausgeliefert über GitHub Pages (öffentliches Repo, GitHub Free), auf dem iPad über Safari „Zum Home-Bildschirm“ als Vollbild-App, offline nutzbar. Ein iPad wird herumgereicht. Gespielt zu zweit als Paar oder in Gruppen / mit mehreren Paaren.

## Ziele
- Zwei Spiele zum Start: „Wahrheit oder Pflicht“ und „Ich hab noch nie“; weitere Spiele ohne Umbau ergänzbar.
- Karten passen sich an Spieler an: Namen, Geschlechter-Vorlieben, verbleibende Kleidung.
- Nacktsein muss realistisch erreichbar sein.
- Punkte und frivole Preisverleihung.
- Eigene Wahrheiten, Pflichten, Aussagen eingeben (Kernfeature).
- Speichern: automatisch, benannte Spielstände, Komplett-Backup als Datei.
- Kein Server, kein Konto, kein Tracking, keine Werbung, keine Geräusche/Musik.

## Nicht-Ziele
Mehrgeräte-Modus, App Store, Konten, Cloud-Sync.

## Anti-Ziele
- Ablehnen wird bestraft mit Punktabzug / Druck über Grenzen hinweg.
- Aufgabe mit Person/Geschlecht, die jemand ausgeschlossen hat.
- Ausziehen-Karte trifft jemanden mit 0 Kleidung.

## Ansätze
A (gewählt): HTML/CSS/JS-ES-Module ohne Build-Schritt, Karten als JSON. B: React/Svelte + Vite (zu schwer für 2–4 Spiele). C: eine HTML-Datei (schlecht erweiterbar).

## Bildschirme
1 Altersbestätigung (einmal pro Gerät) · 2 Start (Spielkacheln, Eigene Karten, Spielstände, Einstellungen) · 3 Spieler · 4 Runde einrichten · 5 Spielbildschirm (Spieler am Zug, Stufe, Kleidungszähler; große Karte mit Umdreh-Animation; Erledigt/Joker/Strafe; Stopp immer sichtbar) · 6 Zwischenstand · 7 Preisverleihung.
Große Schrift/Knöpfe, Wake Lock, Hoch- und Querformat.

### Farbschemata (60/30/10, umschaltbar)
60 % Hintergrund, 30 % Inhalt (Karten, Panels, Leisten), 10 % Akzent (nur was geklickt werden soll: Hauptknöpfe, aktive Auswahl). Textfarbe je Fläche automatisch nach Kontrast (dunkel oder hell). Umschaltbar in den Einstellungen mit Live-Vorschau; Auswahl gespeichert.

| Schema | 60 Hintergrund | 30 Inhalt | 10 Akzent |
| --- | --- | --- | --- |
| Mitternacht (Standard) | #0E1A3A | #F3EDE2 | #FF1F1F (im Bild unleserlich, geschätzt) |
| Mandarine | #EE5001 | #FCFFFF | #C8FD03 |
| Kohle | #21232E | #105BFF | #FE8500 |
| Galaxie | #F0F0F0 | #573EFF | #FF6AD3 |
| Aqua | #74FFED | #171F44 | #FE81D1 |

### Animationen
Karte wird ausgeteilt (gleitet ein) und umgedreht; Spieler-am-Zug-Wechsel mit Übergang; Kleidungszähler „ploppt“ beim Ausziehen, „nackt“-Abzeichen mit kurzem Schimmer; Punkte zählen hoch; Preisverleihung mit Trommelwirbel-Optik (Aufdecken) und Konfetti; Schema-Wechsel mit weicher Farbüberblendung. Nur CSS-Transitions/Keyframes plus kleines Canvas-Konfetti, keine Bibliotheken. Respektiert „Bewegung reduzieren“ des iPads und lässt sich in den Einstellungen abschalten.

## Spieler
Felder: Name; Geschlecht (m/w/d); Aufgaben mit (Mehrfachauswahl m/w/d); Kleidungsstücke 0–10; Paar mit (Spieler-ID oder keiner). Mindestens 2 Spieler.
Regeln:
- Standard jeder mit jedem, gefiltert nach Vorlieben.
- Gegenseitigkeit: A–B nur, wenn A B will und B A will.
- Optional pro Runde „ab Stufe N nur mit eigenem Partner“ (Standard: nie).
- Ausziehen-Karten nur, wenn betroffene Person Kleidung > 0; danach herunterzählen. Bei 0: Abzeichen „nackt“, Karten mit `nurNackt` möglich.
- Ausziehtempo pro Runde: gemütlich / normal / schnell (Gewicht der Ausziehen-Karten). Richtwert normal: 5 Teile, ~1 h → mindestens eine Person nackt.
- Kleidungszähler im Spiel manuell +/− korrigierbar.
- Passt keine Person, wird die Karte übersprungen.

## Wahrheit oder Pflicht
Reihum. Wahl Wahrheit / Pflicht / Zufall (+1 Bonus). Platzhalter {name}, {partner}, {zufall}. Timer per Tippen, Ende blinkt (kein Ton). Abschluss: Erledigt (Punkte, ggf. Kleidung −) · Joker (0 Punkte, kein Abzug, Standard 3 pro Abend) · Strafe (zuerst ein Kleidungsstück, bei 0 trinken; Einstellung „Strafe frei wählbar“ erlaubt Wahl). Kartentypen: solo, partner, gruppe; Ausziehen-Merkmal.

## Ich hab noch nie
Alle gleichzeitig; Getroffene tippen ihren Namen. Folge einstellbar: trinken / ausziehen (bei 0 trinken) / abwechselnd. Optional „Erzähl!“ (~20 %, zufällige getroffene Person, +2). Gruppenkarten (minSpieler 3).

## Punkte
Wahrheit/Pflicht erledigt: 1/2/3 nach Stufe. Zufall +1. Erzähl +2. Joker 0. Strafe 0. „Gelogen“ per Mehrheitsabstimmung −1. Zu zweit optional gemeinsames Konto mit Ziel (Standard 100) und Freitext-Belohnung. Punkte abschaltbar.

## Preisverleihung
Automatisch: Freizügigste/r (meiste Kleidung verloren, Gleichstand → zuerst bei 0), Die Zwiebel (am meisten noch an), Schamlos (0 Joker), Joker-König/in (meiste Joker), Mutigste/r (meiste Pflicht-Punkte), Ehrlichste/r (meiste Wahrheit-Punkte), Hat schon alles gemacht (IHNN am häufigsten getroffen), Unschuldslamm (IHNN am seltensten), Heißblut (meiste Punkte auf Stufe 3). Abstimmung: Heißester Kuss des Abends, Striptease mit Stil, Verführer/in des Abends (geheim reihum, nicht für sich selbst). Gleichstand → geteilt. Titel ohne Daten entfallen. Titel in `data/awards.json`, erweiterbar.

## Karten
Format: `{id, art (wahrheit|pflicht|aussage), stufe 1–3, typ (solo|partner|gruppe), text, auszieh?: {wer: name|partner, anzahl}, timer: Sekunden|null, minSpieler, nurNackt?}`.
Start: WoP ca. 150 (je Stufe ~50, ~⅓ Ausziehen auf Stufe 2–3), IHNN ca. 120 (je Stufe ~40). Ton frech, sinnlich, nicht explizit (GitHub-Pages-Bedingungen, öffentliches Repo).
Eigene Karten: Editor (Platzhalter-Knöpfe, alle Merkmale, Vorschau mit echten Namen), Liste mit Suche/Bearbeiten/Löschen/An-Aus, Schnelleingabe (eine Karte pro Zeile), Modus pro Runde: nur eigene / gemischt / nur mitgelieferte. Nur lokal gespeichert, nie auf GitHub.

## Speichern
- Laufendes Spiel nach jeder Karte automatisch gespeichert; beim Start „Spiel vom … fortsetzen?“.
- Benannte Spielstände (Liste, Laden, Umbenennen, Löschen); gespeicherte Spielergruppen.
- Komplett-Backup `insideme-backup-JJJJ-MM-TT.json` (Spieler, Einstellungen, eigene Karten, eigene Titel, Spielstände) über Teilen-Menü; Wiederherstellen mit Vorschau, „zusammenführen“ oder „alles ersetzen“; Erinnerung wenn letztes Backup > 14 Tage und seitdem Änderungen; einzelne Kartenpakete exportieren/importieren.

## Datenschutz / Diskretion
Öffentliches Repo → Zwei-Schichten-Modell: im Repo nur App + nicht explizite Startkarten; persönliche/explizitere Karten nur lokal. Neutraler App-Name „Spieleabend“ im Manifest; optionale 4-stellige PIN (Sichtschutz). Stopp-Knopf, Joker ohne Abzug, Vorlieben strikt geprüft.

## Technik
Siehe Plan. GitHub Pages aus `main`/root; Service Worker mit Versionsnummer; Update-Hinweis in der App.

## Stufe 4 „Ohne Grenzen“ (Nachtrag 12.12.2026)
Vierte Stufe, die ausschließlich eigene Karten enthält; in den Einstellungen separat freizuschalten. Mitgelieferte Karten gehen höchstens bis Stufe 3. Eigene Karten werden inhaltlich nicht gefiltert, laufen aber durch dieselben Regeln (Vorlieben, Partner, Kleidung).
