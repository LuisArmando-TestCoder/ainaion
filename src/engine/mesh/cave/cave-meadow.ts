/** @central The grass of the land of roots where it grows on into the first cave. It is sown on every face of the rock that looks up, as thick as outside by the mouth, and it thins and shortens until none is left before the next cave begins. */
import { smoothstep } from '../../math/smoothstep.ts';
import type { CaveShape } from '../../world/cave/cave-shape.ts';
import type { Spot } from '../../world/cave/cave-plan.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import { flowersAmong } from '../../world/root-flowers.ts';
import { packedSlope, slopeOf } from '../../world/rooted.ts';
import type { RockSkin, RockTile } from './cave-load.ts';
import { CAVE_MESH, CAVE_VERTEX_BYTES } from './cave-mesh.ts';

export const CAVE_MEADOW = { perSquare: 13, levelFrom: 0.42, thinsFrom: 0.12, goneAt: 0.72, shortest: 0.3, troddenUntil: 8, seed: 47, shades: 63 } as const;
export const MEADOW_TUFT_FLOATS = 8;

export interface MeadowBed {
  readonly centre: Spot;
  readonly radius: number;
  readonly first: number;
  readonly tufts: number;
  readonly flowers: number;
}

export interface CaveMeadow {
  readonly tufts: Float32Array<ArrayBuffer>;
  readonly beds: readonly MeadowBed[];
}

export const meadowShare = (depth: number): number => 1 - smoothstep(CAVE_MEADOW.thinsFrom, CAVE_MEADOW.goneAt, depth);

export function sowMeadow(shape: CaveShape, { vertices, triangles, tiles }: RockSkin): CaveMeadow {
  const dice = diceOf(CAVE_MEADOW.seed, 3);
  const [metres, signed, bytes, stride] = [new Float32Array(vertices), new Int8Array(vertices), new Uint8Array(vertices), CAVE_VERTEX_BYTES / 4];
  const placeOf = (corner: number): Spot => [metres[corner * stride]!, metres[corner * stride + 1]!, metres[corner * stride + 2]!];
  const litAt = (corner: number): number => Math.max(...[0, 1, 2].map((channel) => bytes[corner * CAVE_VERTEX_BYTES + 16 + channel]! / 255)) ** 2 * CAVE_MESH.lightScale;
  const dayAt = (corner: number): number => (bytes[corner * CAVE_VERTEX_BYTES + 19]! / 255) ** 2;
  const rows: number[][] = [];
  const bedOf = ({ centre, radius, first, count, baseVertex }: RockTile): MeadowBed => {
    const own: number[][] = [];
    for (let at = first; at < first + count; at += 3) {
      const corners = [0, 1, 2].map((other) => baseVertex + triangles[at + other]!);
      const level = corners.reduce((sum, corner) => sum + signed[corner * CAVE_VERTEX_BYTES + 13]! / 381, 0);
      if (level < CAVE_MEADOW.levelFrom) continue;
      const [a, b, c] = corners.map(placeOf) as [Spot, Spot, Spot];
      const column = shape.column(a[0], a[2]);
      const share = column && column.square === 0 ? meadowShare(column.depth) : 0;
      if (share <= 0) continue;
      const flat = Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) / 2;
      const wanted = Math.floor(flat * CAVE_MEADOW.perSquare * share + dice());
      const lit = Math.floor(Math.min(1, corners.reduce((sum, corner) => sum + litAt(corner), 0) / 3) * CAVE_MEADOW.shades);
      const day = Math.min(0.99, corners.reduce((sum, corner) => sum + dayAt(corner), 0) / 3);
      const slope = packedSlope(slopeOf(a, b, c));
      for (let tuft = 0; tuft < wanted; tuft++) {
        const [u, v] = [Math.sqrt(dice()), dice()];
        const place = [0, 1, 2].map((axis) => a[axis]! * (1 - u) + b[axis]! * u * (1 - v) + c[axis]! * u * v);
        own.push([...place, slope, (0.6 + 0.8 * dice() * dice()) * (CAVE_MEADOW.shortest + (1 - CAVE_MEADOW.shortest) * share * smoothstep(0, CAVE_MEADOW.troddenUntil, place[2]!)), dice(), lit + day, dice()]);
      }
    }
    own.sort((one, other) => one.at(-1)! - other.at(-1)!);
    const bed = { centre, radius, first: rows.length, tufts: own.length, flowers: flowersAmong(own.map((row) => row.at(-1)!)) };
    for (const row of own) rows.push(row);
    return bed;
  };
  const beds = tiles.map(bedOf).filter(({ tufts }) => tufts > 0);
  return { tufts: Float32Array.from(rows.length > 0 ? rows.flat() : new Array<number>(MEADOW_TUFT_FLOATS).fill(0)), beds };
}
