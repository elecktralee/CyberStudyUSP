import React, { useEffect, useRef } from "react";

export function VictoryConfettiCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return;

    const parent = canvas.parentElement;
    const w = parent?.clientWidth || 560;
    const h = parent?.clientHeight || 420;
    canvas.width = w;
    canvas.height = h;

    const palette = ["#f2cf66", "#ff4c4c", "#38bdf8", "#4ade80", "#fde68a"];
    const pieces = Array.from({ length: 34 }, (_, idx) => ({
      x: ((idx * 73 + 19) % 100) * 0.01 * w,
      y: -20 - (idx % 6) * 28,
      vx: ((idx % 5) - 2) * 0.65,
      vy: 1.4 + (idx % 4) * 0.45,
      size: 6 + (idx % 4) * 2,
      rot: idx * 0.5,
      vrot: ((idx % 3) - 1) * 0.06,
      color: palette[idx % palette.length],
    }));

    let raf = 0;
    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      pieces.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        if (p.y > h + 20) {
          p.y = -15;
          p.x = (p.x + w * 0.37) % w;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, (p.size * 2) / 3);
        ctx.restore();
      });
      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
      }}
    />
  );
}
