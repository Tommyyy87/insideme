// PIN-Regeln (nur Sichtschutz, keine Verschlüsselung). Reine Logik.
export function istGueltigePin(pin) {
  return typeof pin === "string" && /^[0-9]{4}$/.test(pin);
}

/** @returns {string|null} Fehlertext oder null, wenn die neue PIN gültig und bestätigt ist. */
export function pruefeNeuePin(neu, wiederholung) {
  if (!istGueltigePin(neu)) return "Die PIN muss aus genau 4 Ziffern bestehen.";
  if (neu !== wiederholung) return "Die beiden Eingaben stimmen nicht überein.";
  return null;
}

/**
 * „PIN vergessen“: entfernt PIN und Altersbestätigung (die Person muss die Altersabfrage neu bestätigen).
 * Alle anderen Daten bleiben unangetastet.
 */
export function pinVergessen(store) {
  store.remove("pin");
  store.remove("ageOk");
}
