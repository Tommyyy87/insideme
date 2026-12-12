// Countdown als Fortschrittsring um die Zahl; Tippen startet/stoppt, am Ende blinkt die Anzeige (kein Ton).
import { el } from "../dom.js";
import { icon } from "../icons.js";

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const NS = "http://www.w3.org/2000/svg";
const R = 44;
const UMFANG = 2 * Math.PI * R;

function ring() {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("class", "timer-ring__svg");
  svg.setAttribute("aria-hidden", "true");
  for (const k of ["track", "fill"]) {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", "50");
    c.setAttribute("cy", "50");
    c.setAttribute("r", String(R));
    c.setAttribute("class", `timer-ring__${k}`);
    svg.append(c);
  }
  const fill = svg.querySelector(".timer-ring__fill");
  fill.style.strokeDasharray = String(UMFANG);
  return { svg, fill };
}

/** @returns {{el: HTMLButtonElement, stop: () => void}} */
export function createTimer(sekunden, { gross = false } = {}) {
  const b = el("button", `timer-ring${gross ? " timer-ring--gross" : ""}`);
  b.type = "button";
  let rest = sekunden;
  let id = null;
  const { svg, fill } = ring();
  const zeit = el("span", "timer-ring__time");
  const sym = el("span", "timer-ring__icon");
  sym.append(icon("play", { size: 16 }));
  b.append(svg, sym, zeit);

  const zeige = (zustand) => {
    b.dataset.state = zustand;
    zeit.textContent = zustand === "bereit" ? fmt(sekunden) : zustand === "fertig" ? "Zeit um!" : fmt(rest);
    b.setAttribute("aria-label", zustand === "bereit" ? `Timer ${fmt(sekunden)} starten` : zustand === "fertig" ? "Zeit um" : `Timer läuft, noch ${fmt(rest)}. Antippen zum Stoppen`);
    fill.style.strokeDashoffset = String(zustand === "fertig" ? UMFANG : UMFANG * (1 - (zustand === "bereit" ? 1 : rest / sekunden)));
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
