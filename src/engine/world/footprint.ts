import { FOOTPRINT, TRAIL } from './terrain-params.ts';

export function footprintOffset(along: number, across: number, strength: number): number {
  const a = along / FOOTPRINT.length;
  const b = across / FOOTPRINT.width;
  const r2 = a * a + b * b;
  return -FOOTPRINT.depth * strength * (1 - r2) * Math.exp(-r2);
}

export interface Plough {
  readonly width: number;
  readonly depth: number;
}

export function ploughFor(slide: number, lift = 0): Plough {
  const dragging = Math.max(0, 1 - Math.max(lift, 0) / TRAIL.dragHeight);
  return { width: TRAIL.width + (TRAIL.slideWidth - TRAIL.width) * slide, depth: (TRAIL.depth + (TRAIL.slideDepth - TRAIL.depth) * slide) * dragging };
}

export function trailOffset(across: number, plough: Plough): number {
  const x = across / plough.width;
  return -plough.depth * (1 - 2 * x * x) * Math.exp(-x * x);
}
