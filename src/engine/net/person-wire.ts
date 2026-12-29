/** @central One person as a packet of bytes: the finished pose, the hands and the body worn, so whoever receives it has only to draw. Joints are kept as offsets from the pelvis, half a millimetre fine. The seat says who speaks, and only the relay writes it. What comes in was sent by a stranger, so `readWord` answers nothing at all for a packet that is not whole or stands nowhere. */
import { type BodyPose, type Joint, JOINTS } from '../body/anatomy.ts';
import { BODY_NAMES, type BodyName } from '../body/bodies.ts';
import { FINGERS, PHALANGES } from '../body/hand-rig.ts';
import type { FingerFold, HandPose, HandShape, HandsPose } from '../body/hands.ts';
import { add, sub, type Vec3 } from '../math/vec3.ts';

export interface Person {
  readonly isShown: boolean;
  readonly body: BodyName;
  readonly pose: BodyPose;
  readonly hands: HandsPose;
  readonly forward: Vec3;
  readonly headTurn: number;
  readonly chestSwell: number;
}

export interface Word {
  readonly seat: number;
  readonly seconds: number;
  readonly person: Person;
}

export const PERSON_WIRE = { version: 1, perMetre: 2000, perShare: 10_000, farthest: 1e6, latest: 1e9 } as const;

const SEAT_AT = 1;
const PELVIS_AT = 12;
const MOST_SHORT = 32_767;
const AWAY_FROM_PELVIS = JOINTS.filter((joint): joint is Exclude<Joint, 'pelvis'> => joint !== 'pelvis');
const HAND_NUMBERS = FINGERS.length * PHALANGES.length + 6;
const HEAD_BYTES = 4 + 4 * 8;
const SHORTS = AWAY_FROM_PELVIS.length * 3 + 2 * HAND_NUMBERS + 3 + 2;
export const WORD_BYTES = HEAD_BYTES + SHORTS * 2;

const numbersOf = ({ shape, palm, held, pinches = 0 }: HandPose): readonly number[] => [...FINGERS.flatMap((finger) => shape[finger]), shape.across, ...palm, held, pinches];

function handFrom(numbers: readonly number[]): HandPose {
  const folds = FINGERS.map((finger, index) => [finger, numbers.slice(index * PHALANGES.length, (index + 1) * PHALANGES.length) as unknown as FingerFold]);
  const [across, x, y, z, held, pinches] = numbers.slice(FINGERS.length * PHALANGES.length) as [number, number, number, number, number, number];
  return { shape: { ...Object.fromEntries(folds), across } as HandShape, palm: [x, y, z], held, pinches };
}

export function writeWord({ seat, seconds, person }: Word): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(WORD_BYTES);
  const view = new DataView(bytes.buffer);
  const { pose, hands, forward, headTurn, chestSwell, isShown, body } = person;
  bytes.set([PERSON_WIRE.version, seat, Number(isShown), BODY_NAMES.indexOf(body)]);
  [seconds, ...pose.pelvis].forEach((value, index) => view.setFloat64(4 + index * 8, value));
  const metres = AWAY_FROM_PELVIS.flatMap((joint) => sub(pose[joint], pose.pelvis)).map((value) => value * PERSON_WIRE.perMetre);
  const shares = [...numbersOf(hands.L), ...numbersOf(hands.R), ...forward, headTurn, chestSwell].map((value) => value * PERSON_WIRE.perShare);
  [...metres, ...shares].forEach((value, index) => view.setInt16(HEAD_BYTES + index * 2, Math.max(-MOST_SHORT, Math.min(MOST_SHORT, Math.round(value)))));
  return bytes;
}

export const isWordShaped = (bytes: Uint8Array): boolean => bytes.byteLength === WORD_BYTES && bytes[0] === PERSON_WIRE.version;

export const placeIn = (word: Uint8Array): Vec3 => {
  const view = new DataView(word.buffer, word.byteOffset, word.byteLength);
  return [view.getFloat64(PELVIS_AT), view.getFloat64(PELVIS_AT + 8), view.getFloat64(PELVIS_AT + 16)];
};

export function readWord(bytes: Uint8Array): Word | undefined {
  if (!isWordShaped(bytes)) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const [seconds, ...pelvis] = Array.from({ length: 4 }, (_, index) => view.getFloat64(4 + index * 8)) as [number, number, number, number];
  const body = BODY_NAMES[bytes[3]!];
  const isSomewhere = Math.hypot(...pelvis) < PERSON_WIRE.farthest;
  if (!body || !isSomewhere || !(Math.abs(seconds) < PERSON_WIRE.latest)) return undefined;
  const shorts = Array.from({ length: SHORTS }, (_, index) => view.getInt16(HEAD_BYTES + index * 2));
  const metres = shorts.slice(0, AWAY_FROM_PELVIS.length * 3).map((value) => value / PERSON_WIRE.perMetre);
  const shares = shorts.slice(metres.length).map((value) => value / PERSON_WIRE.perShare);
  const joints = AWAY_FROM_PELVIS.map((joint, index) => [joint, add(pelvis, metres.slice(index * 3, index * 3 + 3) as unknown as Vec3)]);
  const [x, y, z, headTurn, chestSwell] = shares.slice(2 * HAND_NUMBERS) as [number, number, number, number, number];
  return {
    seat: bytes[SEAT_AT]!,
    seconds,
    person: {
      isShown: bytes[2] === 1,
      body,
      pose: { ...Object.fromEntries(joints), pelvis } as unknown as BodyPose,
      hands: { L: handFrom(shares.slice(0, HAND_NUMBERS)), R: handFrom(shares.slice(HAND_NUMBERS, 2 * HAND_NUMBERS)) },
      forward: [x, y, z],
      headTurn,
      chestSwell,
    },
  };
}

export function seatedAt(bytes: Uint8Array, seat: number): Uint8Array<ArrayBuffer> {
  const passed = new Uint8Array(bytes);
  passed[SEAT_AT] = seat;
  return passed;
}
