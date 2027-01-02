/** @central The wood of one tree, remembered by how far each place of it gives. Every limb is laid here once, parents first, and begins with what the nearest wood already gives where it grows out, unless it lies on the ground. Whatever sits on the tree later, a leaf, a fern or a tuft of moss, asks `near` for its place: on the skin of a limb it goes exactly as that limb goes, and away from it as a thin twig of that length would let it, but never as one longer than `longestTwig`. So nobody who grows a tree has to say how any part of it moves. */
import type { Vec3 } from '../../math/vec3.ts';
import { type GivesAlong, givesAlong, type Stance, twigGives } from './limb-yields.ts';

export const GIVING_WOOD = { cell: 0.8, looks: 3, enough: 0.5, longestTwig: 1.5 } as const;

export interface LaidWood {
  readonly rings: readonly { readonly at: Vec3; readonly girth: number; readonly along: number }[];
  readonly metres: number;
  readonly stout: number;
}

export interface GivingWood {
  readonly limb: (wood: LaidWood, stance: Stance) => GivesAlong;
  readonly near: (at: Vec3) => number;
}

interface Stretch {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly girths: readonly [number, number];
  readonly gives: readonly [number, number];
}

interface Found {
  readonly away: number;
  readonly gives: number;
}

const NOWHERE: Found = { away: Infinity, gives: 0 };
const { cell: CELL, looks: LOOKS, enough: ENOUGH } = GIVING_WOOD;
const SPAN = 4096;
const cellOf = (metres: number): number => Math.floor(metres / CELL);
const nameOf = (x: number, y: number, z: number): number => ((x + SPAN / 2) * SPAN + y + SPAN / 2) * SPAN + z + SPAN / 2;

const sizeOf = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z);

function nearestOnStretch({ from, to, girths, gives }: Stretch, at: Vec3, best: Found): Found {
  const [x, y, z] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const [u, v, w] = [at[0] - from[0], at[1] - from[1], at[2] - from[2]];
  const share = Math.min(1, Math.max(0, (u * x + v * y + w * z) / Math.max(x * x + y * y + z * z, 1e-12)));
  const away = sizeOf(u - x * share, v - y * share, w - z * share) - (girths[0] + (girths[1] - girths[0]) * share);
  return away < best.away ? { away, gives: gives[0] + (gives[1] - gives[0]) * share } : best;
}

export function laidThrough(points: readonly Vec3[], girths: readonly number[]): LaidWood {
  let along = 0;
  const rings = points.map((at, index) => {
    const before = points[Math.max(0, index - 1)]!;
    along += sizeOf(at[0] - before[0], at[1] - before[1], at[2] - before[2]);
    return { at, girth: girths[index]!, along };
  });
  return { rings, metres: along, stout: Math.max(...girths) };
}

export function createGivingWood(): GivingWood {
  const cells = new Map<number, Stretch[]>();
  const laid: Stretch[] = [];
  const keep = (stretch: Stretch): void => {
    const { from, to } = stretch;
    const steps = Math.ceil(sizeOf(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / CELL);
    const names = Array.from({ length: steps + 1 }, (_, step) => {
      const share = steps === 0 ? 0 : step / steps;
      return nameOf(cellOf(from[0] + (to[0] - from[0]) * share), cellOf(from[1] + (to[1] - from[1]) * share), cellOf(from[2] + (to[2] - from[2]) * share));
    });
    new Set(names).forEach((name) => {
      const inCell = cells.get(name);
      if (inCell) inCell.push(stretch);
      else cells.set(name, [stretch]);
    });
    laid.push(stretch);
  };
  const nearer = (found: Found, stretches: readonly Stretch[], at: Vec3): Found => stretches.reduce((best, stretch) => nearestOnStretch(stretch, at, best), found);
  const nearest = (at: Vec3): Found => {
    const [x, y, z] = [cellOf(at[0]), cellOf(at[1]), cellOf(at[2])];
    let found = NOWHERE;
    for (let reach = 0; reach <= LOOKS && found.away > (reach - ENOUGH) * CELL; reach++) {
      for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) for (let k = -reach; k <= reach; k++) {
        if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) < reach) continue;
        const stretches = cells.get(nameOf(x + i, y + j, z + k));
        if (stretches) found = nearer(found, stretches, at);
      }
    }
    return found === NOWHERE ? nearer(NOWHERE, laid, at) : found;
  };
  return {
    limb: ({ rings, metres, stout }, stance) => {
      const gives = givesAlong({ metres, girth: stout, stance, from: stance === 'lies' ? 0 : nearest(rings[0]!.at).gives });
      rings.slice(1).forEach((ring, before) => {
        const last = rings[before]!;
        keep({ from: last.at, to: ring.at, girths: [last.girth, ring.girth], gives: [gives(last.along / metres), gives(ring.along / metres)] });
      });
      return gives;
    },
    near: (at) => {
      const { away, gives } = nearest(at);
      return Number.isFinite(away) ? gives + twigGives(Math.min(GIVING_WOOD.longestTwig, Math.max(0, away))) : 0;
    },
  };
}
