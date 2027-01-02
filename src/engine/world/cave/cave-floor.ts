/** @central The caves as something to walk in and look through: for every square of the plan the height of its floor and of its roof, read once from the rock's formula. The being's feet, the camera's view, the baked light and the planting all ask this one table, so none of them asks the rock again. */
import type { Patient } from '../../math/patience.ts';
import type { CaveShape } from './cave-shape.ts';
import type { Spot } from './cave-plan.ts';

export const CAVE_FLOOR = {
  cell: 0.5,
  headroom: 1.8,
  startsAt: 1.1,
  step: 0.6,
  halvings: 5,
  wallRises: 9,
  lineStep: 0.35,
} as const;

export interface CaveFloor {
  readonly left: number;
  readonly near: number;
  readonly across: number;
  readonly away: number;
  readonly floors: Float32Array;
  readonly roofs: Float32Array;
}

const SHUT = -1000;

function crossing(isRock: (y: number) => boolean, open: number, shut: number): number {
  let [inAir, inRock] = [open, shut];
  for (let halving = 0; halving < CAVE_FLOOR.halvings; halving++) {
    const middle = (inAir + inRock) / 2;
    if (isRock(middle)) inRock = middle;
    else inAir = middle;
  }
  return inAir;
}

export function* layCaveFloorPatiently(shape: CaveShape): Patient<CaveFloor> {
  const { cell, headroom, startsAt, step } = CAVE_FLOOR;
  const { min, max } = shape.bounds;
  const [left, near] = [min[0] - cell, min[2] - cell];
  const [across, away] = [Math.ceil((max[0] - left) / cell) + 2, Math.ceil((max[2] - near) / cell) + 2];
  const floors = new Float32Array(across * away).fill(SHUT);
  const roofs = new Float32Array(across * away).fill(SHUT);
  for (let row = 0; row < away; row++) {
    for (let column = 0; column < across; column++) {
      const here = shape.column(left + column * cell, near + row * cell);
      if (!here || here.inside < -0.4) continue;
      const slot = row * across + column;
      const isRock = (y: number): boolean => shape.rock(here, y) > 0;
      floors[slot] = here.floor + CAVE_FLOOR.wallRises;
      roofs[slot] = here.floor;
      const middle = here.floor + startsAt;
      if (isRock(middle)) continue;
      let [low, high] = [middle, middle];
      while (!isRock(low)) low -= step;
      while (!isRock(high)) high += step;
      const floor = crossing(isRock, low + step, low);
      const roof = crossing(isRock, high - step, high);
      if (roof - floor < headroom) continue;
      floors[slot] = Math.max(floor, here.floor);
      roofs[slot] = roof;
    }
    if (row % 8 === 0) yield;
  }
  return { left, near, across, away, floors, roofs };
}

function read(table: Float32Array, floor: CaveFloor, x: number, z: number, parts = Infinity): number {
  const u = (x - floor.left) / CAVE_FLOOR.cell;
  const v = (z - floor.near) / CAVE_FLOOR.cell;
  const column = Math.floor(u);
  const row = Math.floor(v);
  if (column < 0 || row < 0 || column >= floor.across - 1 || row >= floor.away - 1) return SHUT;
  const slot = row * floor.across + column;
  const a = table[slot]!;
  const b = table[slot + 1]!;
  const c = table[slot + floor.across]!;
  const d = table[slot + floor.across + 1]!;
  if (a === SHUT || b === SHUT || c === SHUT || d === SHUT) return SHUT;
  const s = u - column;
  const t = v - row;
  const low = Math.min(a, b, c, d) + parts;
  if (Math.max(a, b, c, d) < low) return (a + (b - a) * s) * (1 - t) + (c + (d - c) * s) * t;
  const nearest = t < 0.5 ? (s < 0.5 ? a : b) : s < 0.5 ? c : d;
  if (nearest >= low) return nearest;
  let metres = 0;
  let shares = 0;
  if (a < low) {
    metres += a * ((1 - s) * (1 - t));
    shares += (1 - s) * (1 - t);
  }
  if (b < low) {
    metres += b * (s * (1 - t));
    shares += s * (1 - t);
  }
  if (c < low) {
    metres += c * ((1 - s) * t);
    shares += (1 - s) * t;
  }
  if (d < low) {
    metres += d * (s * t);
    shares += s * t;
  }
  return metres / shares;
}

export function caveFloorAt(floor: CaveFloor, x: number, z: number): number | undefined {
  const height = read(floor.floors, floor, x, z, CAVE_FLOOR.wallRises / 2);
  return height === SHUT ? undefined : height;
}

export function caveRoofAt(floor: CaveFloor, x: number, z: number): number | undefined {
  const height = read(floor.roofs, floor, x, z);
  return height === SHUT ? undefined : height;
}

export function isCaveAir(floor: CaveFloor, x: number, y: number, z: number): boolean {
  const low = read(floor.floors, floor, x, z, CAVE_FLOOR.wallRises / 2);
  return low !== SHUT && y >= low && y <= read(floor.roofs, floor, x, z);
}

export function shareInAir(isAir: (x: number, y: number, z: number) => boolean, from: Spot, to: Spot, step: number = CAVE_FLOOR.lineStep): number {
  const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const metres = Math.hypot(dx, dy, dz);
  const steps = Math.max(1, Math.ceil(metres / step));
  const isAirAt = (share: number): boolean => isAir(from[0] + dx * share, from[1] + dy * share, from[2] + dz * share);
  for (let index = 1; index <= steps; index++) {
    const share = index / steps;
    if (isAirAt(share)) continue;
    let [clear, shut] = [(index - 1) / steps, share];
    for (let halving = 0; halving < CAVE_FLOOR.halvings; halving++) {
      const middle = (clear + shut) / 2;
      if (isAirAt(middle)) clear = middle;
      else shut = middle;
    }
    return clear;
  }
  return 1;
}

export function raiseFloor({ floors }: CaveFloor, tops: ReadonlyMap<number, number>): void {
  for (const [slot, to] of tops) floors[slot] = to;
}

export const slotUnder = ({ left, near, across }: CaveFloor, x: number, z: number): number => Math.round((z - near) / CAVE_FLOOR.cell) * across + Math.round((x - left) / CAVE_FLOOR.cell);
