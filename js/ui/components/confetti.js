// Kleines Canvas-Konfetti ohne Bibliothek. Bei reduzierter Bewegung oder abgeschalteten Animationen passiert nichts.
export function bewegungAus() {
  return document.documentElement.classList.contains("no-motion") || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

const FARB_VARIABLEN = ["--c-accent", "--c-surface", "--c-on-bg", "--c-on-surface", "--c-on-accent"];
const ALPHAS = [1, 0.85, 0.7];

/** Palette ausschließlich aus den Theme-Variablen (ohne Doppelte). */
function themeFarben() {
  const stil = getComputedStyle(document.documentElement);
  return [...new Set(FARB_VARIABLEN.map((v) => stil.getPropertyValue(v).trim()).filter(Boolean))];
}

/** Startet einen Konfettiregen; liefert eine Funktion, die ihn sofort beendet. */
export function startConfetti({ anzahl = 160, dauer = 3200 } = {}) {
  if (bewegungAus()) return () => {};
  const farben = themeFarben();
  if (farben.length === 0) return () => {};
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

  const teile = Array.from({ length: anzahl }, () => ({
    x: w * (0.15 + Math.random() * 0.7),
    y: h * 0.35,
    vx: (Math.random() - 0.5) * 16,
    vy: -6 - Math.random() * 12,
    gr: 6 + Math.random() * 8,
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.4,
    farbe: farben[Math.floor(Math.random() * farben.length)],
    alpha: ALPHAS[Math.floor(Math.random() * ALPHAS.length)],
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
    const fade = t > dauer - 800 ? Math.max(0, (dauer - t) / 800) : 1;
    for (const p of teile) {
      p.vy += 0.28;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = fade * p.alpha;
      ctx.fillStyle = p.farbe;
      ctx.fillRect(-p.gr / 2, -p.gr / 4, p.gr, p.gr / 2);
      ctx.restore();
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return ende;
}
