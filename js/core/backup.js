// Komplett-Backup und Kartenpakete. Reine Logik, ohne DOM.
// Grundsatz: Daten gehen nie verloren – geprüft wird vor dem ersten Schreiben (alles oder nichts),
// ungültige Karten bleiben erhalten, bei einem Schreibfehler wird alles zurückgerollt.
import { validateCard } from "./customcards.js";
import { loadAutosave, spielTitel, formatZeit } from "./saves.js";

export const BACKUP_FORMAT = "insideme-backup";
export const PACK_FORMAT = "insideme-pack";
export const VERSION = 1;
export const REMINDER_TAGE = 14;

const LISTEN = ["spieler", "gruppen", "eigeneKarten", "eigeneTitel", "spielstaende"];
// Einstellungen im Backup: Speicher-Schlüssel -> Prüfung des Werts.
const EINSTELLUNGEN = {
  rundenEinstellungen: (v) => isObj(v),
  theme: (v) => typeof v === "string",
  stufe4: (v) => typeof v === "boolean",
  animationen: (v) => typeof v === "boolean",
};
// Die PIN gehört nie ins Backup (weder Export noch Import): eine fremde oder unbekannte PIN würde die Person aussperren.

const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const pad = (n) => String(n).padStart(2, "0");
const json = (x) => JSON.stringify(x);

// ---------- Backup erstellen ----------

/** Liste aus dem Speicher; alles, was keine Liste ist, zählt als leer. Einträge bleiben roh (auch ungültige). */
const liste = (store, key) => {
  const v = store.get(key, []);
  return Array.isArray(v) ? v : [];
};

/**
 * Der laufende Stand als zusätzlicher automatischer Spielstand (Vorlage: archiviereLaufend in saves.js),
 * damit ein Backup mitten im Spiel nichts verliert. Schon enthaltener Inhalt wird nicht doppelt aufgenommen.
 * Die id ist aus der Zeit abgeleitet, damit mehrfaches Einspielen keine Dubletten erzeugt.
 */
function mitLaufend(store, stande) {
  const l = loadAutosave(store);
  if (!l) return stande;
  const inhalt = json(l.gameState);
  if (stande.some((e) => isObj(e) && ((e.zeit === l.zeit && e.spielId === l.spielId) || (e.auto === true && e.spielId === l.spielId && json(e.gameState) === inhalt)))) return stande;
  const eintrag = { ...l, id: `save-auto-${l.zeit}`, name: `Automatisch gesichert: ${spielTitel(l.spielId)} ${formatZeit(l.zeit)}`.trim(), auto: true };
  return [...stande, eintrag];
}

/** Komplett-Backup. `ageOk` und die PIN gehören nie dazu; der laufende Stand nur als automatischer Spielstand. */
export function createBackup(store, now = new Date()) {
  const einstellungen = {};
  for (const key of Object.keys(EINSTELLUNGEN)) {
    const v = store.get(key, undefined);
    if (v !== undefined && v !== null) einstellungen[key] = v;
  }
  return {
    format: BACKUP_FORMAT,
    version: VERSION,
    erstellt: now.toISOString(),
    daten: {
      spieler: liste(store, "spieler"),
      gruppen: liste(store, "gruppen"),
      einstellungen,
      eigeneKarten: liste(store, "eigeneKarten"),
      eigeneTitel: liste(store, "eigeneTitel"),
      spielstaende: mitLaufend(store, liste(store, "spielstaende")),
    },
  };
}

