import { FOOTPRINT } from './terrain-params.ts';

export function footprintOffset(along: number, across: number, strength: number): number {
  const a = along / FOOTPRINT.length;
  const b = across / FOOTPRINT.width;
  const r2 = a * a + b * b;
  return -FOOTPRINT.depth * strength * (1 - r2) * Math.exp(-r2);
}
