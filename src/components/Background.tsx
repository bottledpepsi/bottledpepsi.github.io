import { useEffect, useRef } from 'react';
import type { Theme } from '../data/site';

interface BackgroundProps {
  theme: Theme;
}

// Smooth 2D scalar heightfield zoomed out to show more ridges and valleys.
function heightAt(nx: number, ny: number, t: number): number {
  const sx = nx * 1.9;
  const sy = ny * 1.9;
  return (
    Math.sin(sx * 3.1 + sy * 1.4 + t * 0.42) * 0.34 +
    Math.cos(sy * 2.8 - sx * 1.7 + t * 0.3) * 0.32 +
    Math.sin((sx + sy) * 2.1 - t * 0.25) * 0.2 +
    Math.cos(Math.hypot(sx - 1.0, sy - 0.65) * 3.6 - t * 0.2) * 0.14
  );
}

function lerp(a: number, b: number, level: number): number {
  const denom = b - a;
  return Math.abs(denom) < 1e-6 ? 0.5 : (level - a) / denom;
}

const LEVELS = [-0.72, -0.54, -0.36, -0.18, 0, 0.18, 0.36, 0.54, 0.72];
const THEME_BLEND_MS = 320;

/** Non-interactive animated topographic contour lines with zero per-frame heap churn. */
export function Background({ theme }: BackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const blendRef = useRef({
    value: theme === 'dark' ? 1 : 0,
    target: theme === 'dark' ? 1 : 0,
    startTime: 0,
    from: theme === 'dark' ? 1 : 0,
  });

  useEffect(() => {
    const next = theme === 'dark' ? 1 : 0;
    const b = blendRef.current;
    b.from = b.value;
    b.target = next;
    b.startTime = performance.now();
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduced = motionQuery.matches;
    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let stride = 0;
    let aspectScale = 1;
    let cellW = 0;
    let cellH = 0;

    // Pre-allocated typed buffers eliminate Map/Set/array allocations inside draw().
    let field = new Float32Array(0);
    let ptX = new Float32Array(0);
    let ptY = new Float32Array(0);
    let adjA = new Int32Array(0);
    let adjB = new Int32Array(0);
    let seen = new Uint8Array(0);
    let touched = new Int32Array(0);
    let chainX = new Float32Array(0);
    let chainY = new Float32Array(0);

    let rafId = 0;
    let lastDraw = 0;
    const start = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const step = Math.max(26, Math.min(36, Math.round(width / 46)));
      cols = Math.ceil(width / step) + 1;
      rows = Math.ceil(height / step) + 1;
      stride = cols + 2;
      cellW = width / cols;
      cellH = height / rows;
      aspectScale = Math.min(width / Math.max(1, height), 1.8);

      const maxEdges = (rows + 2) * stride * 2;
      field = new Float32Array((cols + 1) * (rows + 1));
      ptX = new Float32Array(maxEdges);
      ptY = new Float32Array(maxEdges);
      adjA = new Int32Array(maxEdges).fill(-1);
      adjB = new Int32Array(maxEdges).fill(-1);
      seen = new Uint8Array(maxEdges);
      touched = new Int32Array(maxEdges);
      chainX = new Float32Array(maxEdges);
      chainY = new Float32Array(maxEdges);

      if (reduced) draw(0, performance.now());
    };

    const draw = (t: number, now: number) => {
      const blend = blendRef.current;
      if (reduced) {
        blend.value = blend.target;
      } else if (blend.value !== blend.target) {
        const p = Math.min(1, (now - blend.startTime) / THEME_BLEND_MS);
        const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        blend.value = blend.from + (blend.target - blend.from) * eased;
        if (p >= 1) blend.value = blend.target;
      }

      const k = blend.value;
      const r = Math.round(34 + 96 * k);
      const g = Math.round(80 + 95 * k);
      const b = Math.round(134 + 92 * k);
      const lineColor = `rgba(${r},${g},${b},${(0.12 + 0.025 * k).toFixed(3)})`;
      const majorColor = `rgba(${r},${g},${b},${(0.18 + 0.04 * k).toFixed(3)})`;

      ctx.clearRect(0, 0, width, height);

      for (let y = 0; y <= rows; y += 1) {
        const ny = y / rows;
        const rowOffset = y * (cols + 1);
        for (let x = 0; x <= cols; x += 1) {
          field[rowOffset + x] = heightAt((x / cols) * aspectScale, ny, t);
        }
      }

      ctx.lineWidth = 1.05;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      let touchedCount = 0;
      const link = (a: number, ax: number, ay: number, bIdx: number, bx: number, by: number) => {
        if (adjA[a] === -1) {
          ptX[a] = ax;
          ptY[a] = ay;
          touched[touchedCount++] = a;
          adjA[a] = bIdx;
        } else if (adjB[a] === -1) {
          adjB[a] = bIdx;
        }
        if (adjA[bIdx] === -1) {
          ptX[bIdx] = bx;
          ptY[bIdx] = by;
          touched[touchedCount++] = bIdx;
          adjA[bIdx] = a;
        } else if (adjB[bIdx] === -1) {
          adjB[bIdx] = a;
        }
      };

      const traceAndDraw = (startKey: number) => {
        let len = 0;
        let curr = startKey;
        let prev = -1;
        let closed = false;

        while (true) {
          seen[curr] = 1;
          chainX[len] = ptX[curr];
          chainY[len] = ptY[curr];
          len += 1;

          const n0 = adjA[curr];
          const n1 = adjB[curr];
          const next =
            n0 !== -1 && n0 !== prev && !seen[n0]
              ? n0
              : n1 !== -1 && n1 !== prev && !seen[n1]
                ? n1
                : -1;

          if (next === -1) {
            if (len > 2 && (n0 === startKey || n1 === startKey)) closed = true;
            break;
          }
          prev = curr;
          curr = next;
        }

        if (len < 2) return;
        if (len === 2) {
          ctx.moveTo(chainX[0], chainY[0]);
          ctx.lineTo(chainX[1], chainY[1]);
          return;
        }
        if (closed) {
          ctx.moveTo((chainX[len - 1] + chainX[0]) * 0.5, (chainY[len - 1] + chainY[0]) * 0.5);
          for (let i = 0; i < len; i += 1) {
            const j = i + 1 === len ? 0 : i + 1;
            ctx.quadraticCurveTo(
              chainX[i],
              chainY[i],
              (chainX[i] + chainX[j]) * 0.5,
              (chainY[i] + chainY[j]) * 0.5,
            );
          }
        } else {
          ctx.moveTo(chainX[0], chainY[0]);
          for (let i = 1; i < len - 1; i += 1) {
            ctx.quadraticCurveTo(
              chainX[i],
              chainY[i],
              (chainX[i] + chainX[i + 1]) * 0.5,
              (chainY[i] + chainY[i + 1]) * 0.5,
            );
          }
          ctx.lineTo(chainX[len - 1], chainY[len - 1]);
        }
      };

      for (let li = 0; li < LEVELS.length; li += 1) {
        const level = LEVELS[li];
        touchedCount = 0;

        for (let y = 0; y < rows; y += 1) {
          const r0 = y * (cols + 1);
          const r1 = r0 + cols + 1;
          const py = y * cellH;
          const kRow = y * stride;
          const kNextRow = kRow + stride;

          for (let x = 0; x < cols; x += 1) {
            const tl = field[r0 + x];
            const tr = field[r0 + x + 1];
            const br = field[r1 + x + 1];
            const bl = field[r1 + x];
            const mask =
              (tl > level ? 8 : 0) |
              (tr > level ? 4 : 0) |
              (br > level ? 2 : 0) |
              (bl > level ? 1 : 0);
            if (mask === 0 || mask === 15) continue;

            const px = x * cellW;
            const kTop = (kRow + x) << 1;
            const kRight = ((kRow + x + 1) << 1) | 1;
            const kBottom = (kNextRow + x) << 1;
            const kLeft = ((kRow + x) << 1) | 1;

            const topX = px + lerp(tl, tr, level) * cellW;
            const rightY = py + lerp(tr, br, level) * cellH;
            const bottomX = px + lerp(bl, br, level) * cellW;
            const leftY = py + lerp(tl, bl, level) * cellH;

            switch (mask) {
              case 1:
              case 14:
                link(kLeft, px, leftY, kBottom, bottomX, py + cellH);
                break;
              case 2:
              case 13:
                link(kBottom, bottomX, py + cellH, kRight, px + cellW, rightY);
                break;
              case 3:
              case 12:
                link(kLeft, px, leftY, kRight, px + cellW, rightY);
                break;
              case 4:
              case 11:
                link(kTop, topX, py, kRight, px + cellW, rightY);
                break;
              case 5:
                link(kLeft, px, leftY, kTop, topX, py);
                link(kBottom, bottomX, py + cellH, kRight, px + cellW, rightY);
                break;
              case 6:
              case 9:
                link(kTop, topX, py, kBottom, bottomX, py + cellH);
                break;
              case 7:
              case 8:
                link(kLeft, px, leftY, kTop, topX, py);
                break;
              case 10:
                link(kLeft, px, leftY, kBottom, bottomX, py + cellH);
                link(kTop, topX, py, kRight, px + cellW, rightY);
                break;
            }
          }
        }

        ctx.strokeStyle = li % 3 === 1 ? majorColor : lineColor;
        ctx.beginPath();

        // Open ends first so lines never split mid-curve, then closed loops.
        for (let i = 0; i < touchedCount; i += 1) {
          const kIdx = touched[i];
          if (!seen[kIdx] && adjB[kIdx] === -1) traceAndDraw(kIdx);
        }
        for (let i = 0; i < touchedCount; i += 1) {
          const kIdx = touched[i];
          if (!seen[kIdx]) traceAndDraw(kIdx);
        }
        ctx.stroke();

        // Reset only touched indices (O(active) instead of clearing full buffers).
        for (let i = 0; i < touchedCount; i += 1) {
          const kIdx = touched[i];
          adjA[kIdx] = -1;
          adjB[kIdx] = -1;
          seen[kIdx] = 0;
        }
      }
    };

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      const blending = blendRef.current.value !== blendRef.current.target;
      if (blending || now - lastDraw >= 33) {
        lastDraw = now;
        draw(((now - start) / 1000) * 0.24, now);
      }
      if (!reduced) rafId = requestAnimationFrame(tick);
    };

    const resume = () => {
      if (!reduced && !document.hidden && !rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else {
        resume();
      }
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      cancelAnimationFrame(rafId);
      rafId = 0;
      if (reduced) draw(0, performance.now());
      else resume();
    };

    resize();
    resume();
    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    motionQuery.addEventListener('change', onMotionChange);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
      data-testid="topo-background"
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div
        className="theme-blend absolute inset-0"
        style={{
          background:
            'linear-gradient(to right, var(--bg) 0%, transparent 13%, transparent 87%, var(--bg) 100%)',
        }}
      />
      <div
        className="theme-blend absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 76% 72% at 50% 48%, transparent 30%, var(--vignette) 100%)',
        }}
      />
    </div>
  );
}
