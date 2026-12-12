// Gemeinsamer Speicher der App: localStorage, bei Fehler (Privatmodus) im Arbeitsspeicher.
import { createStore, memoryBackend } from "../core/storage.js";

/** false, wenn localStorage nicht nutzbar ist und nur im Arbeitsspeicher gespeichert wird. */
export let persistent = true;

function pickBackend() {
  try {
    const ls = window.localStorage;
    const probe = "insideme.__probe";
    ls.setItem(probe, "1");
    ls.removeItem(probe);
    return ls;
  } catch {
    persistent = false;
    return memoryBackend();
  }
}

export const store = createStore(pickBackend());
