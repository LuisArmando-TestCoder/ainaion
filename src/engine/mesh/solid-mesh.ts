/** @central Solid things as triangles: each kind's lofts become one indexed mesh, and the paints of a whole set one table. A vertex holds its place, the paint it takes and, as the rest of that number, how far aside from the middle of its loft it lies, its normal and how far along its loft it sits, which flames and leaves are coloured by. */
import { BARK_HABIT_NAMES } from '../mappings/textures/index.ts';
import type { Vec3 } from '../math/vec3.ts';
import { MATTERS } from '../world/garden-part.ts';
import { ringPoint, type Loft } from '../world/loft.ts';
import { ROLE_NAMES } from '../world/palette-harmony.ts';
import type { SolidKind, SolidSet } from '../world/solid-set.ts';

export const SOLID_VERTEX_FLOATS = 8;
export const PAINT_FLOATS = 12;
export const ASIDE_SPAN = 0.25;

export interface SolidMesh {
  readonly vertices: Float32Array;
  readonly indices: Uint32Array;
}

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function loftSurface(loft: Loft): { readonly points: readonly Vec3[]; readonly normals: readonly Vec3[] } {
  const { rings, sides } = loft;
  const at = (ring: number, side: number): number => ring * sides + ((side + sides) % sides);
  const points = rings.flatMap((ring) => Array.from({ length: sides }, (_, side) => ringPoint(ring, side, sides)));
  const middle = scaledSum(rings.map((ring) => ring.at));
  const normals = points.map((point, index): Vec3 => {
    const ring = Math.floor(index / sides);
    const side = index % sides;
    let sum: Vec3 = [0, 0, 0];
    for (const [ahead, onward] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      if (ring + ahead < 0 || ring + ahead >= rings.length) continue;
      const inner = minus(points[at(ring + ahead, side)]!, point);
      const around = minus(points[at(ring, side + onward)]!, point);
      const opposite = minus(points[at(ring + ahead, side + onward)]!, point);
      const sign = ahead * onward;
      const face = plus(cross(inner, opposite), cross(opposite, around));
      sum = plus(sum, [face[0] * sign, face[1] * sign, face[2] * sign]);
    }
    const size = Math.sqrt(dot(sum, sum));
    const away = minus(point, rings[ring]!.at);
    const outward = dot(away, away) > 1e-10 ? away : minus(point, ring === 0 ? rings[rings.length - 1]!.at : ring === rings.length - 1 ? rings[0]!.at : middle);
    if (size < 1e-12) return unitOr(outward);
    const facing = dot(sum, outward) < 0 ? -1 / size : 1 / size;
    return [sum[0] * facing, sum[1] * facing, sum[2] * facing];
  });
  return { points, normals };
}

function scaledSum(points: readonly Vec3[]): Vec3 {
  const sum = points.reduce(plus, [0, 0, 0] as Vec3);
  return [sum[0] / points.length, sum[1] / points.length, sum[2] / points.length];
}

function unitOr(v: Vec3): Vec3 {
  const size = Math.sqrt(dot(v, v));
  return size < 1e-9 ? [0, 1, 0] : [v[0] / size, v[1] / size, v[2] / size];
}

export function stitchedRings({ rings, sides }: Loft, first: number): readonly number[] {
  return rings.slice(1).flatMap((_, ring) =>
    Array.from({ length: sides }, (_, side) => {
      const next = (side + 1) % sides;
      const [a, b, c, d] = [ring * sides + side, ring * sides + next, (ring + 1) * sides + side, (ring + 1) * sides + next].map((corner) => corner + first) as [number, number, number, number];
      return [a, b, d, a, d, c];
    }).flat(),
  );
}

export function solidMesh(kind: SolidKind, firstPaint: number): SolidMesh {
  const vertices: number[] = [];
  const indices: number[] = [];
  kind.parts.forEach((part, index) => {
    const { rings, sides } = part.shape;
    indices.push(...stitchedRings(part.shape, vertices.length / SOLID_VERTEX_FLOATS));
    const { points, normals } = loftSurface(part.shape);
    points.forEach((point, vertex) => vertices.push(...point, firstPaint + index + 0.5 + ASIDE_SPAN * Math.cos(((vertex % sides) / sides) * 2 * Math.PI), ...normals[vertex]!, Math.floor(vertex / sides) / (rings.length - 1)));
  });
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
}

export function meshRadius({ vertices }: SolidMesh): number {
  let furthest = 0;
  for (let at = 0; at < vertices.length; at += SOLID_VERTEX_FLOATS) furthest = Math.max(furthest, Math.hypot(vertices[at]!, vertices[at + 1]!, vertices[at + 2]!));
  return furthest;
}

export function solidMeshes(set: SolidSet): readonly SolidMesh[] {
  let firstPaint = 0;
  return Object.values(set).map((kind) => {
    const mesh = solidMesh(kind, firstPaint);
    firstPaint += kind.parts.length;
    return mesh;
  });
}

export function solidPaints(set: SolidSet): Float32Array {
  const parts = Object.values(set).flatMap((kind) => kind.parts);
  return new Float32Array(parts.flatMap(({ paint, faceted, matter, bark = 'ridged' }) => [...paint.own, paint.ownShare, ROLE_NAMES.indexOf(paint.role), paint.shade, faceted ? 1 : 0, MATTERS.indexOf(matter), ...(paint.dark ?? paint.own), BARK_HABIT_NAMES.indexOf(bark)]));
}
