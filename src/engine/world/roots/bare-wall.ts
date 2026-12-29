/** @central The bare walls of the rift, before any root lies on them: how rough their stone is, and how deep a spot lies in it. The whole land in root-shape.ts is shaped from it, and whatever is cut into the wall asks it for the face it will have. */
import { fbm3, gradientNoise3 } from '../noise.ts';
import { GORGE, gorgeStone } from './gorge.ts';

export const BARE_WALL = { slope: 0.85, rough: { metres: 11, by: 1.5, fineMetres: 3.6, fineBy: 0.45 }, noise: 511 } as const;

export function ruggedAt(x: number, y: number, z: number): number {
  const { rough: { metres, by, fineMetres, fineBy }, noise } = BARE_WALL;
  return by * fbm3(x / metres, y / (metres * 1.5), z / metres, noise, 2) + fineBy * gradientNoise3(x / fineMetres, y / (fineMetres * 0.6), z / fineMetres, noise + 7);
}

export const roughened = (stone: number, rugged: number): number => (stone > GORGE.solid ? stone : stone * BARE_WALL.slope - rugged);

export const bareWall = (x: number, y: number, z: number): number => roughened(gorgeStone(x, y, z), ruggedAt(x, y, z));
