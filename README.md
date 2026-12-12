# insideme – Spieleabend

Offline-fähige Partyspiel-Web-App für Erwachsene (18+) fürs iPad: „Wahrheit oder Pflicht“ und „Ich hab noch nie“ mit Spielerregeln, Kleidungszähler, Punkten, Preisverleihung, eigenen Karten und Backup.

Reine statische Seite (HTML, CSS, ES-Module), kein Build-Schritt, keine Abhängigkeiten.
Live: https://tommyyy87.github.io/insideme/

## Auf dem iPad installieren

1. Die Seite in **Safari** öffnen: https://tommyyy87.github.io/insideme/
2. Teilen-Symbol antippen und **„Zum Home-Bildschirm“** wählen.
3. Die App startet danach wie eine normale App im Vollbild und läuft offline.

## Release

Vor jedem Release `VERSION` in `sw.js` und in `js/version.js` erhöhen (ein Test prüft Gleichheit). Sonst behalten bereits installierte iPads die alten Dateien aus dem Cache. Neue App-Dateien müssen in `DATEIEN` in `sw.js` stehen (auch das prüft ein Test).

## Lokal entwickeln

```
python3 -m http.server 8765   # dann http://localhost:8765
node --test                   # Tests (Node >= 20)
```

Eigene Karten und Backups werden nur lokal im Browser gespeichert und gehören nie ins Repo.
