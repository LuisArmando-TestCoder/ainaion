/** @central The grass of the land of roots, sown one tile at a time as eyes come near, since the meadow is far too wide to be sown at once. The same tile always grows the same grass. Tufts are ranked, so that a tile seen from afar can draw only its first ones. */
import { diceOf } from '../../world/sanctuary-plan.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { PLATEAU } from '../../world/planets/voluna.ts';
import { isBuiltOn } from '../../world/planets/voluna-ways.ts';
import { metresInside } from '../../world/roots/root-shape.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import { GORGE } from '../../world/roots/gorge.ts';
import { saltInland } from '../../world/roots/salar.ts';
import { SALT_FRINGE } from '../../world/salt-fringe.ts';
import { gradientNoise3 } from '../../world/noise.ts';
import { isUnderWater } from '../../world/roots/rift-water.ts';
import { ROOT_CLUE } from '../../world/clues/clue-walls.ts';
import { type Room, roomHolding } from '../../world/roots/rooms.ts';

export const ROOT_TUFTS = { perSquare: 12, levelFrom: 0.5, keepsFromRooms: 1.6, keepsFromStones: 0.25, seed: 41, most: 14000 } as const;
export const ROOT_TUFT_FLOATS = 8;

export interface Lawn {
  readonly corners: Float32Array;
  readonly triangles: Uint32Array;
  readonly levelAt: (corner: number) => number;
  readonly rooms: readonly Room[];
  readonly clue: Spot;
}

export interface LawnTile {
  readonly first: number;
  readonly count: number;
}

export function lawnUnder({ corners, triangles, levelAt, rooms, clue }: Lawn, at: number): number {
  const [a, b, c] = [triangles[at]!, triangles[at + 1]!, triangles[at + 2]!];
  const level = (levelAt(a) + levelAt(b) + levelAt(c)) / 3;
  if (level < ROOT_TUFTS.levelFrom) return 0;
  const spot: Spot = [corners[a * 3]!, corners[a * 3 + 1]!, corners[a * 3 + 2]!];
  if (Math.hypot(spot[0] - clue[0], spot[1] - clue[1], spot[2] - clue[2]) < ROOT_CLUE.bare) return 0;
  if (isUnderWater(spot)) return 0;
  if (roomHolding(rooms, spot, ROOT_TUFTS.keepsFromRooms) || (spot[1] > GORGE.rim - GORGE.lip && saltInland(spot[0], spot[2]) <= 0)) return 0;
  return Math.abs((corners[b * 3]! - spot[0]) * (corners[c * 3 + 2]! - spot[2]) - (corners[b * 3 + 2]! - spot[2]) * (corners[c * 3]! - spot[0])) / 2;
}

const grownShare = (x: number, z: number): number => smoothstep(PLATEAU.opensWithin.least, PLATEAU.opensWithin.most, metresInside(x, z));

export interface Tussock {
  readonly share: number;
  readonly taller: number;
}

export function tussockAt(x: number, z: number): Tussock {
  const { tussocks: { from, full, metres, cut, noise, taller }, dry: [, green] } = SALT_FRINGE;
  const inland = saltInland(x, z);
  if (inland >= green) return { share: 1, taller: 1 };
  const closes = smoothstep(from, full, inland);
  const bunch = smoothstep(cut * (1 - closes), cut * (1 - closes) + 0.12, gradientNoise3(x / metres, 0.5, z / metres, noise) + closes * 0.9);
  const lets = smoothstep(full, green, inland);
  return { share: bunch * smoothstep(0, from * 2, inland), taller: taller + (1 - taller) * lets };
}

export function sowTile(lawn: Lawn, { first, count }: LawnTile): Float32Array<ArrayBuffer> {
  const { corners, triangles, levelAt } = lawn;
  const { perSquare, seed, most } = ROOT_TUFTS;
  const dice = diceOf(seed, first);
  const rows: Float32Array[] = [];
  for (let at = first; at < first + count; at += 3) {
    const square = lawnUnder(lawn, at);
    if (square === 0) continue;
    const [a, b, c] = [triangles[at]! * 3, triangles[at + 1]! * 3, triangles[at + 2]! * 3];
    const wanted = Math.floor(square * perSquare + dice());
    for (let tuft = 0; tuft < wanted; tuft++) {
      const [u, v] = [Math.sqrt(dice()), dice()];
      const [one, other, third] = [1 - u, u * (1 - v), u * v];
      const place = (axis: number): number => corners[a + axis]! * one + corners[b + axis]! * other + corners[c + axis]! * third;
      const row = Float32Array.of(place(0), place(1), place(2), dice() * 2 * Math.PI, 0.6 + 0.8 * dice() * dice(), dice(), levelAt(a / 3), dice());
      const isOnTop = row[1]! > GORGE.rim - GORGE.lip;
      const bunch = isOnTop ? tussockAt(row[0]!, row[2]!) : undefined;
      if (bunch) row[4]! *= bunch.taller;
      if (row[7]! < grownShare(row[0]!, row[2]!) && dice() < (bunch?.share ?? 1) && !(row[1]! > GORGE.rim - GORGE.lip && isBuiltOn(row[0]!, row[2]!, ROOT_TUFTS.keepsFromStones))) rows.push(row);
    }
  }
  rows.sort((one, other) => one[7]! - other[7]!);
  const sown = new Float32Array(Math.min(rows.length, most) * ROOT_TUFT_FLOATS);
  rows.slice(0, most).forEach((row, index) => sown.set(row, index * ROOT_TUFT_FLOATS));
  return sown;
}
