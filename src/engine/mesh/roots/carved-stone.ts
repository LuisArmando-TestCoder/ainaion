/** @central The tools a mason has in the land of roots. `loft` joins outlines laid one over the other, `lathe` turns a profile round an upright axis, `hewn` cuts a block with bevelled edges, or sharp ones where nobody comes near and `swept` draws a rod along a way. `worn` lays a stone form (mappings/geometry) on any of them, always inward, as many of its layers as corners `apart` can carry, and `closer` lays the rows of a profile close enough for it. An outline runs from x towards z, a profile from below upwards on the outside, so every face looks out by itself. A profile point is [half, height, swell]: the swell pushes the outline out in lobes, or in when it is below zero, which makes petals and flutes. `softened` gives the finished faces smooth normals wherever they meet at less than the crease, and leaves the edges beyond it crisp. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { courseAt, keptByCourses, type Relief, type StoneForm, stoneRelief } from '../../mappings/geometry/index.ts';
import type { RootSolid } from './root-mesh.ts';

export const MASONRY_CARVING = { crease: 0.72, keyed: 4096, facing: 48 } as const;

export type Triangle = readonly [Vec3, Vec3, Vec3];
export type Carved = readonly Triangle[];
export type Outline = readonly Vec3[];
export type ProfilePoint = readonly [half: number, height: number, swell?: number];

const TURN = 2 * Math.PI;
const isFlat = ([a, b, c]: Triangle): boolean => length(cross(sub(b, a), sub(c, a))) < 1e-9;
const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3): Carved => [[a, b, c], [a, c, d]];

export function grid(rows: readonly Outline[], isClosed = false): Carved {
  return rows.slice(1).flatMap((over, row) => {
    const under = rows[row]!;
    const spans = isClosed ? under.length : under.length - 1;
    return Array.from({ length: spans }, (_, at) => at).flatMap((at) => {
      const next = (at + 1) % under.length;
      return quad(over[at]!, over[next]!, under[next]!, under[at]!);
    });
  }).filter((triangle) => !isFlat(triangle));
}

export const loft = (outlines: readonly Outline[]): Carved => grid(outlines, true);

export function lathe(profile: readonly ProfilePoint[], sides: number, lobes = 0): Carved {
  return loft(profile.map(([girth, height, swell = 0]) => Array.from({ length: sides }, (_, side): Vec3 => {
    const turn = (side / sides) * TURN;
    const out = girth * (1 + swell * Math.abs(Math.cos((lobes * turn) / 2)));
    return [Math.cos(turn) * out, height, Math.sin(turn) * out];
  })));
}

export interface Plan {
  readonly round: number;
  readonly arc: number;
  readonly along: number;
  readonly lobes?: number;
}

export function squared(half: number, height: number, { round, arc, along, lobes = 0 }: Plan, swell = 0): Outline {
  const radius = Math.min(round, half);
  const flat = half - radius;
  return [0, 1, 2, 3].flatMap((corner) => {
    const quarter = (corner * TURN) / 4;
    const [ahead, aside] = [Math.cos(quarter), Math.sin(quarter)];
    const turned = (x: number, z: number): Vec3 => [x * ahead - z * aside, height, x * aside + z * ahead];
    const side = Array.from({ length: along }, (_, at) => {
      const share = at / along;
      return turned(half + swell * Math.abs(Math.sin(share * lobes * Math.PI)), flat * (2 * share - 1));
    });
    const bend = Array.from({ length: arc }, (_, at) => {
      const turn = (at / arc) * (TURN / 4);
      return turned(flat + Math.cos(turn) * radius, flat + Math.sin(turn) * radius);
    });
    return [...side, ...bend];
  });
}

export const moulded = (profile: readonly ProfilePoint[], plan: Plan): Carved => loft(profile.map(([half, height, swell]) => squared(half, height, plan, swell)));

export function hewn([x, y, z]: Vec3, [wide, tall, deep]: Vec3, bevel: number): Carved {
  const outline = (inset: number, height: number): Outline => [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([toX, toZ]): Vec3 => [x + toX! * (wide - inset), y + height, z + toZ! * (deep - inset)]);
  const [foot, head] = [outline(bevel, -tall), outline(bevel, tall)];
  const sides = bevel > 0 ? [foot, outline(0, bevel - tall), outline(0, tall - bevel), head] : [foot, head];
  return [...quad(foot[0]!, foot[1]!, foot[2]!, foot[3]!), ...loft(sides), ...quad(head[3]!, head[2]!, head[1]!, head[0]!)];
}

export function swept(points: readonly Vec3[], girths: readonly number[], sides: number, starts: 'closed' | 'open' = 'closed'): Carved {
  let right: Vec3 = [1, 0, 0];
  const rows = points.map((point, at) => {
    const way = normalize(sub(points[Math.min(points.length - 1, at + 1)]!, points[Math.max(0, at - 1)]!));
    const off = sub(right, scale(way, dot(right, way)));
    right = normalize(length(off) > 0.05 ? off : cross(way, [0, 0, 1]));
    const over = cross(right, way);
    return Array.from({ length: sides }, (_, side): Vec3 => add(point, scale(add(scale(right, Math.cos((side / sides) * TURN)), scale(over, Math.sin((side / sides) * TURN))), girths[at]!)));
  });
  const closed = (point: Vec3): Outline => Array.from({ length: sides }, () => point);
  return loft([...(starts === 'closed' ? [closed(points[0]!)] : []), ...rows, closed(points.at(-1)!)]);
}

export const moved = (carved: Carved, place: (at: Vec3) => Vec3): Carved => carved.map(([a, b, c]): Triangle => [place(a), place(b), place(c)]);

export const quarterTurns = (carved: Carved): readonly Carved[] => [
  carved,
  moved(carved, ([x, y, z]) => [z, y, -x]),
  moved(carved, ([x, y, z]) => [-x, y, -z]),
  moved(carved, ([x, y, z]) => [-z, y, x]),
];

export const closer = (profile: readonly ProfilePoint[], apart: number): readonly ProfilePoint[] => profile.flatMap(([girth, height, swell = 0], row): ProfilePoint[] => {
  const next = profile[row + 1];
  if (!next) return [[girth, height, swell]];
  const rows = Math.max(1, Math.ceil(Math.hypot(next[0] - girth, next[1] - height) / apart));
  return Array.from({ length: rows }, (_, at) => at / rows).map((share) => [girth + (next[0] - girth) * share, height + (next[1] - height) * share, swell + ((next[2] ?? 0) - swell) * share]);
});

const ALWAYS = { first: 0, last: 0 } as const;
const keyOf = (at: Vec3, scaled: number): string => at.map((part) => Math.round(part * scaled)).join();

export interface Wear {
  readonly apart: number;
  readonly own: number;
}

export function sinksIn(form: StoneForm, { apart, own }: Wear): (at: Vec3) => number {
  const relief = stoneRelief(keptByCourses(form, apart), ALWAYS);
  const felt: Relief = { whole: 0, lasting: 0 };
  return (at) => Math.min(0, relief({ at, course: courseAt(form.courses, at, own), own }, felt).whole - form.sunk);
}

export function worn(carved: Carved, form: StoneForm, wear: Wear): Carved {
  const facing = new Map<string, Vec3>();
  for (const [a, b, c] of carved) {
    const face = cross(sub(b, a), sub(c, a));
    for (const at of [a, b, c]) {
      const key = keyOf(at, MASONRY_CARVING.keyed);
      facing.set(key, add(facing.get(key) ?? [0, 0, 0], face));
    }
  }
  const sinks = sinksIn(form, wear);
  const weathered = (at: Vec3): Vec3 => add(at, scale(normalize(facing.get(keyOf(at, MASONRY_CARVING.keyed))!), sinks(at)));
  return moved(carved, weathered);
}

export function softened(pieces: readonly Carved[]): RootSolid {
  const [corners, normals, triangles]: [number[], number[], number[]] = [[], [], []];
  for (const piece of pieces) {
    const faces = piece.map(([a, b, c]) => cross(sub(b, a), sub(c, a)));
    const meeting = new Map<string, number[]>();
    piece.forEach((triangle, face) => triangle.forEach((at) => {
      const key = keyOf(at, MASONRY_CARVING.keyed);
      const met = meeting.get(key);
      if (met) met.push(face);
      else meeting.set(key, [face]);
    }));
    const known = new Map<string, number>();
    piece.forEach((triangle, face) => triangle.forEach((at) => {
      const key = keyOf(at, MASONRY_CARVING.keyed);
      const own = normalize(faces[face]!);
      const smooth = normalize(meeting.get(key)!.map((other) => faces[other]!).filter((other) => dot(normalize(other), own) > MASONRY_CARVING.crease).reduce(add, [0, 0, 0]));
      const corner = `${key};${keyOf(smooth, MASONRY_CARVING.facing)}`;
      const met = known.get(corner) ?? corners.length / 3;
      if (!known.has(corner)) {
        known.set(corner, met);
        corners.push(...at);
        normals.push(...smooth);
      }
      triangles.push(met);
    }));
  }
  return { corners: Float32Array.from(corners), normals: Float32Array.from(normals), triangles: Uint32Array.from(triangles) };
}
