// PIN-Sperre: reiner Sichtschutz beim Start (keine Verschlüsselung, keine Sperre nach Fehlversuchen).
import { registerScreen, go } from "../router.js";
import { el, button } from "../dom.js";
import { store } from "../store.js";
import { istGueltigePin, pinVergessen } from "../../core/pin.js";
import { bestaetige } from "../bestaetigen.js";
import { icon } from "../icons.js";

export function pinGesetzt() {
  return istGueltigePin(store.get("pin", null));
}

/** Erster Bildschirm nach der Altersbestätigung: PIN-Abfrage, wenn eine PIN gesetzt ist. */
export function startZiel() {
  return pinGesetzt() ? "pin" : "home";
}

registerScreen("pin", (root) => {
  const richtig = store.get("pin", null);
  if (!istGueltigePin(richtig)) return go("home");
  let eingabe = "";
  const s = el("section", "screen center");
  const panel = el("div", "glass gate-card pin-panel");
  const siegel = el("span", "icon-disc icon-disc--xl gate-badge");
  siegel.setAttribute("aria-hidden", "true");
  siegel.append(icon("lock", { size: 30 }));
  panel.append(siegel, el("h1", "", "PIN eingeben"));
  const punkte = el("div", "pin-dots");
  punkte.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 4; i++) punkte.append(el("span", "pin-dot"));
  const status = el("p", "pin-status muted", "Sichtschutz, keine Verschlüsselung");
  status.setAttribute("role", "status");
  const pad = el("div", "pin-pad");

  const zeichne = () => [...punkte.children].forEach((d, i) => d.classList.toggle("filled", i < eingabe.length));
  function falsch() {
    eingabe = "";
    status.textContent = "Falsche PIN – bitte noch einmal";
    status.classList.add("form-error");
    status.classList.remove("muted");
    panel.classList.remove("shake");
    void panel.offsetWidth;
    panel.classList.add("shake");
    zeichne();
  }
  function taste(ziffer) {
    if (eingabe.length >= 4) return;
    eingabe += ziffer;
    zeichne();
    if (eingabe.length < 4) return;
    if (eingabe === richtig) go("home");
    else falsch();
  }
  for (const z of ["1", "2", "3", "4", "5", "6", "7", "8", "9"]) pad.append(button(z, () => taste(z), "btn pin-key"));
  pad.append(el("span"));
  pad.append(button("0", () => taste("0"), "btn pin-key"));
  const weg = button("", () => { eingabe = eingabe.slice(0, -1); zeichne(); }, "btn btn--ghost pin-key");
  weg.setAttribute("aria-label", "Letzte Ziffer löschen");
  weg.append(icon("back", { size: 28 }));
  pad.append(weg);

  const onKey = (ev) => {
    if (/^[0-9]$/.test(ev.key)) taste(ev.key);
    else if (ev.key === "Backspace") { eingabe = eingabe.slice(0, -1); zeichne(); }
  };
  document.addEventListener("keydown", onKey);
  const vergessen = button("PIN vergessen?", async () => {
    const ja = await bestaetige({
      titel: "PIN vergessen?",
      text: "Die PIN wird entfernt und die Altersbestätigung zurückgesetzt. Deine Daten bleiben erhalten.",
      ja: "PIN entfernen",
    });
    if (!ja) return;
    pinVergessen(store);
    go("age-gate");
  }, "btn btn--ghost pin-forgot");
  panel.append(punkte, status, pad, vergessen);
  s.append(panel);
  root.append(s);
  return () => document.removeEventListener("keydown", onKey);
});
