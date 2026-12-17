import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const FIREWORK_COLORS = [
  '#4F46E5',
  '#7C3AED',
  '#FF4D6D',
  '#0EA5E9',
  '#FBBF24',
  '#10B981',
];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  radius: number;
  color: string;
}

export function FireworksCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animFrame = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const particles: Particle[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const spawnBurst = (cx: number, cy: number) => {
      const color =
        FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
      const count = 46;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.18;
        const speed = 2 + Math.random() * 4.8;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.3,
          alpha: 1,
          decay: 0.011 + Math.random() * 0.012,
          radius: 2.4 + Math.random() * 2.6,
          color:
            i % 4 === 0
              ? FIREWORK_COLORS[
                  Math.floor(Math.random() * FIREWORK_COLORS.length)
                ]
              : color,
        });
      }
    };

    resize();
    window.addEventListener('resize', resize);

    spawnBurst(width * 0.22, height * 0.26);
    spawnBurst(width * 0.78, height * 0.24);
    spawnBurst(width * 0.5, height * 0.18);

    let lastBurst = performance.now();

    const tick = (now: number) => {
      ctx.clearRect(0, 0, width, height);

      if (now - lastBurst > 700) {
        lastBurst = now;
        spawnBurst(
          width * (0.14 + Math.random() * 0.72),
          height * (0.12 + Math.random() * 0.42),
        );
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.055;
        p.vx *= 0.985;
        p.alpha -= p.decay;

        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      animFrame = window.requestAnimationFrame(tick);
    };

    animFrame = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(animFrame);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const canvasNode = (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-50"
      aria-hidden="true"
    />
  );

  if (typeof document !== 'undefined') {
    return createPortal(canvasNode, document.body);
  }
  return canvasNode;
}
