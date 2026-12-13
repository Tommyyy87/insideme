// Sichert den laufenden Stand, bevor er überschrieben wird. Scheitert das Sichern, fragt ein Dialog nach.
import { bestaetige } from "./bestaetigen.js";
import { store } from "./store.js";
import { archiviereLaufend, darfLaufendErsetzen } from "../core/saves.js";

/** Zeigt den Dialog; löst mit true nur bei „Trotzdem fortfahren“. */
const frageTrotzdem = () =>
  bestaetige({
    titel: "Das laufende Spiel konnte nicht gesichert werden",
    text: "Wenn du fortfährst, geht der Stand des laufenden Spiels verloren. Erstelle vorher ein Backup oder brich ab.",
    ja: "Trotzdem fortfahren",
  });

/**
 * @returns {Promise<boolean>} true, wenn der laufende Stand ersetzt werden darf
 *   (gesichert, nichts zu sichern oder ausdrücklich bestätigt); false = abbrechen, nichts verändern.
 */
export async function darfSpielErsetzen() {
  const r = archiviereLaufend(store);
  if (darfLaufendErsetzen(r, false)) return true;
  return darfLaufendErsetzen(r, await frageTrotzdem());
}
