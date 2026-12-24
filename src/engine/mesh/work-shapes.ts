/** @central The plain shapes everything built on the mountains is made of, as triangles: blocks that may lean inwards, turned shapes, sticks and hanging cloths. A vertex holds its place, its normal, its colour and its matter. `onPlaza` places a point of the temple, given as front, height above the hall's floor and side, on its rock. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { SHRINE, shrinePoint } from '../world/shrine.ts';
import { CARVED_STAIR } from '../world/stair-rock.ts';

export const WORK_VERTEX_FLOATS = 10;
export const WORK_MATTERS = ['stone', 'plaster', 'wood', 'gold', 'cloth', 'brick', 'lacquer', 'painted', 'coffer', 'silk', 'flame', 'glass', 'bronze', 'mural', 'lantern', 'tile'] as const;
export type WorkMatter = (typeof WORK_MATTERS)[number];

export const WORK_PAINT = {
  tread: [0.6, 0.5, 0.37],
  riser: [0.36, 0.29, 0.21],
  plaster: [0.86, 0.82, 0.74],
  maroon: [0.3, 0.045, 0.03],
  black: [0.035, 0.028, 0.026],
  beam: [0.36, 0.11, 0.05],
  roof: [0.78, 0.47, 0.1],
  gold: [0.95, 0.62, 0.16],
  timber: [0.33, 0.235, 0.155],
  oldTimber: [0.42, 0.35, 0.27],
  lacquer: [0.36, 0.028, 0.02],
  green: [0.03, 0.19, 0.13],
  blue: [0.03, 0.09, 0.3],
  brick: [0.2, 0.2, 0.21],
  bronze: [0.2, 0.13, 0.055],
  ochre: [0.72, 0.36, 0.05],
  mural: [0.72, 0.6, 0.42],
  marble: [0.62, 0.6, 0.55],
  flame: [1, 0.55, 0.18],
  lantern: [1, 0.16, 0.05],
  roofTile: [0.62, 0.36, 0.07],
  flags: [[0.03, 0.12, 0.5], [0.85, 0.84, 0.8], [0.62, 0.03, 0.025], [0.02, 0.32, 0.09], [0.85, 0.55, 0.03]],
} as const;

export type Paint = readonly [number, number, number];

export interface Works {
  readonly data: number[];
}

export function triangle({ data }: Works, corners: readonly [Vec3, Vec3, Vec3], paint: Paint, matter: WorkMatter, normal = normalize(cross(sub(corners[1], corners[0]), sub(corners[2], corners[0])))): void {
  for (const corner of corners) data.push(...corner, ...normal, ...paint, WORK_MATTERS.indexOf(matter));
}

export function quad(works: Works, [a, b, c, d]: readonly [Vec3, Vec3, Vec3, Vec3], paint: Paint, matter: WorkMatter, outward?: Vec3): void {
  const flat = cross(sub(c, a), sub(d, b));
  if (length(flat) < 1e-7) return;
  const normal = outward && dot(flat, outward) < 0 ? scale(normalize(flat), -1) : normalize(flat);
  triangle(works, [a, b, c], paint, matter, normal);
  triangle(works, [a, c, d], paint, matter, normal);
}

export type Place = (front: number, height: number, side: number) => Vec3;
export const onPlaza: Place = (front, height, side) => {
  const [ahead, aside] = shrinePoint(front, side);
  return [ahead, CARVED_STAIR.tall + SHRINE.floor + height, aside];
};

export interface Block {
  readonly at: readonly [front: number, low: number, side: number];
  readonly half: readonly [front: number, side: number];
  readonly tall: number;
  readonly leans?: number;
}

export function block(works: Works, place: Place, { at: [front, low, side], half: [deep, wide], tall, leans = 0 }: Block, paint: Paint, matter: WorkMatter): void {
  const corner = (f: number, s: number, isTop: boolean): Vec3 => place(front + f * (deep - (isTop ? leans : 0)), low + (isTop ? tall : 0), side + s * (wide - (isTop ? leans : 0)));
  const middle = place(front, low + tall / 2, side);
  const round = [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const;
  const face = (points: readonly [Vec3, Vec3, Vec3, Vec3]): void => quad(works, points, paint, matter, sub(scale(add(points[0], points[2]), 0.5), middle));
  round.forEach(([f, s], index) => {
    const [nextF, nextS] = round[(index + 1) % 4]!;
    face([corner(f, s, false), corner(nextF, nextS, false), corner(nextF, nextS, true), corner(f, s, true)]);
  });
  const top = round.map(([f, s]) => corner(f, s, true)) as [Vec3, Vec3, Vec3, Vec3];
  face(top);
}

export function turnedShape(works: Works, place: Place, [front, side]: readonly [number, number], profile: readonly (readonly [height: number, radius: number])[], sides: number, paint: Paint, matter: WorkMatter): void {
  const point = (level: number, turn: number): Vec3 => {
    const angle = (turn / sides) * 2 * Math.PI;
    return place(front + Math.cos(angle) * profile[level]![1], profile[level]![0], side + Math.sin(angle) * profile[level]![1]);
  };
  for (let level = 0; level + 1 < profile.length; level++) {
    const axis = place(front, (profile[level]![0] + profile[level + 1]![0]) / 2, side);
    for (let turn = 0; turn < sides; turn++) {
      const corners = [point(level, turn), point(level, turn + 1), point(level + 1, turn + 1), point(level + 1, turn)] as const;
      const up = profile[level + 1]![1] - profile[level]![1];
      quad(works, corners, paint, matter, add(sub(scale(add(corners[0], corners[2]), 0.5), axis), [0, up < 0 ? 0.01 : 0, 0]));
    }
  }
}

export function stick(works: Works, from: Vec3, to: Vec3, thick: number, paint: Paint, matter: WorkMatter, sides = 5): void {
  const along = normalize(sub(to, from));
  const across = normalize(cross(Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], along));
  const over = cross(along, across);
  const rim = (turn: number): Vec3 => {
    const angle = ((turn + 0.5) / sides) * 2 * Math.PI;
    return add(scale(across, Math.cos(angle) * thick), scale(over, Math.sin(angle) * thick));
  };
  for (let turn = 0; turn < sides; turn++) {
    const [a, b] = [rim(turn), rim(turn + 1)];
    quad(works, [add(from, a), add(from, b), add(to, b), add(to, a)], paint, matter, add(a, b));
    triangle(works, [add(to, a), add(to, b), to], paint, matter, along);
    triangle(works, [add(from, a), add(from, b), from], paint, matter, scale(along, -1));
  }
}


export function smoothTurned(works: Works, place: Place, [front, side]: readonly [number, number], profile: readonly (readonly [height: number, radius: number])[], sides: number, paint: Paint | readonly Paint[], matter: WorkMatter): void {
  const origin = place(0, 0, 0);
  const slopeAt = (level: number): readonly [number, number] => {
    const [before, after] = [profile[Math.max(0, level - 1)]!, profile[Math.min(profile.length - 1, level + 1)]!];
    const [rise, out] = [after[0] - before[0], after[1] - before[1]];
    const size = Math.hypot(rise, out) || 1;
    return [rise / size, -out / size];
  };
  const corner = (level: number, turn: number): readonly [Vec3, Vec3] => {
    const angle = (turn / sides) * 2 * Math.PI;
    const [height, radius] = profile[level]!;
    const [outward, upward] = slopeAt(level);
    const at = place(front + Math.cos(angle) * radius, height, side + Math.sin(angle) * radius);
    return [at, normalize(sub(place(Math.cos(angle) * outward, upward, Math.sin(angle) * outward), origin))];
  };
  for (let level = 0; level + 1 < profile.length; level++) {
    const shade = typeof paint[0] === 'number' ? (paint as Paint) : (paint as readonly Paint[])[level % paint.length]!;
    for (let turn = 0; turn < sides; turn++) {
      const [a, b, c, d] = [corner(level, turn), corner(level, turn + 1), corner(level + 1, turn + 1), corner(level + 1, turn)];
      for (const [at, normal] of [a, b, c, a, c, d]) works.data.push(...at, ...normal, ...shade, WORK_MATTERS.indexOf(matter));
    }
  }
}

export const finished = ({ data }: Works): Float32Array<ArrayBuffer> => new Float32Array(data);
