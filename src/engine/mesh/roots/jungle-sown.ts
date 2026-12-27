/** @central Sows the jungle on the very triangles of the plateau one walks on. Each kind keeps its own distance from its like, and is packed in runs, one for each square of land, so that what is behind the eyes or far away is never drawn. */
import type { Patient } from '../../math/patience.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import { JUNGLE, JUNGLE_KINDS, JUNGLE_LAND, type JungleKind, jungleShare, windDwarfs } from '../../world/roots/jungle.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import type { RootSolid } from './root-mesh.ts';

export const JUNGLE_SOWN = { square: 48, fits: 0.7, pause: 6000 } as const;
export const JUNGLE_ROW_FLOATS = 8;
export const TRUNK_FLOATS = 4;

export interface JungleRun {
  readonly kind: JungleKind;
  readonly centre: Spot;
  readonly radius: number;
  readonly first: number;
  readonly count: number;
}

export interface Jungle {
  readonly rows: Float32Array<ArrayBuffer>;
  readonly runs: readonly JungleRun[];
  readonly trunks: Float32Array<ArrayBuffer>;
}

function keepsApart(metres: number): (x: number, z: number) => boolean {
  const taken = new Map<string, (readonly [number, number])[]>();
  return (x, z) => {
    const [column, row] = [Math.floor(x / metres), Math.floor(z / metres)];
    for (let i = column - 1; i <= column + 1; i++) for (let k = row - 1; k <= row + 1; k++) {
      if (taken.get(`${i},${k}`)?.some(([ox, oz]) => Math.hypot(ox - x, oz - z) < metres)) return false;
    }
    const key = `${column},${row}`;
    taken.set(key, [...(taken.get(key) ?? []), [x, z]]);
    return true;
  };
}

export function* sowJunglePatiently({ corners, normals, triangles }: RootSolid, path: readonly Spot[]): Patient<Jungle> {
  const { seed, above, level, keepsFromPath } = JUNGLE_LAND;
  const dice = diceOf(seed, 9);
  const trodden = path.filter(([, y]) => y > above - 20);
  const isFree = JUNGLE_KINDS.map((kind) => keepsApart(JUNGLE[kind].apart));
  const isTreeFree = keepsApart(JUNGLE.gnarled.apart);
  const sown = new Map<string, number[][]>();
  const trunks: number[] = [];
  for (let at = 0; at < triangles.length; at += 3) {
    if (at % (JUNGLE_SOWN.pause * 3) === 0) yield;
    const [a, b, c] = [triangles[at]! * 3, triangles[at + 1]! * 3, triangles[at + 2]! * 3];
    if (Math.min(corners[a + 1]!, corners[b + 1]!, corners[c + 1]!) < above || Math.min(normals[a + 1]!, normals[b + 1]!, normals[c + 1]!) < level) continue;
    const square = Math.abs((corners[b]! - corners[a]!) * (corners[c + 2]! - corners[a + 2]!) - (corners[b + 2]! - corners[a + 2]!) * (corners[c]! - corners[a]!)) / 2;
    const share = jungleShare(corners[a]!, corners[a + 2]!);
    if (share <= 0) continue;
    JUNGLE_KINDS.forEach((kind, which) => {
      const { perSquare, sizes, trunk, minds } = JUNGLE[kind];
      const wanted = Math.floor((square * perSquare * share) / JUNGLE_SOWN.fits + dice());
      for (let plant = 0; plant < wanted; plant++) {
        const [u, v] = [Math.sqrt(dice()), dice()];
        const [x, y, z] = [0, 1, 2].map((axis) => corners[a + axis]! * (1 - u) + corners[b + axis]! * u * (1 - v) + corners[c + axis]! * u * v) as unknown as Spot;
        const dwarfed = windDwarfs(x, y, z);
        if (minds === 'wind' && dwarfed < 0.8) continue;
        const room = trunk === undefined ? 0 : trunk;
        if (trodden.some(([px, , pz]) => Math.hypot(px - x, pz - z) < keepsFromPath + room)) continue;
        if (!isFree[which]!(x, z) || (trunk !== undefined && !isTreeFree(x, z))) continue;
        const size = (sizes[0] + (sizes[1] - sizes[0]) * dice()) * (trunk === undefined ? 0.8 + 0.2 * dwarfed : dwarfed);
        const key = [kind, Math.floor(x / JUNGLE_SOWN.square), Math.floor(z / JUNGLE_SOWN.square)].join();
        const row = [x, y, z, dice() * 2 * Math.PI, size, dice(), dice(), JUNGLE[kind].seen];
        const group = sown.get(key);
        if (group) group.push(row);
        else sown.set(key, [row]);
        if (trunk !== undefined) trunks.push(x, y, z, trunk * size);
      }
    });
  }
  let first = 0;
  const runs = [...sown].map(([key, group]): JungleRun => {
    const kind = key.split(',')[0] as JungleKind;
    const centre = [0, 1, 2].map((axis) => group.reduce((sum, row) => sum + row[axis]!, 0) / group.length) as unknown as Spot;
    const radius = Math.max(...group.map((row) => Math.hypot(row[0]! - centre[0], row[1]! - centre[1], row[2]! - centre[2]) + (JUNGLE[kind].trunk === undefined ? 7 : 30) * row[4]!));
    const run = { kind, centre, radius, first, count: group.length };
    first += group.length;
    return run;
  });
  const rows = new Float32Array(Math.max(1, first) * JUNGLE_ROW_FLOATS);
  let at = 0;
  for (const group of sown.values()) for (const row of group) {
    rows.set(row, at);
    at += JUNGLE_ROW_FLOATS;
  }
  return { rows, runs, trunks: Float32Array.from(trunks) };
}
