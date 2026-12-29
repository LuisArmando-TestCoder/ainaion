/** @central A soft line over the ground through a list of stations. For any spot it tells how far aside of the line it lies, how far along, and the marks of the stations blended at the nearest place on it. Spots farther than `reach` from the line know nothing of it, and a grid keeps for each of its cells only the pieces that can be the nearest there, so asking is cheap. */
import { keptByPlace } from '../../math/kept-by-place.ts';
import { smoothstep } from '../../math/smoothstep.ts';

export const FAR_COURSE = { step: 5, cell: 12, reach: 60 } as const;

export interface CourseStation {
  readonly at: readonly [x: number, z: number];
  readonly marks: readonly number[];
}

export interface OnCourse {
  readonly aside: number;
  readonly along: number;
  readonly marks: readonly number[];
}

export interface CourseSpot {
  readonly at: readonly [x: number, z: number];
  readonly along: number;
  readonly marks: readonly number[];
}

export interface Course {
  readonly metres: number;
  readonly spots: readonly CourseSpot[];
  readonly nearest: (x: number, z: number) => OnCourse | undefined;
}

function bent(before: number, from: number, to: number, after: number, share: number): number {
  const [square, cube] = [share * share, share ** 3];
  return 0.5 * (2 * from + (to - before) * share + (2 * before - 5 * from + 4 * to - after) * square + (3 * from - before - 3 * to + after) * cube);
}

function spotsThrough(stations: readonly CourseStation[]): CourseSpot[] {
  const at = (index: number): CourseStation => stations[Math.max(0, Math.min(stations.length - 1, index))]!;
  const spots: CourseSpot[] = [];
  let along = 0;
  for (let index = 0; index < stations.length - 1; index++) {
    const [before, from, to, after] = [at(index - 1), at(index), at(index + 1), at(index + 2)];
    const pieces = Math.max(1, Math.ceil(Math.hypot(to.at[0] - from.at[0], to.at[1] - from.at[1]) / FAR_COURSE.step));
    for (let piece = index === 0 ? 0 : 1; piece <= pieces; piece++) {
      const share = piece / pieces;
      const x = bent(before.at[0], from.at[0], to.at[0], after.at[0], share);
      const z = bent(before.at[1], from.at[1], to.at[1], after.at[1], share);
      const last = spots.at(-1);
      along += last ? Math.hypot(x - last.at[0], z - last.at[1]) : 0;
      const soft = smoothstep(0, 1, share);
      spots.push({ at: [x, z], along, marks: from.marks.map((mark, which) => mark + (to.marks[which]! - mark) * soft) });
    }
  }
  return spots;
}

export function courseThrough(stations: readonly CourseStation[]): Course {
  const { cell, reach } = FAR_COURSE;
  const spots = spotsThrough(stations);
  const spreadOver = cell * Math.SQRT1_2;
  const onPiece = (piece: number, x: number, z: number): { readonly square: number; readonly share: number } => {
    const [from, to] = [spots[piece]!.at, spots[piece + 1]!.at];
    const dx = to[0] - from[0];
    const dz = to[1] - from[1];
    const share = Math.max(0, Math.min(1, ((x - from[0]) * dx + (z - from[1]) * dz) / Math.max(1e-9, dx * dx + dz * dz)));
    return { square: (x - from[0] - dx * share) ** 2 + (z - from[1] - dz * share) ** 2, share };
  };
  const pieces = Array.from({ length: spots.length - 1 }, (_, piece) => piece);
  const cells = new Map<number, readonly number[]>();
  const nearIn = (i: number, k: number): readonly number[] => {
    const key = (i + 512) * 1024 + k + 512;
    let known = cells.get(key);
    if (!known) {
      const metres = pieces.map((piece) => Math.sqrt(onPiece(piece, (i + 0.5) * cell, (k + 0.5) * cell).square));
      const most = Math.min(metres.reduce((least, one) => Math.min(least, one), Infinity) + 2 * spreadOver, reach + spreadOver);
      known = pieces.filter((piece) => metres[piece]! <= most);
      cells.set(key, known);
    }
    return known;
  };
  const nearestTo = keptByPlace((x: number, z: number): OnCourse | undefined => {
    let [square, piece, share] = [reach * reach, -1, 0];
    for (const near of nearIn(Math.floor(x / cell), Math.floor(z / cell))) {
      const on = onPiece(near, x, z);
      if (on.square < square) [square, piece, share] = [on.square, near, on.share];
    }
    if (piece < 0) return undefined;
    const [from, to] = [spots[piece]!, spots[piece + 1]!];
    return { aside: Math.sqrt(square), along: from.along + (to.along - from.along) * share, marks: from.marks.map((mark, which) => mark + (to.marks[which]! - mark) * share) };
  });
  let asked: { readonly x: number; readonly z: number; readonly found: OnCourse | undefined } | undefined;
  return {
    metres: spots.at(-1)!.along,
    spots,
    nearest: (x, z) => {
      if (asked?.x !== x || asked.z !== z) asked = { x, z, found: nearestTo(x, z) };
      return asked.found;
    },
  };
}
