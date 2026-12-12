// Spiel aus einem Spielstand fortsetzen: Kontext (mod, ctx) neu aufbauen, Zustand und Spieler aus dem Snapshot.
import { go } from "./router.js";
import { store } from "./store.js";
import { ladeSpielKontext, mergeEinstellungen } from "./game-loader.js";
import { playScreenFor } from "./play-route.js";
import { snapshotState, autosave } from "../core/saves.js";
import { darfSpielErsetzen } from "./archiv-dialog.js";

/**
 * Setzt ein Spiel fort. Nutzt ausschließlich die Spieler und den Zustand im Snapshot, nie die aktuelle Spielerliste.
 * @param {{alsLaufend?: boolean}} opt alsLaufend: Snapshot wird zum neuen laufenden Stand (Laden eines Spielstands);
 *   der bisherige laufende Stand wird vorher als Spielstand gesichert.
 * @returns {Promise<boolean>} false, wenn die Person abgebrochen hat (nichts verändert); wirft mit deutscher Meldung, wenn das Spiel nicht geladen werden kann (nichts wird verändert)
 */
export async function setzeSpielFort(snapshot, { alsLaufend = false } = {}) {
  let kontext;
  try {
    kontext = await ladeSpielKontext(snapshot.spielId, snapshot.rundenEinstellungen, { store });
  } catch (err) {
    throw new Error(`Das Spiel konnte nicht geladen werden (${err.message}).`);
  }
  const { game, mod, ctx } = kontext;
  if (alsLaufend) {
    if (!(await darfSpielErsetzen())) return false;
    autosave(store, { spielId: snapshot.spielId, gameState: snapshot.gameState, rundenEinstellungen: snapshot.rundenEinstellungen });
  }
  go(playScreenFor(game), {
    game,
    mod,
    ctx,
    state: snapshotState(snapshot),
    stufe4: store.get("stufe4", false) === true,
    einstellungen: mergeEinstellungen(snapshot.rundenEinstellungen, true),
  });
  return true;
}
