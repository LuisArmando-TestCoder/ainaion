/** @central The shapes an airship is drawn with, as triangles: flat faces, turned bodies, sheets over a grid and rods. A corner holds its place, its normal, the number of its finish, its spot on the piece in metres and a number that tells one piece from the next. A flat face takes its spot from where it stands, so a picture runs on from one face to the next, and a round one closes its picture on itself. Long faces are cut along the ship, because its floors bend with the planet. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { AIRSHIP_FINISHES, type AirshipFinish } from '../../world/airship/index.ts';
import { isSharp, type Ring } from '../../world/parts/index.ts';

export const SHAPE = { bendsEvery: 24, wraps: 0.6, cornerFloats: 10 } as const;

export interface Brush {
  readonly data: number[];
  readonly finish: AirshipFinish;
  readonly dice: number;
}

export interface Corner {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly on: readonly [number, number];
}

export function corner({ data, finish, dice }: Brush, { at, normal, on }: Corner): void {
  data.push(...at, ...normal, AIRSHIP_FINISHES.indexOf(finish), ...on, dice);
}

export function facesIn(mesh: Float32Array, take: (corners: readonly Vec3[], normals: readonly Vec3[]) => void, only?: AirshipFinish): void {
  const threeAt = (from: number): Vec3 => [mesh[from]!, mesh[from + 1]!, mesh[from + 2]!];
  for (let at = 0; at < mesh.length; at += 3 * SHAPE.cornerFloats) {
    if (only !== undefined && mesh[at + 6] !== AIRSHIP_FINISHES.indexOf(only)) continue;
    const corners = [at, at + SHAPE.cornerFloats, at + 2 * SHAPE.cornerFloats];
    take(corners.map(threeAt), corners.map((from) => threeAt(from + 3)));
  }
}

export function face(brush: Brush, [a, b, c, d]: readonly [Corner, Corner, Corner, Corner]): void {
  for (const each of [a, b, c, a, c, d]) corner(brush, each);
}

export function flat(brush: Brush, points: readonly [Vec3, Vec3, Vec3, Vec3], outward: Vec3): void {
  const across = cross(sub(points[2], points[0]), sub(points[3], points[1]));
  if (length(across) < 1e-7) return;
  const facing = normalize(across);
  const normal = dot(facing, outward) < 0 ? scale(facing, -1) : facing;
  const [ahead, up, aside] = normal.map(Math.abs) as [number, number, number];
  const spotOf = ([x, y, z]: Vec3): readonly [number, number] => {
    if (up >= Math.max(ahead, aside)) return [x, z];
    return ahead > aside ? [z, y] : [x, y];
  };
  face(brush, points.map((at): Corner => ({ at, normal, on: spotOf(at) })) as unknown as [Corner, Corner, Corner, Corner]);
}

export function grid(brush: Brush, [across, down]: readonly [number, number], at: (u: number, v: number) => Corner): void {
  const rows = Array.from({ length: down + 1 }, (_, row) => Array.from({ length: across + 1 }, (_each, column) => at(column / across, row / down)));
  for (let row = 0; row < down; row++) for (let column = 0; column < across; column++) face(brush, [rows[row]![column]!, rows[row]![column + 1]!, rows[row + 1]![column + 1]!, rows[row + 1]![column]!]);
}

export function smoothGrid(brush: Brush, cells: readonly [number, number], place: (u: number, v: number) => Vec3, on: (u: number, v: number) => readonly [number, number], outward: (at: Vec3, u: number, v: number) => Vec3): void {
  const step = 1e-3;
  grid(brush, cells, (u, v) => {
    const at = place(u, v);
    const across = sub(place(Math.min(1, u + step), v), place(Math.max(0, u - step), v));
    const down = sub(place(u, Math.min(1, v + step)), place(u, Math.max(0, v - step)));
    const facing = cross(across, down);
    const out = outward(at, u, v);
    const normal = length(facing) < 1e-12 ? normalize(out) : normalize(facing);
    return { at, normal: dot(normal, out) < 0 ? scale(normal, -1) : normal, on: on(u, v) };
  });
}

export function block(brush: Brush, [x, low, z]: Vec3, [ahead, aside]: readonly [number, number], tall: number): void {
  const pieces = Math.max(1, Math.ceil((2 * ahead) / SHAPE.bendsEvery));
  const top = low + tall;
  for (let index = 0; index < pieces; index++) {
    const [a, b] = [x - ahead + (2 * ahead * index) / pieces, x - ahead + (2 * ahead * (index + 1)) / pieces];
    flat(brush, [[a, top, z - aside], [b, top, z - aside], [b, top, z + aside], [a, top, z + aside]], [0, 1, 0]);
    if (tall === 0) continue;
    flat(brush, [[a, low, z - aside], [b, low, z - aside], [b, low, z + aside], [a, low, z + aside]], [0, -1, 0]);
    for (const side of [-1, 1]) flat(brush, [[a, low, z + side * aside], [b, low, z + side * aside], [b, top, z + side * aside], [a, top, z + side * aside]], [0, 0, side]);
  }
  if (tall === 0) return;
  for (const end of [-1, 1]) flat(brush, [[x + end * ahead, low, z - aside], [x + end * ahead, low, z + aside], [x + end * ahead, top, z + aside], [x + end * ahead, top, z - aside]], [end, 0, 0]);
}

interface Edge {
  readonly at: Ring;
  readonly lean: Ring;
  readonly along: number;
}

function edgesOf(profile: readonly Ring[]): readonly Edge[] {
  let along = 0;
  return profile.map((at, level) => {
    const [before, after] = [profile[Math.max(0, level - 1)]!, profile[Math.min(profile.length - 1, level + 1)]!];
    const [out, rise] = [after[0] - before[0], after[1] - before[1]];
    const size = Math.hypot(out, rise) || 1;
    if (level > 0) along += Math.hypot(at[0] - before[0], at[1] - before[1]);
    return { at, lean: [rise / size, -out / size], along };
  });
}

const stretches = (profile: readonly Ring[]): readonly (readonly [Edge, Edge])[] => {
  const edges = edgesOf(profile);
  return edges.slice(1).flatMap((edge, level) => (isSharp(edges[level]!.at, edge.at) ? [] : [[edges[level]!, edge] as const]));
};

const wrapped = (round: number): number => Math.max(1, Math.round(round / SHAPE.wraps)) * SHAPE.wraps;

export function turnedBody(brush: Brush, [x, y, z]: Vec3, profile: readonly Ring[], sides: number): void {
  const girth = wrapped(2 * Math.PI * Math.max(...profile.map(([radius]) => radius)));
  for (const ends of stretches(profile)) grid(brush, [sides, 1], (u, v) => {
    const { at: [radius, height], lean: [outward, upward], along } = ends[v]!;
    const [cos, sin] = [Math.cos(u * 2 * Math.PI), Math.sin(u * 2 * Math.PI)];
    return { at: [x + cos * radius, y + height, z + sin * radius], normal: normalize([cos * outward, upward || 1e-6, sin * outward]), on: [u * girth, along] };
  });
}

export function runBody(brush: Brush, [x, y, z]: Vec3, { runs, half, outline }: { readonly runs: 'ahead' | 'aside'; readonly half: number; readonly outline: readonly Ring[] }): void {
  const isAhead = runs === 'ahead';
  const laid = (along: number, height: number, across: number): Vec3 => (isAhead ? [along, height, across] : [across, height, along]);
  const pieces = Math.max(1, Math.ceil((2 * half) / SHAPE.bendsEvery));
  const [foot, top] = [outline[0]!, outline.at(-1)!];
  for (const side of [-1, 1]) for (const ends of stretches(outline)) grid(brush, [pieces, 1], (u, v) => {
    const { at: [across, height], lean: [outward, upward], along } = ends[v]!;
    const run = (2 * u - 1) * half;
    return { at: add([x, y, z], laid(run, height, side * across)), normal: normalize(laid(0, upward || 1e-6, side * outward)), on: [run, along] };
  });
  for (const [[across, height], up] of [[foot, -1], [top, 1]] as const) grid(brush, [pieces, 1], (u, v) => {
    const [run, over] = [(2 * u - 1) * half, (2 * v - 1) * across];
    return { at: add([x, y, z], laid(run, height, over)), normal: [0, up, 0], on: [run, over] };
  });
}

export const acrossRod = (along: Vec3): Vec3 => normalize(cross(Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], along));

export function rod(brush: Brush, from: Vec3, to: Vec3, thick: number, sides = 5): void {
  const along = normalize(sub(to, from));
  const across = acrossRod(along);
  const over = cross(along, across);
  const long = length(sub(to, from));
  const girth = wrapped(2 * Math.PI * thick);
  grid(brush, [sides, 1], (u, v) => {
    const angle = u * 2 * Math.PI;
    const normal = add(scale(across, Math.cos(angle)), scale(over, Math.sin(angle)));
    return { at: add(add(from, scale(sub(to, from), v)), scale(normal, thick)), normal, on: [u * girth, v * long] };
  });
}
