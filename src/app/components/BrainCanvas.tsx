import React, { useEffect, useRef } from "react";

interface NodePoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  pulse: number;
}

export function BrainCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let width = 360;
    let height = 360;
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(240, rect.width || 360);
      height = Math.max(240, rect.height || 360);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    // Pontos distribuídos dentro de silhueta orgânica de cérebro
    const count = 46;
    const nodes: NodePoint[] = [];
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const rad = 0.22 + ((i * 37) % 100) / 145;
      const rx = Math.cos(angle) * rad * width * 0.42;
      const ry = Math.sin(angle) * rad * height * 0.34;
      nodes.push({
        x: width * 0.5 + rx,
        y: height * 0.49 + ry,
        vx: (((i * 17) % 11) - 5) * 0.06,
        vy: (((i * 23) % 11) - 5) * 0.06,
        r: 2.2 + (i % 3) * 1.1,
        pulse: i * 0.4,
      });
    }

    const draw = (t: number) => {
      ctx.clearRect(0, 0, width, height);

      // Halo central suave
      const glow = ctx.createRadialGradient(
        width * 0.5,
        height * 0.49,
        12,
        width * 0.5,
        height * 0.49,
        width * 0.44
      );
      glow.addColorStop(0, "rgba(56, 189, 248, 0.26)");
      glow.addColorStop(0.6, "rgba(26, 151, 251, 0.08)");
      glow.addColorStop(1, "rgba(7, 15, 29, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.49;

      if (!reduceMotion) {
        nodes.forEach((n) => {
          n.x += n.vx;
          n.y += n.vy;
          const dx = (n.x - cx) / (width * 0.38);
          const dy = (n.y - cy) / (height * 0.31);
          if (dx * dx + dy * dy > 1) {
            n.vx *= -1;
            n.vy *= -1;
          }
        });
      }

      // Conexões sinápticas
      for (let i = 0; i < nodes.length; i += 1) {
        for (let j = i + 1; j < nodes.length; j += 1) {
          const dx = nodes[i].x - nodes[j].x;
          const dy = nodes[i].y - nodes[j].y;
          const dist = Math.hypot(dx, dy);
          if (dist < width * 0.24) {
            const alpha = (1 - dist / (width * 0.24)) * 0.42;
            ctx.strokeStyle = `rgba(125, 211, 252, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(nodes[i].x, nodes[i].y);
            ctx.lineTo(nodes[j].x, nodes[j].y);
            ctx.stroke();
          }
        }
      }

      // Nós pulsantes
      nodes.forEach((n, idx) => {
        const wave = reduceMotion ? 1 : 0.75 + 0.35 * Math.sin(t * 0.002 + n.pulse);
        ctx.fillStyle = idx % 5 === 0 ? "rgba(56, 189, 248, 0.95)" : "rgba(224, 242, 254, 0.9)";
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r * wave, 0, Math.PI * 2);
        ctx.fill();
      });

      if (!reduceMotion) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    rafId = window.requestAnimationFrame(draw);
    window.addEventListener("resize", resize);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div className="brain-canvas-wrap" aria-hidden="true">
      <canvas ref={canvasRef} className="brain-canvas" />
      <div
        style={{
          position: "absolute",
          bottom: "0.9rem",
          left: "1rem",
          right: "1rem",
          display: "flex",
          justifyContent: "space-between",
          fontSize: "0.72rem",
          color: "rgba(226, 232, 240, 0.75)",
          letterSpacing: "0.04em",
        }}
      >
        <span>CSS-33 · GAD-7 · GSE</span>
        <span>IGT · 100 escolhas</span>
      </div>
    </div>
  );
}
