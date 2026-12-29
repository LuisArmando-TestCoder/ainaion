/** @central The grass of the land of roots, sown one tile at a time as eyes come near, since the meadow is far too wide to be sown at once. The same tile always grows the same grass. Tufts are ranked, so that a stretch seen from afar can draw only its first ones. `plotsOf` lays a sown tile out in plots a few metres wide, each ranked in itself, so that the many blades of the nearest grass are drawn only right around the eyes and not over a whole tile. */
import { diceOf } from '../../world/sanctuary-plan.ts';
import { packedSlope, slopeOf } from '../../world/rooted.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { PLATEAU } from '../../world/planets/voluna.ts';
import { isBuiltOn } from '../../world/planets/voluna-ways.ts';
import { metresInside } from '../../world/roots/root-shape.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import { GORGE } from '../../world/roots/gorge.ts';
import { saltInland } from '../../world/roots/salar.ts';
import { SALT_FRINGE } from '../../world/salt-fringe.ts';
import { flowersAmong } from '../../world/root-flowers.ts';
import { gradientNoise3 } from '../../world/noise.ts';
import { isBareInTemple } from '../../world/roots/far-temple.ts';
import { CAVE_RIVER, isUnder, LAKE_BERTH, lakeBerthAt, lakeBerthOut, RIFT_RIVER } from '../../world/roots/cave-rivers.ts';
import { ROOT_CLUE } from '../../world/clues/clue-walls.ts';
import { type Room, roomHolding } from '../../world/roots/rooms.ts';

export const ROOT_TUFTS = { perSquare: 12, levelFrom: 0.5, keepsFromRooms: 1.6, keepsFromStones: 0.25, seed: 41, most: 14000, plotMetres: 7 } as const;
export const ROOT_TUFT_FLOATS = 8;

export interface Lawn {
  readonly corners: Float32Array;
  readonly triangles: Uint32Array;
  readonly levelAt: (corner: number) => number;
  readonly rooms: readonly Room[];
  readonly clue: Spot;
  readonly grassUntil: number;
}

export interface LawnTile {
  readonly first: number;
  readonly count: number;
}

const BERTH = lakeBerthAt(lakeBerthOut());
const isUnderBoat = ([x, y, z]: Spot): boolean => Math.abs(y - CAVE_RIVER.plan.still.level) < LAKE_BERTH.bare && Math.hypot(x - BERTH[0], z - BERTH[1]) < LAKE_BERTH.bare;

export function lawnUnder({ corners, triangles, levelAt, rooms, clue, grassUntil }: Lawn, at: number): number {
  const [a, b, c] = [triangles[at]!, triangles[at + 1]!, triangles[at + 2]!];
  if (a >= grassUntil) return 0;
  const level = (levelAt(a) + levelAt(b) + levelAt(c)) / 3;
  if (level < ROOT_TUFTS.levelFrom) return 0;
  const spot: Spot = [corners[a * 3]!, corners[a * 3 + 1]!, corners[a * 3 + 2]!];
  if (Math.hypot(spot[0] - clue[0], spot[1] - clue[1], spot[2] - clue[2]) < ROOT_CLUE.bare) return 0;
  if (isUnder(RIFT_RIVER, spot) || isUnder(CAVE_RIVER, spot) || isUnderBoat(spot)) return 0;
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
    const spotAt = (corner: number): Spot => [corners[corner]!, corners[corner + 1]!, corners[corner + 2]!];
    const slope = packedSlope(slopeOf(spotAt(a), spotAt(b), spotAt(c)));
    const wanted = Math.floor(square * perSquare + dice());
    for (let tuft = 0; tuft < wanted; tuft++) {
      const [u, v] = [Math.sqrt(dice()), dice()];
      const [one, other, third] = [1 - u, u * (1 - v), u * v];
      const place = (axis: number): number => corners[a + axis]! * one + corners[b + axis]! * other + corners[c + axis]! * third;
      const row = Float32Array.of(place(0), place(1), place(2), slope, 0.6 + 0.8 * dice() * dice(), dice(), levelAt(a / 3), dice());
      const isOnTop = row[1]! > GORGE.rim - GORGE.lip;
      const bunch = isOnTop ? tussockAt(row[0]!, row[2]!) : undefined;
      if (bunch) row[4]! *= bunch.taller;
      if (row[7]! < grownShare(row[0]!, row[2]!) && dice() < (bunch?.share ?? 1) && !isBareInTemple([row[0]!, row[1]!, row[2]!]) && !(row[1]! > GORGE.rim - GORGE.lip && isBuiltOn(row[0]!, row[2]!, ROOT_TUFTS.keepsFromStones))) rows.push(row);
    }
  }
  rows.sort((one, other) => one[7]! - other[7]!);
  const sown = new Float32Array(Math.min(rows.length, most) * ROOT_TUFT_FLOATS);
  rows.slice(0, most).forEach((row, index) => sown.set(row, index * ROOT_TUFT_FLOATS));
  return sown;
}

export interface LawnPlot {
  readonly first: number;
  readonly tufts: number;
  readonly flowers: number;
  readonly centre: Spot;
  readonly radius: number;
}

export interface PlottedLawn {
  readonly sown: Float32Array<ArrayBuffer>;
  readonly plots: readonly LawnPlot[];
}

function plotOver(tufts: readonly Float32Array[], first: number): LawnPlot {
  const spans = [0, 1, 2].map((axis) => {
    const places = tufts.map((tuft) => tuft[axis]!);
    return [Math.min(...places), Math.max(...places)] as const;
  });
  const [x, y, z] = spans.map(([least, most]) => (least + most) / 2) as [number, number, number];
  return { first, tufts: tufts.length, flowers: flowersAmong(tufts.map((tuft) => tuft[7]!)), centre: [x, y, z], radius: Math.hypot(...spans.map(([least, most]) => (most - least) / 2)) };
}

export function plotsOf(ranked: Float32Array<ArrayBuffer>): PlottedLawn {
  const plots = new Map<string, Float32Array[]>();
  for (let at = 0; at < ranked.length; at += ROOT_TUFT_FLOATS) {
    const tuft = ranked.subarray(at, at + ROOT_TUFT_FLOATS);
    const key = `${Math.floor(tuft[0]! / ROOT_TUFTS.plotMetres)} ${Math.floor(tuft[2]! / ROOT_TUFTS.plotMetres)}`;
    const plot = plots.get(key) ?? [];
    plot.push(tuft);
    plots.set(key, plot);
  }
  const sown = new Float32Array(ranked.length);
  let first = 0;
  const laid = [...plots.values()].map((tufts) => {
    const plot = plotOver(tufts, first);
    tufts.forEach((tuft, index) => sown.set(tuft, (first + index) * ROOT_TUFT_FLOATS));
    first += tufts.length;
    return plot;
  });
  return { sown, plots: laid };
}
