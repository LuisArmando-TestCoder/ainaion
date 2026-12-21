import { FOOTPRINT, TRAIL } from './terrain-params.ts';

export function footprintOffset(along: number, across: number, strength: number): number {
  const a = along / FOOTPRINT.length;
  const b = across / FOOTPRINT.width;
  const r2 = a * a + b * b;
  return -FOOTPRINT.depth * strength * (1 - r2) * Math.exp(-r2);
}

export function trailOffset(across: number, strength: number): number {
  const x = across / TRAIL.width;
  return -TRAIL.depth * strength * (1 - 2 * x * x) * Math.exp(-x * x);
}
