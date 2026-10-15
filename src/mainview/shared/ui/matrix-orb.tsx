// Based on Matrix Orb from RareUI by Swami Malode (https://www.rareui.com/components/matrixorb).
// MIT + Commons Clause + Attribution license: keep this credit, don't sell it.

import { useEffect, useRef, useSyncExternalStore } from "react";
import { cn } from "@/shared/utils";

export type MatrixOrbState = "idle" | "listening" | "thinking";

type Props = {
  state?: MatrixOrbState;
  level?: number; // 0..1, how far the dots bloom while listening
  size?: number; // diameter in px
  dots?: number; // dots across the grid
  className?: string; // the dots take the CSS text color, so `text-primary` colors them
};

const TAU = Math.PI * 2;
const STATES: MatrixOrbState[] = ["idle", "listening", "thinking"];
const SCALE: Record<MatrixOrbState, number> = { idle: 0.88, listening: 1, thinking: 0.92 };
const STIFFNESS = 180;
const DAMPING = 26;
const ATTACK = 0.22;
const RELEASE = 0.08;
const BLEND = 0.16;

// Hot spots that circle the orb while thinking.
const ORBITERS = [
  { radius: 0.62, speed: 2.2, phase: 0, spread: 0.42 },
  { radius: 0.4, speed: -1.7, phase: 2.1, spread: 0.36 },
  { radius: 0.8, speed: 1.15, phase: 4, spread: 0.34 },
];

// How bright the dot at (nx, ny), distance d from the center, is at time t.
function intensityOf(state: MatrixOrbState, d: number, nx: number, ny: number, t: number, amplitude: number) {
  if (state === "listening") {
    const ripple = 0.5 + 0.5 * Math.sin(d * 4.2 - t * 3);
    return 0.32 + amplitude * (0.34 + 0.38 * ripple);
  }
  if (state === "thinking") {
    let heat = 0;
    for (const o of ORBITERS) {
      const a = t * o.speed + o.phase;
      const dx = nx - Math.cos(a) * o.radius;
      const dy = ny - Math.sin(a) * o.radius;
      heat += Math.exp(-(dx * dx + dy * dy) / (o.spread * o.spread));
    }
    return 0.26 + 0.8 * Math.min(1, heat);
  }
  return 0.62 + 0.12 * Math.sin(t * 1.05 - d * 2.4);
}

function subscribeToResize(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}

// Zoom changes devicePixelRatio, so the canvas buffer is rebuilt to stay sharp.
function useDevicePixelRatio() {
  return useSyncExternalStore(subscribeToResize, () => Math.min(window.devicePixelRatio || 1, 4));
}

// Hive's theme sets colors on <html>; this re-reads the text color when they change.
function useTextColor(ref: React.RefObject<HTMLElement | null>) {
  return useSyncExternalStore(
    (onChange) => {
      const observer = new MutationObserver(onChange);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
      return () => observer.disconnect();
    },
    () => (ref.current ? getComputedStyle(ref.current).color : ""),
  );
}

// A round grid of dots that breathes when idle, ripples with the voice level
// while listening, and has hot spots circling it while thinking. Changing
// state blends from what's on screen; the animation loop never restarts.
export function MatrixOrb({ state = "idle", level, size = 240, dots = 11, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  const levelRef = useRef(level);
  const redrawRef = useRef<(() => void) | null>(null);
  const dpr = useDevicePixelRatio();
  const color = useTextColor(canvasRef);
  stateRef.current = state;
  levelRef.current = level;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const buffer = Math.round(size * dpr);
    canvas.width = canvas.height = buffer;
    ctx.scale(buffer / size, buffer / size);
    ctx.fillStyle = color || getComputedStyle(canvas).color;

    const grid = Math.max(3, Math.round(dots));
    const half = (grid - 1) / 2;
    const spacing = (size * 0.74) / (grid - 1);
    const maxRadius = spacing * 0.6;
    const center = size / 2;
    const weights: Record<MatrixOrbState, number> = { idle: 0, listening: 0, thinking: 0 };
    weights[stateRef.current] = 1;
    const levelNow = () => Math.min(1, Math.max(0, Number.isFinite(levelRef.current) ? levelRef.current! : 0.5));

    const draw = (t: number, amplitude: number, scale: number) => {
      ctx.clearRect(0, 0, size, size);
      for (let iy = 0; iy < grid; iy++) {
        for (let ix = 0; ix < grid; ix++) {
          const nx = (ix - half) / half;
          const ny = (iy - half) / half;
          const d = Math.hypot(nx, ny);
          if (d > 1.12) continue; // cut the square's corners so the outline reads round
          let blended = 0;
          for (const s of STATES) if (weights[s] >= 0.001) blended += weights[s] * intensityOf(s, d, nx, ny, t, amplitude);
          const radius = maxRadius * Math.exp(-d * d * 1.7) * Math.min(1, Math.max(0, blended)) * scale;
          if (radius * dpr < 0.5) continue; // under half a device pixel is haze, not a dot
          ctx.beginPath();
          ctx.arc(center + (ix - half) * spacing * scale, center + (iy - half) * spacing * scale, radius, 0, TAU);
          ctx.fill();
        }
      }
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      redrawRef.current = () => {
        for (const s of STATES) weights[s] = s === stateRef.current ? 1 : 0;
        draw(0, levelNow(), SCALE[stateRef.current]);
      };
      redrawRef.current();
      return () => {
        redrawRef.current = null;
      };
    }

    let t = 0;
    let amplitude = 0;
    let scale = SCALE[stateRef.current];
    let velocity = 0;
    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      t += dt;
      const current = stateRef.current;
      const target = levelNow();
      const rate = target > amplitude ? ATTACK : RELEASE;
      amplitude += (target - amplitude) * (1 - Math.pow(1 - rate, dt * 60));
      const step = 1 - Math.pow(1 - BLEND, dt * 60);
      for (const s of STATES) weights[s] += ((s === current ? 1 : 0) - weights[s]) * step;
      velocity += (-STIFFNESS * (scale - SCALE[current]) - DAMPING * velocity) * dt;
      scale += velocity * dt;
      draw(t, amplitude, scale);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [size, dots, dpr, color]);

  // With reduced motion there's no loop, so draw one still frame per change.
  useEffect(() => redrawRef.current?.(), [state, level]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      data-state={state}
      className={cn("block", className)}
      style={{ width: size, height: size }}
    />
  );
}
