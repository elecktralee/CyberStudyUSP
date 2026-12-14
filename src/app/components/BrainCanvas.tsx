import React, { useEffect, useRef } from "react";
import { useStudyTheme } from "../utils/theme";

function drawBrainSilhouette(octx: CanvasRenderingContext2D, w: number, h: number, shiftRatio: number) {
  const cx = w * shiftRatio;
  const cy = h * 0.48;
  const scale = Math.min((w * 0.9) / 205, (h * 0.9) / 172);

  octx.save();
  octx.translate(cx, cy);
  octx.scale(scale, scale);

  // Massa cortical principal
  octx.fillStyle = "#e2e8f0";
  octx.beginPath();
  octx.moveTo(-88, 12);
  octx.bezierCurveTo(-96, -24, -74, -64, -32, -74);
  octx.bezierCurveTo(10, -84, 58, -74, 82, -46);
  octx.bezierCurveTo(104, -20, 102, 18, 82, 36);
  octx.bezierCurveTo(64, 48, 36, 42, 14, 40);
  octx.bezierCurveTo(-8, 38, -26, 48, -48, 46);
  octx.bezierCurveTo(-72, 44, -84, 30, -88, 12);
  octx.closePath();
  octx.fill();

  // Cerebelo e tronco
  octx.beginPath();
  octx.ellipse(50, 50, 30, 20, -0.25, 0, Math.PI * 2);
  octx.fill();

  octx.beginPath();
  octx.moveTo(8, 38);
  octx.quadraticCurveTo(14, 66, 22, 82);
  octx.lineTo(36, 80);
  octx.quadraticCurveTo(28, 58, 28, 38);
  octx.closePath();
  octx.fill();

  // Sulcos internos nítidos
  octx.globalCompositeOperation = "destination-out";
  octx.strokeStyle = "#000000";
  octx.lineCap = "round";
  octx.lineWidth = 4.4;

  octx.beginPath();
  octx.moveTo(-58, 18);
  octx.bezierCurveTo(-24, 10, 6, 4, 32, -10);
  octx.stroke();

  octx.lineWidth = 3.2;
  octx.beginPath();
  octx.moveTo(-8, -70);
  octx.bezierCurveTo(-14, -44, -6, -24, 4, -4);
  octx.stroke();

  octx.beginPath();
  octx.moveTo(-46, -54);
  octx.bezierCurveTo(-40, -34, -48, -18, -62, -6);
  octx.stroke();

  octx.beginPath();
  octx.moveTo(34, -62);
  octx.bezierCurveTo(32, -38, 46, -24, 62, -14);
  octx.stroke();

  octx.beginPath();
  octx.moveTo(26, 46);
  octx.bezierCurveTo(44, 48, 62, 52, 74, 44);
  octx.stroke();

  // Realce na região frontal
  octx.globalCompositeOperation = "source-atop";
  octx.fillStyle = "#4f46e5";
  octx.beginPath();
  octx.ellipse(-56, -14, 26, 32, 0.25, 0, Math.PI * 2);
  octx.fill();

  octx.restore();
}