export const backupFilename = (now = new Date()) => `insideme-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;

/** Merkt sich den Zeitpunkt des letzten erfolgreichen Exports. */
export const markBackupDone = (store, now = new Date()) => store.set("letztesBackup", now.toISOString());

// ---------- Backup prüfen ----------

/** Prüft ein geparstes Backup-Objekt. @returns {string|null} deutsche Fehlermeldung oder null */
function pruefeBackup(b) {
  if (!isObj(b)) return "Das ist kein Backup von „Spieleabend“.";
  if (b.format !== BACKUP_FORMAT) return "Das ist kein Backup von „Spieleabend“ (falsches Dateiformat).";
  if (b.version !== VERSION) {
    return Number.isInteger(b.version) && b.version > VERSION
      ? "Dieses Backup stammt aus einer neueren Version der App. Bitte die App aktualisieren."
      : "Die Version dieses Backups wird nicht unterstützt.";
  }
  if (!isObj(b.daten)) return "Im Backup fehlen die Daten.";
  for (const key of LISTEN) {
    const l = b.daten[key];
    if (l !== undefined && !Array.isArray(l)) return `Im Backup ist „${key}“ keine Liste – die Datei ist beschädigt.`;
    // Eigene Karten dürfen Ungültiges enthalten (bleibt erhalten); alle anderen Listen bestehen aus Objekten.
    if (l !== undefined && key !== "eigeneKarten" && !l.every(isObj)) return `Im Backup enthält „${key}“ ungültige Einträge – die Datei ist beschädigt.`;
  }
  const e = b.daten.einstellungen;
  if (e !== undefined) {
    if (!isObj(e)) return "Im Backup sind die Einstellungen beschädigt.";
    for (const [key, ok] of Object.entries(EINSTELLUNGEN)) {
      if (e[key] !== undefined && !ok(e[key])) return `Im Backup ist die Einstellung „${key}“ ungültig.`;
    }
  }
  return null;
}

/**
 * Liest den Text einer Backup-Datei. Berührt den Speicher nie.
 * @returns {{ok: true, backup: object, vorschau: {spieler: number, karten: number, spielstaende: number}} | {ok: false, fehler: string}}
 */
export function parseBackup(text) {
  let b;
  try {
    b = JSON.parse(text);
  } catch {
    return { ok: false, fehler: "Die Datei ist keine gültige JSON-Datei und kein Backup von „Spieleabend“." };
  }
  const fehler = pruefeBackup(b);
  if (fehler) return { ok: false, fehler };
  const n = (key) => (Array.isArray(b.daten[key]) ? b.daten[key].length : 0);
  return { ok: true, backup: b, vorschau: { spieler: n("spieler"), karten: n("eigeneKarten"), spielstaende: n("spielstaende") } };
}

// ---------- Backup einspielen ----------

/** Schlüssel zum Zusammenführen: `id`, bei Gruppen (ohne id) der Name; sonst null. */
function schluessel(e) {
  if (!isObj(e)) return null;
  if (typeof e.id === "string" && e.id) return `id:${e.id}`;
  if (typeof e.name === "string" && e.name && !("id" in e)) return `name:${e.name}`;
  return null;
}

/**
 * Führt zwei Listen zusammen: gleicher Schlüssel → Backup gewinnt (an der Stelle des lokalen Eintrags),
 * lokale Einträge bleiben, neue kommen hinten dazu. Einträge ohne Schlüssel (auch ungültige Karten) werden nie
 * verworfen und nur dann nicht doppelt aufgenommen, wenn sie identisch schon vorhanden sind.
 */
function fuehreZusammen(lokal, backup) {
  const aus = [...lokal];
  const pos = new Map();
  aus.forEach((e, i) => {
    const k = schluessel(e);
    if (k !== null && !pos.has(k)) pos.set(k, i);
  });
  const ersetzt = new Set();
  for (const b of backup) {
    const k = schluessel(b);
    if (k !== null && pos.has(k) && !ersetzt.has(k)) {
      aus[pos.get(k)] = b;
      ersetzt.add(k);
    } else if (k !== null && !pos.has(k)) {
      pos.set(k, aus.length);
      ersetzt.add(k);
      aus.push(b);
    } else if (!aus.some((e) => json(e) === json(b))) aus.push(b);
  }
  return aus;
}

/**
 * Doppelte ids in einer Liste: der erste gewinnt. Eigene Karten verlieren nur exakte Duplikate
 * (abweichende Einträge mit gleicher id bleiben, damit nichts verloren geht).
 */
function ohneDubletten(liste, key) {
  const gesehen = new Map();
  return liste.filter((e) => {
    const k = schluessel(e);
    if (k === null) return true;
    if (!gesehen.has(k)) { gesehen.set(k, [json(e)]); return true; }
    if (key === "eigeneKarten") {
      if (gesehen.get(k).includes(json(e))) return false;
      gesehen.get(k).push(json(e));
      return true;
    }
    return false;
  });
}

/**
 * Spielt ein (geparstes) Backup ein. Alles oder nichts: erst prüfen, dann schreiben; scheitert ein Schreibvorgang,
 * wird der vorherige Stand wiederhergestellt.
 * @param {"zusammenfuehren"|"ersetzen"} modus
 * @returns {{ok: true, geschrieben: string[]} | {ok: false, fehler: string}}
 */
export function applyBackup(store, backup, modus) {
  if (modus !== "zusammenfuehren" && modus !== "ersetzen") return { ok: false, fehler: "Unbekannter Modus." };
  const fehler = pruefeBackup(backup);
  if (fehler) return { ok: false, fehler };

  const geplant = new Map(); // Schlüssel -> neuer Wert, undefined = entfernen
  const d = backup.daten;
  for (const key of LISTEN) {
    if (d[key] === undefined) continue;
    const lokal = store.get(key, []);
    if (modus === "zusammenfuehren" && !Array.isArray(lokal)) {
      return { ok: false, fehler: `Die vorhandenen Daten („${key}“) sind beschädigt – Zusammenführen würde sie überschreiben. Bitte „Alles ersetzen“ wählen.` };
    }
    const neu = ohneDubletten(d[key], key);
    geplant.set(key, modus === "ersetzen" ? neu : fuehreZusammen(lokal, neu));
  }
  if (d.einstellungen !== undefined) {
    for (const key of Object.keys(EINSTELLUNGEN)) {
      if (d.einstellungen[key] !== undefined) geplant.set(key, d.einstellungen[key]);
      else if (modus === "ersetzen") geplant.set(key, undefined);
    }
  }

  const vorher = new Map([...geplant.keys()].map((k) => [k, store.getRaw(k)])); // roh: null = fehlte
  const zurueck = () => {
    let vollstaendig = true;
    for (const [k, raw] of vorher) {
      if (raw === null) store.remove(k);
      else if (!store.setRaw(k, raw)) vollstaendig = false;
      if (raw === null && store.getRaw(k) !== null) vollstaendig = false;
    }
    return vollstaendig;
  };
  for (const [k, v] of geplant) {
    const ok = v === undefined ? (store.remove(k), true) : store.set(k, v);
    if (!ok) {
      return zurueck()
        ? { ok: false, fehler: "Der Speicher ist voll oder nicht verfügbar. Es wurde nichts verändert." }
        : { ok: false, fehler: "Der Speicher ist voll oder nicht verfügbar und der alte Stand konnte nicht vollständig wiederhergestellt werden. Bitte die Daten prüfen und ein Backup erstellen." };
    }
  }
  return { ok: true, geschrieben: [...geplant.keys()] };
}

// ---------- Erinnerung ----------

const zeit = (s) => {
  if (typeof s !== "string") return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : t;
};

/**
 * Backup-Erinnerung: letztes Backup länger als 14 Tage her UND seitdem Änderungen.
 * Noch nie gesichert: sobald es Änderungen gibt.
 */
export function needsReminder(letztesBackup, letzteAenderung, now = new Date()) {
  const aenderung = zeit(letzteAenderung);
  if (aenderung === null) return false;
  const backup = zeit(letztesBackup);
  if (backup === null) return true;
  return now.getTime() - backup > REMINDER_TAGE * 86400000 && aenderung > backup;
}

// ---------- Kartenpakete ----------

/** Kartenpaket zum Weitergeben. */
export const exportPack = (karten, name) => ({ format: PACK_FORMAT, version: VERSION, name: String(name ?? "").trim() || "Kartenpaket", karten });

/**
 * Liest ein Kartenpaket. Ungültige Karten werden gezählt und nicht übernommen (die Datei bleibt ja erhalten).
 * @returns {{ok: true, pack: {name: string, karten: object[]}, ungueltig: number} | {ok: false, fehler: string}}
 */
export function parsePack(text) {
  let p;
  try {
    p = JSON.parse(text);
  } catch {
    return { ok: false, fehler: "Die Datei ist keine gültige JSON-Datei und kein Kartenpaket." };
  }
  if (!isObj(p) || p.format !== PACK_FORMAT) return { ok: false, fehler: "Das ist kein Kartenpaket von „Spieleabend“." };
  if (p.version !== VERSION) {
    return { ok: false, fehler: Number.isInteger(p.version) && p.version > VERSION ? "Dieses Kartenpaket stammt aus einer neueren Version der App." : "Die Version dieses Kartenpakets wird nicht unterstützt." };
  }
  if (!Array.isArray(p.karten)) return { ok: false, fehler: "Im Kartenpaket fehlt die Kartenliste." };
  const karten = p.karten.filter((k) => validateCard(k).length === 0);
  return { ok: true, pack: { name: typeof p.name === "string" && p.name.trim() ? p.name.trim() : "Kartenpaket", karten }, ungueltig: p.karten.length - karten.length };
}

function neueKartenId() {
  const c = globalThis.crypto;
  return `eigen-${typeof c?.randomUUID === "function" ? c.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`}`;
}

