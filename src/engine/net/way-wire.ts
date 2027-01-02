/** @central A portal that somebody holds open, as a row of whole numbers: where its two ends stand, which way they look and which way is up there. A row of zeros says that they hold none open. It says nothing of how far it has opened, because every browser opens and closes it at its own pace, so a portal costs the line a few bytes once and nothing while it stands. What comes in was sent by a stranger, so `wayIn` finds nothing in a row that no portal could be: its ends stand upright and apart. `isHeldFrom` says whether somebody is near enough to one of the ends to hold it open, so nobody can put a portal before people they are nowhere near. */
import { distanceBetween, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { PERSON_WIRE } from './person-wire.ts';

export interface WayEnd {
  readonly origin: Vec3;
  readonly normal: Vec3;
  readonly up: Vec3;
}

export interface SharedWay {
  readonly near: WayEnd;
  readonly far: WayEnd;
}

export const WAY_WIRE = { perDirection: 1e6, offUnit: 0.01, leastUpright: 0.99, leastApart: 10, heldWithin: 60 } as const;

const END_FIELDS = 9;
export const WAY_FIELDS = 2 * END_FIELDS;
export const NO_WAY: Int32Array = new Int32Array(WAY_FIELDS);

const numbersOf = ({ origin, normal, up }: WayEnd): readonly number[] => [...scale(origin, PERSON_WIRE.perMetre), ...scale(normal, WAY_WIRE.perDirection), ...scale(up, WAY_WIRE.perDirection)];

export const wayRow = (way: SharedWay | undefined): Int32Array => (way ? Int32Array.from([...numbersOf(way.near), ...numbersOf(way.far)], Math.round) : NO_WAY);

const three = (row: Int32Array, at: number, per: number): Vec3 => [row[at]! / per, row[at + 1]! / per, row[at + 2]! / per];

const endIn = (row: Int32Array, at: number): WayEnd => ({
  origin: three(row, at, PERSON_WIRE.perMetre),
  normal: three(row, at + 3, WAY_WIRE.perDirection),
  up: three(row, at + 6, WAY_WIRE.perDirection),
});

const isUnit = (direction: Vec3): boolean => Math.abs(length(direction) - 1) <= WAY_WIRE.offUnit;
const isEnd = ({ origin, normal, up }: WayEnd): boolean => origin.every((value) => Math.abs(value) <= PERSON_WIRE.farthest) && isUnit(normal) && isUnit(up) && Math.abs(dot(normal, up)) <= WAY_WIRE.offUnit;

const isUpright = ({ origin, up }: WayEnd): boolean => dot(normalize(origin), up) >= WAY_WIRE.leastUpright;
const isWay = ({ near, far }: SharedWay): boolean => [near, far].every((end) => isEnd(end) && isUpright(end)) && distanceBetween(near.origin, far.origin) >= WAY_WIRE.leastApart;

export const isBesideWay = ({ near, far }: SharedWay, place: Vec3, metres: number): boolean => [near, far].some(({ origin }) => distanceBetween(origin, place) <= metres);
export const isHeldFrom = (way: SharedWay, place: Vec3): boolean => isBesideWay(way, place, WAY_WIRE.heldWithin);

const saysNone = (row: Int32Array): boolean => row.every((value) => value === 0);

export function wayIn(row: Int32Array): SharedWay | undefined {
  const way = { near: endIn(row, 0), far: endIn(row, END_FIELDS) };
  return !saysNone(row) && isWay(way) ? way : undefined;
}