export function BrainCanvas() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { theme } = useStudyTheme();

  useEffect(() => {
    const stageEl = stageRef.current;
    const canvas = canvasRef.current;
    if (!stageEl || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let isVisible = !document.hidden;
    let destroyed = false;
    let rafId = 0;
    let lastTime = 0;
    let slowFrames = 0;
    let width = 320;
    let height = 240;

    let pointerX = -9999;
    let pointerY = -9999;
    let pointerActive = false;
    let pointerSpeed = 0;
    let prevPx = 0;
    let prevPy = 0;

    let count = 0;
    let px = new Float32Array(0);
    let py = new Float32Array(0);
    let vx = new Float32Array(0);
    let vy = new Float32Array(0);
    let tx = new Float32Array(0);
    let ty = new Float32Array(0);
    let sizeArr = new Float32Array(0);
    let phaseArr = new Float32Array(0);
    let accentArr = new Uint8Array(0);
    let energyArr = new Float32Array(0);

    let baseRgb = "203, 218, 235";
    let accentRgb = "96, 165, 250";
    let glowRgb = "147, 197, 253";

    const readColors = () => {
      const cs = getComputedStyle(document.documentElement);
      const b = cs.getPropertyValue("--cs-brain-base").trim();
      const a = cs.getPropertyValue("--cs-brain-accent").trim();
      const g = cs.getPropertyValue("--cs-brain-glow").trim();
      if (b) baseRgb = b;
      if (a) accentRgb = a;
      if (g) glowRgb = g;
    };

    const sampleBrain = (targetCap: number, shiftRatio: number) => {
      const off = document.createElement("canvas");
      off.width = width;
      off.height = height;
      const octx = off.getContext("2d");
      if (!octx) return [];
      drawBrainSilhouette(octx, width, height, shiftRatio);

      const img = octx.getImageData(0, 0, width, height).data;
      const pts: { x: number; y: number; accent: boolean }[] = [];
      const step = width < 320 ? 4 : 3;
      for (let y = 6; y < height - 6; y += step) {
        for (let x = 6; x < width - 6; x += step) {
          const idx = (y * width + x) * 4;
          if (img[idx + 3] > 96) {
            const isAccent = img[idx + 2] > img[idx] + 22;
            pts.push({
              x: x + (Math.random() - 0.5) * 2.2,
              y: y + (Math.random() - 0.5) * 2.2,
              accent: isAccent,
            });
          }
        }
      }
      if (pts.length > targetCap) {
        const sampled: { x: number; y: number; accent: boolean }[] = [];
        const ratio = pts.length / targetCap;
        for (let i = 0; i < targetCap; i += 1) {
          sampled.push(pts[Math.floor(i * ratio)]);
        }
        return sampled;
      }
      return pts;
    };

    const initParticles = () => {
      const rect = stageEl.getBoundingClientRect();
      width = Math.max(240, Math.round(rect.width || 320));
      height = Math.max(200, Math.round(rect.height || 260));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      readColors();
      const isDesktop = window.innerWidth >= 768;
      const shiftRatio = 0.5;
      const cap = isDesktop ? 1300 : 720;
      const pts = sampleBrain(cap, shiftRatio);
      count = pts.length;

      px = new Float32Array(count);
      py = new Float32Array(count);
      vx = new Float32Array(count);
      vy = new Float32Array(count);
      tx = new Float32Array(count);
      ty = new Float32Array(count);
      sizeArr = new Float32Array(count);
      phaseArr = new Float32Array(count);
      accentArr = new Uint8Array(count);
      energyArr = new Float32Array(count);

      for (let i = 0; i < count; i += 1) {
        const pt = pts[i];
        px[i] = pt.x;
        py[i] = pt.y;
        tx[i] = pt.x;
        ty[i] = pt.y;
        sizeArr[i] = i % 5 === 0 ? 1.85 : 1.05 + (i % 3) * 0.25;
        phaseArr[i] = (i * 0.43) % (Math.PI * 2);
        accentArr[i] = pt.accent ? 1 : 0;
        energyArr[i] = 0;
      }
    };

    const renderFrame = (now: number) => {
      const t = now || 0;
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < count; i += 1) {
        const en = energyArr[i];
        const pulse = 0.72 + 0.28 * Math.sin(t * 0.0018 + phaseArr[i]);
        const radius = sizeArr[i] + en * 1.15;
        if (en > 0.14) {
          ctx.fillStyle = `rgba(${glowRgb}, ${Math.min(0.98, 0.55 + en * 0.43).toFixed(2)})`;
        } else if (accentArr[i]) {
          ctx.fillStyle = `rgba(${accentRgb}, ${(0.65 * pulse + 0.2).toFixed(2)})`;
        } else {
          ctx.fillStyle = `rgba(${baseRgb}, ${(0.38 + 0.24 * pulse).toFixed(2)})`;
        }
        ctx.beginPath();
        ctx.arc(px[i], py[i], radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tick = (now: number) => {
      if (destroyed || reducedMotion || !isVisible) {
        rafId = 0;
        return;
      }
      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
      lastTime = now;

      if (dt > 0.022 && count > 260) {
        slowFrames += 1;
        if (slowFrames > 15) {
          count = Math.floor(count * 0.82);
          slowFrames = 0;
        }
      } else {
        slowFrames = 0;
      }

      const spring = 0.032 * (dt * 60);
      const drag = Math.pow(0.88, dt * 60);
      const repulseRadius = 78;
      const repulseR2 = repulseRadius * repulseRadius;
      const energyDecay = Math.pow(0.92, dt * 60);

      for (let i = 0; i < count; i += 1) {
        const ph = phaseArr[i];
        const driftX = Math.sin(now * 0.0013 + ph) * 1.45 + Math.cos(now * 0.0007 + ph * 1.7) * 0.6;
        const driftY = Math.cos(now * 0.0015 + ph * 1.2) * 1.45;

        let ax = (tx[i] + driftX - px[i]) * spring;
        let ay = (ty[i] + driftY - py[i]) * spring;
        let eGain = 0;

        if (pointerActive) {
          const dx = px[i] - pointerX;
          const dy = py[i] - pointerY;
          const dist2 = dx * dx + dy * dy;
          if (dist2 < repulseR2 && dist2 > 0.5) {
            const dist = Math.sqrt(dist2);
            const ratio = 1 - dist / repulseRadius;
            const push = ratio * (1.55 + Math.min(pointerSpeed * 0.04, 1.2));
            const swirl = ratio * 0.95;
            ax += (dx / dist) * push - (dy / dist) * swirl;
            ay += (dy / dist) * push + (dx / dist) * swirl;
            eGain = ratio;
          }
        }

        energyArr[i] = Math.max(eGain, energyArr[i] * energyDecay);
        vx[i] = (vx[i] + ax) * drag;
        vy[i] = (vy[i] + ay) * drag;
        px[i] += vx[i];
        py[i] += vy[i];
      }

      pointerSpeed *= 0.85;
      renderFrame(now);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (destroyed || reducedMotion || !isVisible || rafId) return;
      lastTime = 0;
      rafId = window.requestAnimationFrame(tick);
    };

    const onPointerMove = (e: PointerEvent) => {
      const r = stageEl.getBoundingClientRect();
      const nx = e.clientX - r.left;
      const ny = e.clientY - r.top;
      if (pointerActive) {
        const mdx = nx - prevPx;
        const mdy = ny - prevPy;
        pointerSpeed = Math.min(30, Math.sqrt(mdx * mdx + mdy * mdy));
      }
      prevPx = nx;
      prevPy = ny;
      pointerX = nx;
      pointerY = ny;
      pointerActive = true;
    };

    const onPointerClear = () => {
      pointerActive = false;
      pointerSpeed = 0;
    };

    const onVisibilityChange = () => {
      isVisible = !document.hidden;
      if (isVisible) startLoop();
    };

    const onResize = () => {
      initParticles();
      renderFrame(performance.now());
    };

    stageEl.addEventListener("pointerdown", onPointerMove);
    stageEl.addEventListener("pointermove", onPointerMove);
    stageEl.addEventListener("pointerup", onPointerClear);
    stageEl.addEventListener("pointercancel", onPointerClear);
    stageEl.addEventListener("pointerleave", onPointerClear);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("resize", onResize);

    let obs: IntersectionObserver | null = null;
    if ("IntersectionObserver" in window) {
      obs = new IntersectionObserver(
        (entries) => {
          isVisible = entries[0] ? entries[0].isIntersecting : true;
          if (isVisible) startLoop();
        },
        { threshold: 0.05 }
      );
      obs.observe(stageEl);
    }

    initParticles();
    renderFrame(0);
    startLoop();

    return () => {
      destroyed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      stageEl.removeEventListener("pointerdown", onPointerMove);
      stageEl.removeEventListener("pointermove", onPointerMove);
      stageEl.removeEventListener("pointerup", onPointerClear);
      stageEl.removeEventListener("pointercancel", onPointerClear);
      stageEl.removeEventListener("pointerleave", onPointerClear);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("resize", onResize);
      if (obs) obs.disconnect();
    };
  }, [theme]);

  return (
    <div ref={stageRef} className="hero-stage brain-canvas-wrap" id="brain-wrap">
      <canvas ref={canvasRef} id="brain-canvas" className="brain-canvas" aria-hidden="true" width={220} height={160} />
      <p className="hero-hint">Passe o dedo ou mouse no cérebro</p>
    </div>
  );
}
