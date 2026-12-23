/** @central Garden objects as triangles: each kind's lofts become one indexed mesh, and all their paints one table. A vertex holds its place, the paint it takes and its normal. */
import type { Vec3 } from '../math/vec3.ts';
import { GARDEN_FURNITURE, GARDEN_OBJECT_KINDS, type GardenObjectKind } from '../world/garden-objects.ts';
import { ringPoint, type Loft } from '../world/loft.ts';
import { ROLE_NAMES } from '../world/palette-harmony.ts';

export const GARDEN_VERTEX_FLOATS = 8;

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

const firstPartOf = (kind: GardenObjectKind): number => GARDEN_OBJECT_KINDS.slice(0, GARDEN_OBJECT_KINDS.indexOf(kind)).reduce((sum, name) => sum + GARDEN_FURNITURE[name].length, 0);

export function gardenMesh(kind: GardenObjectKind): SolidMesh {
  const vertices: number[] = [];
  const indices: number[] = [];
  GARDEN_FURNITURE[kind].forEach((part, index) => {
    const { rings, sides } = part.shape;
    const { points, normals } = loftSurface(part.shape);
    const first = vertices.length / GARDEN_VERTEX_FLOATS;
    points.forEach((point, vertex) => vertices.push(...point, firstPartOf(kind) + index, ...normals[vertex]!, 0));
    for (let ring = 0; ring + 1 < rings.length; ring++) {
      for (let side = 0; side < sides; side++) {
        const next = (side + 1) % sides;
        const [a, b, c, d] = [ring * sides + side, ring * sides + next, (ring + 1) * sides + side, (ring + 1) * sides + next].map((corner) => corner + first) as [number, number, number, number];
        indices.push(a, b, d, a, d, c);
      }
    }
  });
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
}

export function gardenPaints(): Float32Array {
  const parts = GARDEN_OBJECT_KINDS.flatMap((kind) => GARDEN_FURNITURE[kind]);
  return new Float32Array(parts.flatMap(({ paint, faceted, glows }) => [...paint.own, paint.ownShare, ROLE_NAMES.indexOf(paint.role), paint.shade, faceted ? 1 : 0, glows ? 1 : 0]));
}
