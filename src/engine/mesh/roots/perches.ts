/** @central Where something can sit on the wood of a tree. A perch is a spot of the real skin, after it was moulded, with the way out of it, so nothing that lives on a tree floats over its bark or drowns in it, whatever the tree looks like. Spots inside another piece of wood are never given. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { Dice } from './plant-body.ts';
import { isBuried, type Wood } from './wood-grown.ts';
import type { WoodPart } from './wood-parts.ts';

export interface Perch {
  readonly at: Vec3;
  readonly out: Vec3;
}

export interface Seat {
  readonly high: readonly [least: number, most: number];
  readonly girth: readonly [least: number, most: number];
  readonly suits?: (out: Vec3, at: Vec3) => number;
}

export type Perches = (dice: Dice) => Perch | undefined;

const TRIES = 30;

export function perchesOn({ parts, triangles, rowAt }: Wood): (seat: Seat) => Perches {
  const owners = new Map<number, WoodPart>();
  for (const part of parts) for (let row = part.first; row < part.end; row++) owners.set(row, part);
  const faces = triangles.flatMap((corner, at) => {
    const part = at % 3 === 0 ? owners.get(corner) : undefined;
    if (!part) return [];
    const [a, b, c] = [0, 1, 2].map((next) => rowAt(triangles[at + next]!)) as [ReturnType<typeof rowAt>, ReturnType<typeof rowAt>, ReturnType<typeof rowAt>];
    const area = length(cross(sub(b.at, a.at), sub(c.at, a.at)));
    return area < 1e-7 ? [] : [{ part, a, b, c, area, y: (a.at[1] + b.at[1] + c.at[1]) / 3 }];
  });
  return ({ high, girth, suits = () => 1 }) => {
    const open = faces.filter(({ part, y }) => part.girth >= girth[0] && part.girth <= girth[1] && y >= high[0] && y <= high[1]);
    const sums = new Float64Array(open.length);
    open.forEach(({ area }, index) => { sums[index] = area + (sums[index - 1] ?? 0); });
    const faceAt = (area: number): number => {
      let [low, most] = [0, sums.length - 1];
      while (low < most) {
        const middle = (low + most) >> 1;
        if (sums[middle]! < area) low = middle + 1;
        else most = middle;
      }
      return low;
    };
    return (dice) => {
      for (let tries = 0; tries < TRIES && open.length > 0; tries++) {
        const { part, a, b, c } = open[faceAt(dice() * sums.at(-1)!)]!;
        const root = Math.sqrt(dice());
        const shares = [1 - root, root * dice()] as const;
        const last = 1 - shares[0] - shares[1];
        const mixed = (of: 'at' | 'normal'): Vec3 => add(add(scale(a[of], shares[0]), scale(b[of], shares[1])), scale(c[of], last));
        const flat = normalize(cross(sub(b.at, a.at), sub(c.at, a.at)));
        const [at, out] = [mixed('at'), normalize(add(mixed('normal'), scale(flat, dot(flat, a.normal) < 0 ? -0.1 : 0.1)))];
        if (dice() < suits(out, at) && !isBuried(at, part, parts)) return { at, out };
      }
      return undefined;
    };
  };
}
