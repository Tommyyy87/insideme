// Countdown per Tippen starten; am Ende blinkt die Anzeige (kein Ton).
import { el } from "../dom.js";

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** @returns {{el: HTMLButtonElement, stop: () => void}} */
export function createTimer(sekunden) {
  const b = el("button", "btn timer");
  b.type = "button";
  let rest = sekunden;
  let id = null;

  const zeige = (zustand) => {
    b.dataset.state = zustand;
    b.textContent = zustand === "bereit" ? `Timer ${fmt(sekunden)} starten` : zustand === "fertig" ? "Zeit um!" : fmt(rest);
  };
  const stop = () => {
    if (id !== null) clearInterval(id);
    id = null;
  };
  const start = () => {
    rest = sekunden;
    zeige("laeuft");
    id = setInterval(() => {
      rest -= 1;
      if (rest <= 0) {
        stop();
        zeige("fertig");
      } else zeige("laeuft");
    }, 1000);
  };
  b.addEventListener("click", () => {
    if (id !== null) {
      stop();
      zeige("bereit");
    } else start();
  });
  zeige("bereit");
  return { el: b, stop };
}
