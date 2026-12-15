'use client';

import React, { useEffect, useRef } from 'react';

interface HeroAmbientCanvasProps {
  active?: boolean;
}

interface FlowNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  isAmber: boolean;
  phase: number;
}

/**
 * High-craft ambient Canvas2D videographic background for the hero section.
 * Draws slow orbital focus rings, drifting precision nodes, and faint hairline
 * wave arcs tuned to the active Console theme (graphite dark / paper light).
 * Renders a single composed still frame when prefers-reduced-motion is set.
 */
export const HeroAmbientCanvas: React.FC<HeroAmbientCanvasProps> = ({
  active = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeRef = useRef(active);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let time = 0;
    let nodes: FlowNode[] = [];

    const readPalette = () => {
      const isLight =
        document.documentElement.classList.contains('light') ||
        document.documentElement.getAttribute('data-theme') === 'light';
      return {
        isLight,
        cool: isLight ? '3, 105, 161' : '94, 194, 247',
        amber: isLight ? '154, 82, 0' : '245, 185, 66',
        rule: isLight ? '21, 20, 18' : '242, 244, 247',
      };
    };

    const seedNodes = () => {
      const count = Math.min(34, Math.max(16, Math.floor((width * height) / 38000)));
      nodes = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.28,
        vy: (Math.random() - 0.5) * 0.22,
        radius: 1.2 + Math.random() * 1.4,
        isAmber: i % 5 === 0,
        phase: Math.random() * Math.PI * 2,
      }));
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seedNodes();
    };

    const drawFrame = () => {
      const palette = readPalette();
      const speedMult = activeRef.current ? 1.75 : 1;

      ctx.clearRect(0, 0, width, height);

      // Subtle architectural dot grid
      const gridStep = 40;
      ctx.fillStyle = `rgba(${palette.rule}, ${palette.isLight ? 0.06 : 0.055})`;
      for (let gx = gridStep / 2; gx < width; gx += gridStep) {
        for (let gy = gridStep / 2; gy < height; gy += gridStep) {
          ctx.fillRect(gx, gy, 1, 1);
        }
      }

      // Synchronized orbital chronometer rings anchored right-of-center
      const cx = width * 0.72;
      const cy = height * 0.48;
      const maxR = Math.max(width, height) * 0.52;
      const ringCount = 4;

      for (let i = 1; i <= ringCount; i++) {
        const baseR = (maxR / ringCount) * i;
        const drift = Math.sin(time * 0.35 + i * 1.1) * 8;
        const r = baseR + drift;
        const arcStart = time * (0.08 + i * 0.025) * (i % 2 === 0 ? 1 : -1);
        const arcSpan = Math.PI * (0.42 + 0.12 * i);

        // Faint full hairline ring
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${palette.rule}, ${palette.isLight ? 0.065 : 0.05})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Sweeping luminous arc segment
        ctx.beginPath();
        ctx.arc(cx, cy, r, arcStart, arcStart + arcSpan);
        const arcColor = i % 2 === 0 ? palette.cool : palette.amber;
        const arcAlpha = palette.isLight
          ? activeRef.current ? 0.2 : 0.13
          : activeRef.current ? 0.24 : 0.14;
        ctx.strokeStyle = `rgba(${arcColor}, ${arcAlpha})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      // Flowing horizontal sine horizon ribbons (subtle videographic motion)
      const ribbonYs = [height * 0.28, height * 0.72];
      ribbonYs.forEach((baseY, idx) => {
        ctx.beginPath();
        const amp = 18 + idx * 8;
        const freq = 0.0022 + idx * 0.0007;
        for (let x = 0; x <= width; x += 24) {
          const y =
            baseY +
            Math.sin(x * freq + time * 0.45 + idx * 2.1) * amp +
            Math.cos(x * freq * 0.5 - time * 0.25) * (amp * 0.45);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        const rgb = idx === 0 ? palette.cool : palette.amber;
        ctx.strokeStyle = `rgba(${rgb}, ${palette.isLight ? 0.12 : 0.11})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      // Connected peer nodes
      const maxDist = 140;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        if (!prefersReduced) {
          a.x += a.vx * speedMult;
          a.y += a.vy * speedMult;
          if (a.x < -10) a.x = width + 10;
          if (a.x > width + 10) a.x = -10;
          if (a.y < -10) a.y = height + 10;
          if (a.y > height + 10) a.y = -10;
        }

        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist < maxDist) {
            const fade = (1 - dist / maxDist) * (palette.isLight ? 0.11 : 0.1);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = `rgba(${a.isAmber ? palette.amber : palette.cool}, ${fade})`;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        }

        const pulse = 0.55 + 0.45 * Math.sin(time * 1.4 + a.phase);
        const rgb = a.isAmber ? palette.amber : palette.cool;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${(palette.isLight ? 0.34 : 0.42) * pulse})`;
        ctx.fill();
      }
    };

    const tick = () => {
      time += activeRef.current ? 0.022 : 0.011;
      drawFrame();
      rafId = window.requestAnimationFrame(tick);
    };

    resize();
    drawFrame();

    if (!prefersReduced) {
      rafId = window.requestAnimationFrame(tick);
    }

    window.addEventListener('resize', resize);

    // Re-draw immediately when theme switches in reduced-motion mode
    const observer = new MutationObserver(() => {
      if (prefersReduced) drawFrame();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
    />
  );
};
