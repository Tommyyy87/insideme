// Gemeinsamer Speicher der App: localStorage, bei nicht nutzbarem Zugriff im Arbeitsspeicher.
import { createStore, pickBackend } from "../core/storage.js";

const picked = pickBackend(() => window.localStorage);

/** false, wenn Speichern nicht zuverlässig möglich ist (Privatmodus, voller Speicher). */
export const persistent = picked.persistent;

export const store = createStore(picked.backend);
