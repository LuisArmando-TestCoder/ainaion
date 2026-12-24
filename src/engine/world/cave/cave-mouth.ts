/** @central The mouth of the caves on the land: a dark cleft in the flank of a mountain, in the foot of a cliff, framed by a thin lip of the same stone. Its throat is cut by the very formula that shapes the caves, so the rock runs on unbroken where the land ends and the caves begin. */
import { fbm3, smoothstep } from '../noise.ts';
import type { CaveShape } from './cave-shape.ts';

export const CAVE_MOUTH = {
  centre: [0.2, -1, 2.4],
  reach: [4.9, 6.9, 4.3],
  roughMetres: 3.4,
  rough: 1,
  fineMetres: 1.6,
  fine: 0.45,
  noise: 311,
  buried: 2.4,
  closesFrom: 0.6,
  closesTo: 1.8,
  floorDropsFrom: -2.8,
  floorDropsTo: -5.4,
  floorDrops: 0.8,
  arch: { width: 4.3, height: 4.5 },
  clears: 15,
  bare: 5.5,
  approach: 7,
} as const;

export function moundRock(x: number, y: number, z: number): number {
  const { centre, reach, noise } = CAVE_MOUTH;
  const [u, v, w] = [(x - centre[0]) / reach[0], (y - centre[1]) / reach[1], (z - centre[2]) / reach[2]];
  const round = Math.hypot(u, v, w);
  const bumps = CAVE_MOUTH.rough * fbm3(x / CAVE_MOUTH.roughMetres, y / CAVE_MOUTH.roughMetres, z / CAVE_MOUTH.roughMetres, noise, 2) + CAVE_MOUTH.fine * fbm3(x / CAVE_MOUTH.fineMetres, y / CAVE_MOUTH.fineMetres, z / CAVE_MOUTH.fineMetres, noise + 9, 2);
  return (1 - round) * Math.min(...reach) + bumps;
}

export function mouthFloor(floor: number, z: number): number {
  return floor - CAVE_MOUTH.floorDrops * smoothstep(CAVE_MOUTH.floorDropsFrom, CAVE_MOUTH.floorDropsTo, z);
}

export function mouthRock(shape: CaveShape, x: number, z: number): (y: number) => number {
  const column = z < CAVE_MOUTH.closesTo ? shape.column(x, z) : undefined;
  if (!column) return (y) => moundRock(x, y, z);
  const drop = column.floor - mouthFloor(column.floor, z);
  const closes = 8 * smoothstep(CAVE_MOUTH.closesFrom, CAVE_MOUTH.closesTo, z);
  return (y) => {
    const throat = drop > 0 && y < column.floor + 0.6 ? Math.max(shape.wall(column, Math.max(y, column.floor + 0.6)), column.floor - drop - y) : shape.rock(column, y);
    return Math.min(moundRock(x, y, z), throat + closes);
  };
}
