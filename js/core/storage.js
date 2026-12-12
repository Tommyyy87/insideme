// Schlüssel-Wert-Speicher mit JSON und Präfix. Kein direkter Zugriff auf localStorage.
const PREFIX = "insideme.";

/** In-Memory-Backend (Tests und Fallback, wenn localStorage nicht nutzbar ist). */
export function memoryBackend() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
  };
}

export function createStore(backend) {
  return {
    get(key, fallback) {
      try {
        const raw = backend.getItem(PREFIX + key);
        return raw === null || raw === undefined ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    /** @returns {boolean} false, wenn Speichern nicht möglich war (Quota/Privatmodus). */
    set(key, value) {
      try {
        backend.setItem(PREFIX + key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
    remove(key) {
      try {
        backend.removeItem(PREFIX + key);
      } catch {
        /* ignorieren */
      }
    },
  };
}
