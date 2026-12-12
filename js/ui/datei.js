// Dateien ablegen (Teilen-Menü oder Download) und lesen. Nur Browser.

/**
 * Gibt eine Textdatei an die Person: Teilen-Menü, wenn der Browser Dateien teilen kann, sonst Download.
 * Muss direkt aus einem Klick aufgerufen werden (Teilen verlangt eine Nutzeraktion).
 * @returns {Promise<"geteilt"|"heruntergeladen"|"abgebrochen"|"fehler">} "fehler": weder Teilen noch Download ließ sich auslösen
 */
export async function speichereDatei(name, text, mime = "application/json") {
  const datei = new File([text], name, { type: mime });
  if (typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [datei] })) {
    try {
      await navigator.share({ files: [datei], title: name });
      return "geteilt";
    } catch (err) {
      if (err?.name === "AbortError") return "abgebrochen";
      // Teilen nicht möglich: Download als Rückfall
    }
  }
  try {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.hidden = true;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return "heruntergeladen";
  } catch {
    return "fehler";
  }
}

/** Liest eine ausgewählte Datei als Text. */
export const leseDatei = (datei) => datei.text();
