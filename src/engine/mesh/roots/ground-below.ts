/** @central How high the plateau really lies at a spot, read off the very triangles one walks on. The plain rule of the plateau knows nothing of river beds, lips and falls, so whoever must stand on the ground asks here. Arches overhead do not count, and over the open rift there is no ground for a long way. */
import type { Patient } from '../../math/patience.ts';
import { intoWall, plainAt } from '../../world/roots/gorge.ts';
import { JUNGLE_LAND } from '../../world/roots/jungle.ts';
import type { RootSolid } from './root-mesh.ts';

export const GROUND_BELOW = { cell: 6, deepest: 30, overhead: 8, trianglesAtOnce: 60000 } as const;

export type GroundBelow = (x: number, y: number, z: number) => number;

export function* groundBelowPatiently({ corners, triangles }: Pick<RootSolid, 'corners' | 'triangles'>): Patient<GroundBelow> {
  const { cell, deepest, overhead, trianglesAtOnce } = GROUND_BELOW;
  const cells = new Map<string, number[]>();
  const cellOf = (metres: number): number => Math.floor(metres / cell);
  const spanOf = (at: number, axis: number): readonly [number, number] => {
    const [a, b, c] = [corners[triangles[at]! * 3 + axis]!, corners[triangles[at + 1]! * 3 + axis]!, corners[triangles[at + 2]! * 3 + axis]!];
    return [Math.min(a, b, c), Math.max(a, b, c)];
  };
  for (let at = 0; at < triangles.length; at += 3) {
    if (at % (trianglesAtOnce * 3) === 0) yield;
    if (corners[triangles[at]! * 3 + 1]! < JUNGLE_LAND.above - deepest) continue;
    const [[west, east], [north, south]] = [spanOf(at, 0), spanOf(at, 2)];
    for (let column = cellOf(west); column <= cellOf(east); column++) for (let row = cellOf(north); row <= cellOf(south); row++) {
      const key = `${column},${row}`;
      const held = cells.get(key);
      if (held) held.push(at);
      else cells.set(key, [at]);
    }
  }
  const heightOn = (at: number, x: number, z: number): number => {
    const [a, b, c] = [triangles[at]! * 3, triangles[at + 1]! * 3, triangles[at + 2]! * 3];
    const [bx, bz, cx, cz] = [corners[b]! - corners[a]!, corners[b + 2]! - corners[a + 2]!, corners[c]! - corners[a]!, corners[c + 2]! - corners[a + 2]!];
    const square = bx * cz - bz * cx;
    if (Math.abs(square) < 1e-9) return -Infinity;
    const [px, pz] = [x - corners[a]!, z - corners[a + 2]!];
    const [u, v] = [(px * cz - pz * cx) / square, (bx * pz - bz * px) / square];
    if (u < -1e-4 || v < -1e-4 || u + v > 1.0002) return -Infinity;
    return corners[a + 1]! + (corners[b + 1]! - corners[a + 1]!) * u + (corners[c + 1]! - corners[a + 1]!) * v;
  };
  return (x, y, z) => {
    const under = (cells.get(`${cellOf(x)},${cellOf(z)}`) ?? []).reduce((highest, at) => {
      const height = heightOn(at, x, z);
      return height < y + overhead && height > highest ? height : highest;
    }, -Infinity);
    if (under > -Infinity) return under;
    return intoWall(x, y, z) < 0 ? y - deepest : plainAt(x, z);
  };
}
