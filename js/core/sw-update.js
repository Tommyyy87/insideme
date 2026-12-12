// Entscheidungen für den Service-Worker-Update (reine Logik).
export const PRUEF_INTERVALL_MS = 60 * 60 * 1000;

/** Neu laden nur, wenn DIESE Seite das Update per Tippen angefordert hat und noch nicht neu lädt. */
export function sollNeuLaden({ angefordert, schonGeladen }) {
  return angefordert === true && schonGeladen !== true;
}

/** Update-Prüfung höchstens einmal pro Intervall. */
export function darfPruefen(letzte, jetzt, intervall = PRUEF_INTERVALL_MS) {
  return letzte == null || jetzt - letzte >= intervall;
}
