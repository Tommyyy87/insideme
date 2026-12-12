// Schlüssel-Wert-Speicher mit JSON und Präfix. Kein direkter Zugriff auf localStorage.
const PREFIX = "insideme.";

/** Schlüssel mit Nutzdaten: jedes erfolgreiche Schreiben setzt `letzteAenderung` (Auslöser der Backup-Erinnerung). */
export const GEAENDERTE_SCHLUESSEL = ["spieler", "gruppen", "eigeneKarten", "eigeneTitel", "rundenEinstellungen", "spielstaende", "theme", "stufe4", "animationen"];

/** In-Memory-Backend (Tests und Fallback, wenn localStorage nicht nutzbar ist). */
export function memoryBackend() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
  };
}

export function createStore(backend, { now = () => new Date() } = {}) {
  const markiere = (key) => {
    if (!GEAENDERTE_SCHLUESSEL.includes(key)) return;
    try {
      backend.setItem(`${PREFIX}letzteAenderung`, JSON.stringify(now().toISOString()));
    } catch {
      /* Zeitstempel ist nur ein Hinweis */
    }
  };
  return {
    get(key, fallback) {
      try {
        const raw = backend.getItem(PREFIX + key);
        return raw === null || raw === undefined ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    /** Roher gespeicherter Text (oder null) – für exakte Wiederherstellung, auch kaputter Werte. */
    getRaw(key) {
      try {
        const raw = backend.getItem(PREFIX + key);
        return raw === undefined ? null : raw;
      } catch {
        return null;
      }
    },
    /** Schreibt rohen Text zurück (ohne letzteAenderung zu setzen). @returns {boolean} */
    setRaw(key, text) {
      try {
        backend.setItem(PREFIX + key, text);
        return true;
      } catch {
        return false;
      }
    },
    /** @returns {boolean} false, wenn Speichern nicht möglich war (Quota/Privatmodus). */
    set(key, value) {
      try {
        backend.setItem(PREFIX + key, JSON.stringify(value));
        markiere(key);
        return true;
      } catch {
        return false;
      }
    },
    remove(key) {
      try {
        backend.removeItem(PREFIX + key);
        markiere(key);
      } catch {
        /* ignorieren */
      }
    },
  };
}

/**
 * Wählt das Backend. localStorage bleibt erhalten, solange der Zugriff selbst funktioniert
 * (auch bei vollem Speicher, damit vorhandene Daten lesbar bleiben); nur wenn der Zugriff
 * wirft, wird auf den Arbeitsspeicher ausgewichen. persistent=false → Hinweis anzeigen.
 */
export function pickBackend(getLocalStorage) {
  let ls;
  try {
    ls = getLocalStorage();
    ls.getItem("insideme.__probe");
  } catch {
    return { backend: memoryBackend(), persistent: false };
  }
  try {
    ls.setItem("insideme.__probe", "1");
    ls.removeItem("insideme.__probe");
    return { backend: ls, persistent: true };
  } catch {
    return { backend: ls, persistent: false };
  }
}
