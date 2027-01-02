/** @central How high a mesh stands over a spot, for feet: the highest of its triangles there. The triangles are sorted once into squares of the floor, so a question looks at the few that lie over its own square. */
import type { Vec3 } from '../../math/vec3.ts';

export const MESH_TOPS = { square: 0.25, span: 2 ** 20 } as const;

type Triangle = readonly [Vec3, Vec3, Vec3];

function heightOver([a, b, c]: Triangle, x: number, z: number): number {
  const turns = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);
  const s = ((x - a[0]) * (c[2] - a[2]) - (z - a[2]) * (c[0] - a[0])) / turns;
  const t = ((b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0])) / turns;
  return s >= 0 && t >= 0 && s + t <= 1 ? a[1] + (b[1] - a[1]) * s + (c[1] - a[1]) * t : -Infinity;
}

export function meshTops(corners: readonly Vec3[]): (x: number, z: number) => number {
  const { square, span } = MESH_TOPS;
  const squares = new Map<number, Triangle[]>();
  const squareOf = (metres: number): number => Math.floor(metres / square);
  const nameOf = (x: number, z: number): number => x * span + z;
  for (let first = 0; first < corners.length; first += 3) {
    const triangle: Triangle = [corners[first]!, corners[first + 1]!, corners[first + 2]!];
    const [a, b, c] = triangle;
    const [lastX, lastZ] = [squareOf(Math.max(a[0], b[0], c[0])), squareOf(Math.max(a[2], b[2], c[2]))];
    for (let x = squareOf(Math.min(a[0], b[0], c[0])); x <= lastX; x++) for (let z = squareOf(Math.min(a[2], b[2], c[2])); z <= lastZ; z++) {
      const held = squares.get(nameOf(x, z));
      if (held) held.push(triangle);
      else squares.set(nameOf(x, z), [triangle]);
    }
  }
  return (x, z) => squares.get(nameOf(squareOf(x), squareOf(z)))?.reduce((top, triangle) => Math.max(top, heightOver(triangle, x, z)), -Infinity) ?? -Infinity;
}
