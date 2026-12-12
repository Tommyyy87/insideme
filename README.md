# insideme – Spieleabend

Offline-fähige Partyspiel-Web-App für Erwachsene (18+) fürs iPad: „Wahrheit oder Pflicht“ und „Ich hab noch nie“ mit Spielerregeln, Kleidungszähler, Punkten, Preisverleihung, eigenen Karten und Backup.

Reine statische Seite (HTML, CSS, ES-Module), kein Build-Schritt, keine Abhängigkeiten.
Live: https://tommyyy87.github.io/insideme/

## Spiele und Funktionen

- **Wahrheit oder Pflicht** und **Ich hab noch nie**, reihum für 2 bis 10 Personen (Paare oder Gruppen Erwachsener, 18+).
- Rund 150 Karten für Wahrheit oder Pflicht und rund 120 für Ich hab noch nie, jeweils in den Stufen 1 Warm-up, 2 Flirt und 3 Heiß. Frech und sinnlich, aber nicht explizit.
- Spielerregeln: Geschlecht und Vorlieben bestimmen, wer mit wem gepaart wird. Passt keine Person, wird die Karte übersprungen.
- Kleidungszähler mit wählbarem Ausziehtempo (gemütlich, normal, schnell) und Karten, die nur gelten, wenn jemand nackt ist.
- Punkte nach Stufe, Joker und Strafen ohne Punktabzug, Stopp-Knopf jederzeit, Timer ohne Ton.
- Frivole Preisverleihung am Ende, eigene Titel möglich.
- Fünf Farbschemata, Animationen abschaltbar, optionale 4-stellige PIN als Sichtschutz.
- Läuft offline, ohne Server, Konto, Tracking oder Werbung. Alles bleibt auf dem Gerät.

## Auf dem iPad installieren

1. Die Seite in **Safari** öffnen: https://tommyyy87.github.io/insideme/
2. Teilen-Symbol antippen und **„Zum Home-Bildschirm“** wählen (Name „Spieleabend“).
3. Die App startet danach wie eine normale App im Vollbild und läuft offline.

## Eigene Karten und Stufe 4 „Ohne Grenzen“

- Unter **Eigene Karten** lassen sich Wahrheiten, Pflichten und Aussagen anlegen: mit Platzhaltern `{name}`, `{partner}` und `{zufall}`, Stufe, Typ (Solo, Partner, Gruppe), Timer und Ausziehen. Die Schnelleingabe nimmt eine Karte pro Zeile; Zeilen mit `#` am Anfang werden ignoriert.
- Pro Runde wählst du, ob nur eigene, gemischte oder nur mitgelieferte Karten ins Spiel kommen.
- **Stufe 4 „Ohne Grenzen“** enthält ausschließlich eigene Karten. Die mitgelieferten Karten gehen nie über Stufe 3 hinaus. Stufe 4 ist erst wählbar, wenn in den Einstellungen „Stufe 4 freischalten“ eingeschaltet ist, und die automatische Steigerung stoppt immer bei Stufe 3.
- Eigene Karten unterliegen denselben Regeln wie die mitgelieferten (Vorlieben, Partner, Kleidung), werden aber nicht inhaltlich gefiltert. Sie liegen nur im Browser deines Geräts, nie im Repo.

## Backup

Eigene Karten, Spieler, Einstellungen, eigene Titel und Spielstände liegen nur im Speicher von Safari. Wenn du die Website-Daten löschst, die App entfernst oder das Gerät wechselst, sind sie weg. Deshalb regelmäßig ein **Komplett-Backup** erstellen (Spielstände, dann Backup erstellen). Die Datei `insideme-backup-JJJJ-MM-TT.json` landet über das Teilen-Menü zum Beispiel in iCloud Drive oder in Dateien. Zum Wiederherstellen die Datei auswählen, die Vorschau prüfen und zwischen „zusammenführen“ und „alles ersetzen“ wählen. Nach mehr als 14 Tagen mit Änderungen erinnert die App ans Backup. Backup-Dateien gehören nie ins Repo.

## Release

Vor jedem Release `VERSION` in `sw.js` und in `js/version.js` erhöhen (ein Test prüft Gleichheit). Sonst behalten bereits installierte iPads die alten Dateien aus dem Cache. Neue App-Dateien müssen in `DATEIEN` in `sw.js` stehen (auch das prüft ein Test).

## Lokal entwickeln

```
python3 -m http.server 8765   # dann http://localhost:8765
node --test                   # Tests (Node >= 20)
```

Eigene Karten und Backups werden nur lokal im Browser gespeichert und gehören nie ins Repo.
