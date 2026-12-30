/** @central The great ship of a person as whole numbers, in the same row as the person, so nobody hears of one without the other. A place is told as whole kilometres and the millimetres beyond them, so it is as fine between two planets as it is on the ground. The frame is the number of the planet that the place is counted from, and what the numbers mean is known only to the world outside. A row without a ship is all noughts and costs a few bits. */
import { add, length, type Vec3 } from '../math/vec3.ts';
import type { Quaternion } from '../math/dual-quaternion.ts';
import { unitTurn } from '../math/quaternion.ts';

export interface EngineRuns {
  readonly spool: number;
  readonly throttle: number;
  readonly boost: number;
  readonly leap: number;
}

export interface Vessel extends EngineRuns {
  readonly frame: number;
  readonly at: Vec3;
  readonly turn: Quaternion;
  readonly velocity: Vec3;
  readonly legs: number;
  readonly isFlown: boolean;
}

export const VESSEL_WIRE = { kilometre: 1000, perMetre: 1000, perTurn: 10000, perShare: 1000, farthest: 1e10, fastest: 1.5e9, mostShare: 2, leastTurn: 0.5, mostFrames: 64 } as const;

const STATE_AT = 0;
const FRAME_AT = 1;
const KILOMETRES_AT = 3;
const BEYOND_AT = 6;
const TURN_AT = 9;
const SHARES_AT = 13;
const VELOCITY_AT = 18;
export const VESSEL_FIELDS = 21;

const ABSENT = 0;
const STANDS = 1;
const FLIES = 2;

const within = (most: number, value: number): number => Math.max(-most, Math.min(most, value));
const three = (row: Int32Array, at: number, each: number): Vec3 => [row[at]! * each, row[at + 1]! * each, row[at + 2]! * each];

export function vesselRow(vessel: Vessel | undefined): readonly number[] {
  if (!vessel) return new Array<number>(VESSEL_FIELDS).fill(0);
  const { kilometre, perMetre, perTurn, perShare, farthest, fastest, mostShare } = VESSEL_WIRE;
  const { frame, at, turn, velocity, spool, throttle, boost, leap, legs, isFlown } = vessel;
  const place = at.map((metres) => within(farthest, metres));
  const kilometres = place.map((metres) => Math.trunc(metres / kilometre));
  return [
    isFlown ? FLIES : STANDS, frame, 0,
    ...kilometres,
    ...place.map((metres, axis) => (metres - kilometres[axis]! * kilometre) * perMetre),
    ...turn.map((value) => value * perTurn),
    ...[spool, throttle, boost, leap, legs].map((share) => within(mostShare, share) * perShare),
    ...velocity.map((speed) => within(fastest, speed)),
  ];
}

export const isFrame = (value: number): boolean => value >= 0 && value < VESSEL_WIRE.mostFrames;
export const isFlownIn = (row: Int32Array): boolean => row[STATE_AT] === FLIES;
export const vesselPlaceIn = (row: Int32Array): Vec3 => add(three(row, KILOMETRES_AT, VESSEL_WIRE.kilometre), three(row, BEYOND_AT, 1 / VESSEL_WIRE.perMetre));

export function isVessel(row: Int32Array): boolean {
  const { kilometre, perMetre, perTurn, perShare, farthest, fastest, mostShare, leastTurn } = VESSEL_WIRE;
  if (row.length !== VESSEL_FIELDS) return false;
  if (row[STATE_AT] === ABSENT) return row.every((value) => value === 0);
  const isWithin = (from: number, to: number, most: number): boolean => row.subarray(from, to).every((value) => Math.abs(value) <= most);
  return (row[STATE_AT] === STANDS || row[STATE_AT] === FLIES)
    && isFrame(row[FRAME_AT]!)
    && isWithin(KILOMETRES_AT, BEYOND_AT, farthest / kilometre)
    && isWithin(BEYOND_AT, TURN_AT, kilometre * perMetre)
    && isWithin(TURN_AT, SHARES_AT, perTurn)
    && Math.hypot(...row.subarray(TURN_AT, SHARES_AT)) >= leastTurn * perTurn
    && isWithin(SHARES_AT, VELOCITY_AT, mostShare * perShare)
    && isWithin(VELOCITY_AT, VESSEL_FIELDS, fastest)
    && length(vesselPlaceIn(row)) > 0;
}

export function vesselIn(row: Int32Array): Vessel | undefined {
  if (row[STATE_AT] === ABSENT) return undefined;
  const [spool, throttle, boost, leap, legs] = Array.from(row.subarray(SHARES_AT, VELOCITY_AT), (value) => value / VESSEL_WIRE.perShare) as [number, number, number, number, number];
  const [x, y, z, w] = row.subarray(TURN_AT, SHARES_AT) as unknown as Quaternion;
  return { frame: row[FRAME_AT]!, at: vesselPlaceIn(row), turn: unitTurn([x, y, z, w]), velocity: three(row, VELOCITY_AT, 1), spool, throttle, boost, leap, legs, isFlown: isFlownIn(row) };
}
