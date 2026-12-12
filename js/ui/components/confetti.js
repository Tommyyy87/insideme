// Kleines Canvas-Konfetti ohne Bibliothek. Bei reduzierter Bewegung oder abgeschalteten Animationen passiert nichts.
export function bewegungAus() {
  return document.documentElement.classList.contains("no-motion") || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

const FEST_FARBEN = ["#ffd23f", "#ff5d8f", "#4cc9f0", "#7bd88f", "#ff9f1c", "#b388ff"];

/** Startet einen Konfettiregen; liefert eine Funktion, die ihn sofort beendet. */
export function startConfetti({ anzahl = 160, dauer = 3200 } = {}) {
  if (bewegungAus()) return () => {};
  const canvas = document.createElement("canvas");
  canvas.className = "confetti-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const dpr = window.devicePixelRatio || 1;
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  document.body.append(canvas);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  const stil = getComputedStyle(document.documentElement);
  const farben = [...FEST_FARBEN, stil.getPropertyValue("--c-accent").trim()].filter(Boolean);
  const teile = Array.from({ length: anzahl }, () => ({
    x: w * (0.15 + Math.random() * 0.7),
    y: h * 0.35,
    vx: (Math.random() - 0.5) * 16,
    vy: -6 - Math.random() * 12,
    gr: 6 + Math.random() * 8,
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.4,
    farbe: farben[Math.floor(Math.random() * farben.length)],
  }));

  let raf = 0;
  let aus = false;
  const start = performance.now();
  function ende() {
    if (aus) return;
    aus = true;
    cancelAnimationFrame(raf);
    canvas.remove();
  }
  function frame(jetzt) {
    if (aus) return;
    const t = jetzt - start;
    if (t > dauer) return ende();
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = t > dauer - 800 ? Math.max(0, (dauer - t) / 800) : 1;
    for (const p of teile) {
      p.vy += 0.28;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.farbe;
      ctx.fillRect(-p.gr / 2, -p.gr / 4, p.gr, p.gr / 2);
      ctx.restore();
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return ende;
}
