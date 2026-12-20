import { FOOTPRINT } from './terrain-params.ts';

export interface Footprint {
  readonly x: number;
  readonly z: number;
  readonly angle: number;
  readonly strength: number;
}

export function footprintOffset(print: Footprint, x: number, z: number): number {
  const dx = x - print.x;
  const dz = z - print.z;
  const c = Math.cos(print.angle);
  const s = Math.sin(print.angle);
  const along = (dx * s + dz * c) / FOOTPRINT.length;
  const across = (dx * c - dz * s) / FOOTPRINT.width;
  const r2 = along * along + across * across;
  return -FOOTPRINT.depth * print.strength * (1 - r2) * Math.exp(-r2);
}
