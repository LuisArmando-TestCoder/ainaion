/** @central Turns a soft shape, given as a function that says how far a point is from its skin, into smooth triangles: a grid of small cells, one corner in every cell the skin runs through, joined to its neighbours. Statues are made this way, because their limbs flow into each other. */
import { normalize, type Vec3 } from '../math/vec3.ts';

export type Skin = (x: number, y: number, z: number) => number;

export interface SoftSolid {
  readonly corners: readonly (readonly [at: Vec3, normal: Vec3])[];
}

export function blended(a: number, b: number, soft: number): number {
  const share = Math.max(0, soft - Math.abs(a - b)) / soft;
  return Math.min(a, b) - share * share * soft * 0.25;
}

export function ellipsoid(x: number, y: number, z: number, [a, b, c]: Vec3): number {
  const near = Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2);
  const slope = Math.sqrt((x / (a * a)) ** 2 + (y / (b * b)) ** 2 + (z / (c * c)) ** 2);
  return slope < 1e-9 ? -Math.min(a, b, c) : (near * (near - 1)) / slope;
}

export function limb(x: number, y: number, z: number, [ax, ay, az]: Vec3, [bx, by, bz]: Vec3, radius: number): number {
  const [wx, wy, wz] = [bx - ax, by - ay, bz - az];
  const share = Math.max(0, Math.min(1, ((x - ax) * wx + (y - ay) * wy + (z - az) * wz) / (wx * wx + wy * wy + wz * wz)));
  return Math.hypot(x - ax - wx * share, y - ay - wy * share, z - az - wz * share) - radius;
}

const NEXT = [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const;

export function softSolid(skin: Skin, low: Vec3, high: Vec3, cell: number): SoftSolid {
  const counts = [0, 1, 2].map((axis) => Math.ceil((high[axis]! - low[axis]!) / cell) + 1) as [number, number, number];
  const [nx, ny, nz] = counts;
  const at = (i: number, j: number, k: number): number => (k * ny + j) * nx + i;
  const values = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) values[at(i, j, k)] = skin(low[0] + i * cell, low[1] + j * cell, low[2] + k * cell);
  const places = new Map<number, readonly [Vec3, Vec3]>();
  const cornerOf = (i: number, j: number, k: number): readonly [Vec3, Vec3] => {
    const known = places.get(at(i, j, k));
    if (known) return known;
    let [x, y, z, met] = [0, 0, 0, 0];
    for (let edge = 0; edge < 12; edge++) {
      const axis = edge >> 2;
      const [u, v] = [edge & 1, (edge >> 1) & 1];
      const from = axis === 0 ? [0, u, v] : axis === 1 ? [u, 0, v] : [u, v, 0];
      const to = from.map((value, index) => value + NEXT[axis]![index]!);
      const [a, b] = [values[at(i + from[0]!, j + from[1]!, k + from[2]!)]!, values[at(i + to[0]!, j + to[1]!, k + to[2]!)]!];
      if (a < 0 === b < 0) continue;
      const share = a / (a - b);
      x += from[0]! + (to[0]! - from[0]!) * share;
      y += from[1]! + (to[1]! - from[1]!) * share;
      z += from[2]! + (to[2]! - from[2]!) * share;
      met++;
    }
    const place: Vec3 = [low[0] + (i + x / met) * cell, low[1] + (j + y / met) * cell, low[2] + (k + z / met) * cell];
    const e = cell * 0.4;
    const normal = normalize([skin(place[0] + e, place[1], place[2]) - skin(place[0] - e, place[1], place[2]), skin(place[0], place[1] + e, place[2]) - skin(place[0], place[1] - e, place[2]), skin(place[0], place[1], place[2] + e) - skin(place[0], place[1], place[2] - e)]);
    const corner = [place, normal] as const;
    places.set(at(i, j, k), corner);
    return corner;
  };
  const corners: (readonly [Vec3, Vec3])[] = [];
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const here = values[at(i, j, k)]!;
        NEXT.forEach(([di, dj, dk], axis) => {
          if (here < 0 === values[at(i + di, j + dj, k + dk)]! < 0) return;
          const [p, q] = [NEXT[(axis + 1) % 3]!, NEXT[(axis + 2) % 3]!];
          const [a, b, c, d] = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([m, n]) => cornerOf(i - p[0] * m! - q[0] * n!, j - p[1] * m! - q[1] * n!, k - p[2] * m! - q[2] * n!)) as [readonly [Vec3, Vec3], readonly [Vec3, Vec3], readonly [Vec3, Vec3], readonly [Vec3, Vec3]];
          corners.push(a, b, c, a, c, d);
        });
      }
    }
  }
  return { corners };
}
