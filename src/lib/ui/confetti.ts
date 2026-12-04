import { reducedMotion } from "./haptics";

const COLORS = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#6250d6", "#d6455a"];

/**
 * Festejo: una lluvia corta de papelitos desde arriba, en un canvas que se borra solo.
 * Sin librerías; con "Reducir movimiento" no se muestra.
 */
export function confetti(count = 140) {
  if (typeof window === "undefined" || reducedMotion()) return;
  const canvas = document.createElement("canvas");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "70" });
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas.remove();
  ctx.scale(dpr, dpr);

  const parts = Array.from({ length: count }, () => ({
    x: w / 2 + (Math.random() - 0.5) * w * 0.3,
    y: h * 0.25,
    vx: (Math.random() - 0.5) * 14,
    vy: -Math.random() * 13 - 5,
    size: 5 + Math.random() * 6,
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.35,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
  }));
  const start = performance.now();
  const DURATION = 2600;

  const frame = (now: number) => {
    const t = now - start;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - DURATION * 0.65) / (DURATION * 0.35));
    for (const p of parts) {
      p.vy += 0.32;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      // Papelito que "gira": se achica en un eje.
      ctx.fillRect(-p.size / 2, (-p.size / 2) * Math.abs(Math.cos(p.rot * 2)), p.size, p.size * 0.6 * Math.abs(Math.cos(p.rot * 2)) + 1);
      ctx.restore();
    }
    if (t < DURATION) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