/**
 * Fügt die Karten eines gelesenen Pakets zu den eigenen Karten hinzu. Kollidiert eine id mit einer anderen Karte,
 * bekommt die neue Karte eine neue id; eine identische Karte wird nicht doppelt angelegt.
 * Bestehende Einträge (auch ungültige) bleiben unverändert.
 * @returns {{ok: true, hinzugefuegt: number, uebersprungen: number} | {ok: false, fehler: string}}
 */
export function importPack(store, pack, idFn = neueKartenId) {
  const roh = store.get("eigeneKarten", []);
  if (!Array.isArray(roh)) return { ok: false, fehler: "Die vorhandenen eigenen Karten sind beschädigt – es wurde nichts verändert." };
  const belegt = new Set(roh.map((k) => (isObj(k) ? k.id : undefined)).filter(Boolean));
  const neu = [];
  let uebersprungen = 0;
  for (const k of pack.karten) {
    const gleich = [...roh, ...neu].some((e) => json(e) === json(k));
    if (gleich) { uebersprungen += 1; continue; }
    let karte = k;
    if (belegt.has(k.id)) {
      let id = idFn();
      while (belegt.has(id)) id = idFn();
      karte = { ...k, id };
    }
    belegt.add(karte.id);
    neu.push(karte);
  }
  if (neu.length === 0) return { ok: true, hinzugefuegt: 0, uebersprungen };
  if (!store.set("eigeneKarten", [...roh, ...neu])) return { ok: false, fehler: "Speichern nicht möglich – Backup erstellen. Es wurde nichts verändert." };
  return { ok: true, hinzugefuegt: neu.length, uebersprungen };
}
