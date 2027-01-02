/** @central One person as a row of whole numbers: the finished pose, the hands and the body worn, so whoever receives it has only to draw. Places are whole millimetres, joints are kept as offsets from the pelvis, and shares are thousandths, so a small move is a small number and packs into few bits. What comes in was sent by a stranger, so `personIn` answers nothing at all for a row that no body could be. */
import { type BodyPose, type Joint, JOINTS } from '../body/anatomy.ts';
import { BODY_NAMES, type BodyName } from '../body/bodies.ts';
import type { Outfit } from '../body/garments.ts';
import { FINGERS, PHALANGES } from '../body/hand-rig.ts';
import type { FingerFold, HandPose, HandShape, HandsPose } from '../body/hands.ts';
import { add, length, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { SharedBoard } from './belongings-wire.ts';
import { isFlownIn, isFrame, isVessel, type Vessel, VESSEL_FIELDS, vesselIn, vesselPlaceIn, vesselRow } from './vessel-wire.ts';

export interface Person {
  readonly isShown: boolean;
  readonly isAfoot: boolean;
  readonly body: BodyName;
  readonly pose: BodyPose;
  readonly hands: HandsPose;
  readonly forward: Vec3;
  readonly headTurn: number;
  readonly chestSwell: number;
  readonly frame: number;
  readonly vessel?: Vessel | undefined;
  readonly board?: SharedBoard | undefined;
  readonly burning?: number;
  readonly colour?: number;
  readonly outfit?: Outfit;
  readonly seat?: number;
}

export interface Told {
  readonly seconds: number;
  readonly person: Person;
}

export const PERSON_WIRE = { perMetre: 1000, perShare: 1000, perSecond: 1000, farthest: 1e6, reach: 16, mostShare: 4, leastFacing: 0.5 } as const;

const AWAY_FROM_PELVIS = JOINTS.filter((joint): joint is Exclude<Joint, 'pelvis'> => joint !== 'pelvis');
const HAND_NUMBERS = FINGERS.length * PHALANGES.length + 6;
const OFFSETS_AT = 3;
const FORWARD_AT = OFFSETS_AT + AWAY_FROM_PELVIS.length * 3;
const SECONDS_AT = FORWARD_AT + 3;
const HEAD_TURN_AT = SECONDS_AT + 1;
const CHEST_AT = HEAD_TURN_AT + 1;
const HANDS_AT = CHEST_AT + 1;
const LOOK_AT = HANDS_AT + 2 * HAND_NUMBERS;
const FRAME_AT = LOOK_AT + 1;
const VESSEL_AT = FRAME_AT + 1;
export const PERSON_FIELDS = VESSEL_AT + VESSEL_FIELDS;

const SHOWN_BIT = 1;
const AFOOT_BIT = 2;
const BODY_FROM = 4;

const within = (most: number, value: number): number => Math.max(-most, Math.min(most, value));
const metresFrom = (row: Int32Array, at: number): Vec3 => scale([row[at]!, row[at + 1]!, row[at + 2]!], 1 / PERSON_WIRE.perMetre);
const numbersOf = ({ shape, palm, held, pinches = 0 }: HandPose): readonly number[] => [...FINGERS.flatMap((finger) => shape[finger]), shape.across, ...palm, held, pinches];

function handFrom(numbers: readonly number[]): HandPose {
  const folds = FINGERS.map((finger, index) => [finger, numbers.slice(index * PHALANGES.length, (index + 1) * PHALANGES.length) as unknown as FingerFold]);
  const [across, x, y, z, held, pinches] = numbers.slice(FINGERS.length * PHALANGES.length) as [number, number, number, number, number, number];
  return { shape: { ...Object.fromEntries(folds), across } as HandShape, palm: [x, y, z], held, pinches };
}

export function rowOf({ seconds, person }: Told): Int32Array {
  const { pose, hands, forward, headTurn, chestSwell, isShown, isAfoot, body, frame, vessel } = person;
  const { perMetre, perShare, perSecond, farthest, reach, mostShare } = PERSON_WIRE;
  const shares = (values: readonly number[]): readonly number[] => values.map((value) => within(mostShare, value) * perShare);
  const look = Number(isShown) * SHOWN_BIT + Number(isAfoot) * AFOOT_BIT + BODY_NAMES.indexOf(body) * BODY_FROM;
  return Int32Array.from([
    ...pose.pelvis.map((value) => within(farthest, value) * perMetre),
    ...AWAY_FROM_PELVIS.flatMap((joint) => sub(pose[joint], pose.pelvis)).map((value) => within(reach, value) * perMetre),
    ...shares(forward),
    seconds * perSecond,
    ...shares([headTurn, chestSwell, ...numbersOf(hands.L), ...numbersOf(hands.R)]),
    look,
    frame,
    ...vesselRow(vessel),
  ], Math.round);
}

export const placeIn = (row: Int32Array): Vec3 => metresFrom(row, 0);
export const forwardIn = (row: Int32Array): Vec3 => scale([row[FORWARD_AT]!, row[FORWARD_AT + 1]!, row[FORWARD_AT + 2]!], 1 / PERSON_WIRE.perShare);
export const secondsIn = (row: Int32Array): number => row[SECONDS_AT]! / PERSON_WIRE.perSecond;
export const frameIn = (row: Int32Array): number => row[FRAME_AT]!;
const vesselPart = (row: Int32Array): Int32Array => row.subarray(VESSEL_AT, VESSEL_AT + VESSEL_FIELDS);
export const isPilotIn = (row: Int32Array): boolean => isFlownIn(vesselPart(row));
export const farPlaceIn = (row: Int32Array): Vec3 => (isPilotIn(row) ? vesselPlaceIn(vesselPart(row)) : placeIn(row));
export const isAfootIn = (row: Int32Array): boolean => (row[LOOK_AT]! & AFOOT_BIT) !== 0;

export function isPerson(row: Int32Array): boolean {
  const { perMetre, perShare, farthest, reach, mostShare, leastFacing } = PERSON_WIRE;
  const isWithin = (from: number, to: number, most: number): boolean => row.subarray(from, to).every((value) => Math.abs(value) <= most);
  return row.length === PERSON_FIELDS
    && isFrame(frameIn(row))
    && isVessel(vesselPart(row))
    && BODY_NAMES[Math.floor(row[LOOK_AT]! / BODY_FROM)] !== undefined
    && isWithin(0, OFFSETS_AT, farthest * perMetre)
    && isWithin(OFFSETS_AT, FORWARD_AT, reach * perMetre)
    && isWithin(FORWARD_AT, SECONDS_AT, mostShare * perShare)
    && isWithin(HEAD_TURN_AT, LOOK_AT, mostShare * perShare)
    && length(forwardIn(row)) >= leastFacing;
}

export function personIn(row: Int32Array): Told | undefined {
  if (!isPerson(row)) return undefined;
  const pelvis = placeIn(row);
  const joints = AWAY_FROM_PELVIS.map((joint, index) => [joint, add(pelvis, metresFrom(row, OFFSETS_AT + index * 3))]);
  const shares = (from: number, count: number): readonly number[] => Array.from(row.subarray(from, from + count), (value) => value / PERSON_WIRE.perShare);
  const [headTurn, chestSwell] = shares(HEAD_TURN_AT, 2) as [number, number];
  const look = row[LOOK_AT]!;
  return {
    seconds: secondsIn(row),
    person: {
      isShown: (look & SHOWN_BIT) !== 0,
      isAfoot: isAfootIn(row),
      body: BODY_NAMES[Math.floor(look / BODY_FROM)]!,
      pose: { ...Object.fromEntries(joints), pelvis } as unknown as BodyPose,
      hands: { L: handFrom(shares(HANDS_AT, HAND_NUMBERS)), R: handFrom(shares(HANDS_AT + HAND_NUMBERS, HAND_NUMBERS)) },
      forward: forwardIn(row),
      headTurn,
      chestSwell,
      frame: frameIn(row),
      vessel: vesselIn(vesselPart(row)),
    },
  };
}
