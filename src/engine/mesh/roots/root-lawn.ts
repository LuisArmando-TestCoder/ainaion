/** @central Where grass grows in the land of roots, and how: `lawnUnder` says how much ground of a triangle bears it, `lawnSods` cuts a tile of the stone into the sods that the meadow's own grass is sown on (strewn/sods.ts). Each sod asks for itself whether it is bare, so the turf closes right up to a brook, a room or a stone: `isBareAt`. It thickens inward from the rim, stands in bunches by the salt and is trodden short round the door into the caves. */
import { smoothstep } from '../../math/smoothstep.ts';
import type { Vec3 } from '../../math/vec3.ts';
import { PLATEAU } from '../../world/planets/voluna.ts';
import { isBuiltOn } from '../../world/planets/voluna-ways.ts';
import { metresInside } from '../../world/roots/root-shape.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import { GORGE } from '../../world/roots/gorge.ts';
import { isPaved } from '../../world/hotel/hotel-front.ts';
import { HOTEL_PLANS } from '../../world/hotel/hotel-plan.ts';
import { saltInland } from '../../world/roots/salar.ts';
import { SALT_FRINGE } from '../../world/salt-fringe.ts';
import { gradientNoise3 } from '../../world/noise.ts';
import { isBareInTemple } from '../../world/roots/far-temple.ts';
import { CAVE_RIVER, isUnder, RIFT_RIVER } from '../../world/roots/cave-rivers.ts';
import { CAVE_BERTHS, metresToBerth } from '../../world/roots/cave-berths.ts';
import { ROOT_CLUE } from '../../world/clues/clue-walls.ts';
import { type Growth, type Sod, sodsOver, type Triangle } from '../strewn/sods.ts';

export const ROOT_LAWN = { levelFrom: 0.42, thickFrom: 0.56, shortAtRim: 0.5, sparseAtRim: 0.85, keepsFromStones: 0.25, keepsFromPaving: 0.04, trodden: { within: 7, shortest: 0.18, reach: [1.4, 0.6, 1] } } as const;

export interface LawnGround {
  readonly corners: Float32Array;
  readonly triangles: Uint32Array;
  readonly levelAt: (corner: number) => number;
  readonly clue: Spot;
  readonly grassUntil: number;
}

export interface Lawn extends LawnGround {
  readonly openAt: (corner: number) => number;
  readonly pass: Spot;
}

export interface LawnTile {
  readonly first: number;
  readonly count: number;
}

const isOnTop = ([, y]: Spot): boolean => y > GORGE.rim - GORGE.lip;

export function isBareAt({ clue }: Pick<LawnGround, 'clue'>, spot: Spot): boolean {
  if (Math.hypot(spot[0] - clue[0], spot[1] - clue[1], spot[2] - clue[2]) < ROOT_CLUE.bare) return true;
  if (isUnder(RIFT_RIVER, spot) || isUnder(CAVE_RIVER, spot) || metresToBerth(spot) < CAVE_BERTHS.bare) return true;
  if (isBareInTemple(spot) || HOTEL_PLANS.some((plan) => isPaved(plan, spot, ROOT_LAWN.keepsFromPaving))) return true;
  return isOnTop(spot) && (saltInland(spot[0], spot[2]) <= 0 || isBuiltOn(spot[0], spot[2], ROOT_LAWN.keepsFromStones));
}

const cornersOf = ({ corners, triangles }: Pick<LawnGround, 'corners' | 'triangles'>, at: number): Triangle => [0, 1, 2].map((own): Spot => {
  const corner = triangles[at + own]! * 3;
  return [corners[corner]!, corners[corner + 1]!, corners[corner + 2]!];
}) as unknown as Triangle;

const blended = ({ triangles }: Pick<LawnGround, 'triangles'>, at: number, of: (corner: number) => number, shares: Vec3): number =>
  shares.reduce((sum, share, own) => sum + share * of(triangles[at + own]!), 0);

const EVENLY: Vec3 = [1 / 3, 1 / 3, 1 / 3];
const mayGrow = (lawn: LawnGround, at: number): boolean => lawn.triangles[at]! < lawn.grassUntil && blended(lawn, at, lawn.levelAt, EVENLY) >= ROOT_LAWN.levelFrom;

export function lawnUnder(lawn: LawnGround, at: number): number {
  if (!mayGrow(lawn, at)) return 0;
  const [a, b, c] = cornersOf(lawn, at);
  if ([a, b, c].every((corner) => isBareAt(lawn, corner))) return 0;
  return Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) / 2;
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

const risenFrom = (least: number, share: number): number => least + (1 - least) * share;

function heightByTheDoor(pass: Spot, spot: Spot): number {
  const { within, shortest, reach } = ROOT_LAWN.trodden;
  const metres = Math.hypot(...spot.map((value, axis) => (value - pass[axis]!) * reach[axis]!));
  return risenFrom(shortest, smoothstep(0, within, metres));
}

function growthOn(lawn: Lawn, at: number, spot: Spot, shares: Vec3): Growth | undefined {
  if (isBareAt(lawn, spot)) return undefined;
  const { share, taller } = isOnTop(spot) ? tussockAt(spot[0], spot[2]) : { share: 1, taller: 1 };
  const inward = smoothstep(ROOT_LAWN.levelFrom, ROOT_LAWN.thickFrom, blended(lawn, at, lawn.levelAt, shares));
  return {
    tall: taller * heightByTheDoor(lawn.pass, spot) * risenFrom(ROOT_LAWN.shortAtRim, inward),
    grows: share * grownShare(spot[0], spot[2]) * risenFrom(ROOT_LAWN.sparseAtRim, inward),
    light: blended(lawn, at, lawn.openAt, shares),
  };
}

export function lawnSods(lawn: Lawn, { first, count }: LawnTile): readonly Sod[] {
  const triangles = Array.from({ length: count / 3 }, (_, index) => first + index * 3).filter((at) => mayGrow(lawn, at));
  return triangles.flatMap((at) => [...sodsOver(cornersOf(lawn, at), (spot, shares) => growthOn(lawn, at, spot, shares))]);
}
