/** @central How the hands are held. A hand has a shape, how far each finger is folded at each of its three joints and how the thumb lies across the palm, and a palm that may be asked to face a way, which rolls the hand at the wrist and turns the forearm with it as the two forearm bones do. A held hand is drawn exactly where the body's joints put it, whatever the collarbone does to the arm above it. `pinches` says how far it has closed on something thin, which every body does with its own fingers. The joints themselves know nothing of this: they say where a hand is, and this says what it does there. */
import { add, cross, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { Side } from './anatomy.ts';
import { FIGURE_REST } from './figure-rig.ts';
import { FINGERS, HAND_REST, PHALANGES, type Finger, type HandRest } from './hand-rig.ts';

export type FingerFold = readonly [number, number, number];
export type HandShape = Readonly<Record<Finger, FingerFold>> & { readonly across: number };

export interface HandPose {
  readonly shape: HandShape;
  readonly palm: Vec3;
  readonly held: number;
  readonly pinches?: number;
}

export type HandsPose = Readonly<Record<Side, HandPose>>;

export const HAND_SHAPES = {
  open: { across: 0, thumb: [0, 0, 0], index: [0, 0, 0], middle: [0, 0, 0], ring: [0, 0, 0], pinky: [0, 0, 0] },
  easy: { across: 0.35, thumb: [0.08, 0.12, 0.15], index: [0.12, 0.2, 0.1], middle: [0.2, 0.28, 0.14], ring: [0.27, 0.34, 0.17], pinky: [0.33, 0.36, 0.18] },
  running: { across: 0.75, thumb: [0.2, 0.35, 0.4], index: [0.65, 0.95, 0.45], middle: [0.75, 1.05, 0.5], ring: [0.8, 1.1, 0.5], pinky: [0.85, 1.05, 0.5] },
  fist: { across: 0.95, thumb: [0.35, 0.6, 0.7], index: [1.35, 1.55, 0.9], middle: [1.4, 1.6, 0.9], ring: [1.4, 1.6, 0.9], pinky: [1.4, 1.55, 0.9] },
  paddling: { across: 0.1, thumb: [0.25, 0.1, 0.05], index: [0.06, 0.06, 0.03], middle: [0.05, 0.05, 0.03], ring: [0.06, 0.06, 0.03], pinky: [0.08, 0.08, 0.04] },
  leaning: { across: 0.15, thumb: [0, 0, 0], index: [-0.12, 0.12, 0.1], middle: [-0.14, 0.12, 0.1], ring: [-0.12, 0.12, 0.1], pinky: [-0.08, 0.12, 0.1] },
} as const satisfies Record<string, HandShape>;

type Range = readonly [least: number, most: number];

export const FINGER_RANGE = {
  finger: [[-0.35, 1.75], [0, 1.95], [0, 1.45]],
  thumb: [[-0.5, 0.95], [-0.15, 1.05], [-0.25, 1.45]],
  across: [-0.75, 1.4],
} as const satisfies { readonly finger: readonly Range[]; readonly thumb: readonly Range[]; readonly across: Range };

const kept = (angle: number, [least, most]: Range): number => Math.max(least, Math.min(most, angle));

const PALM_DOWN: Vec3 = [0, -1, 0];
const ALONG_ARM: Vec3 = [1, 0, 0];
const TOWARD_PINKY: Vec3 = [0, 0, -1];

export interface Rigid {
  readonly rotation: readonly number[];
  readonly translation: Vec3;
}

export function turnedBy(rotation: readonly number[], v: Vec3): Vec3 {
  return [
    rotation[0]! * v[0] + rotation[3]! * v[1] + rotation[6]! * v[2],
    rotation[1]! * v[0] + rotation[4]! * v[1] + rotation[7]! * v[2],
    rotation[2]! * v[0] + rotation[5]! * v[1] + rotation[8]! * v[2],
  ];
}

export const movedBy = ({ rotation, translation }: Rigid, point: Vec3): Vec3 => add(turnedBy(rotation, point), translation);

export function unmovedBy({ rotation, translation }: Rigid, point: Vec3): Vec3 {
  const off = sub(point, translation);
  const along = (column: number): number => rotation[column]! * off[0] + rotation[column + 1]! * off[1] + rotation[column + 2]! * off[2];
  return [along(0), along(3), along(6)];
}

function after(first: Rigid, then: Rigid): Rigid {
  const columns = [0, 1, 2].flatMap((column) => turnedBy(then.rotation, [first.rotation[column * 3]!, first.rotation[column * 3 + 1]!, first.rotation[column * 3 + 2]!]));
  return { rotation: columns, translation: movedBy(then, first.translation) };
}

function about(pivot: Vec3, axis: Vec3, angle: number): Rigid {
  const rotation = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).flatMap((column) => rotateAround(column, axis, angle));
  return { rotation, translation: sub(pivot, turnedBy(rotation, pivot)) };
}

function foldAxis(rest: HandRest, finger: Finger, phalanx: number): Vec3 {
  const toward = finger === 'thumb' ? normalize(add(TOWARD_PINKY, scale(PALM_DOWN, 0.35))) : PALM_DOWN;
  return normalize(cross(normalize(sub(rest[finger][phalanx + 1]!, rest[finger][phalanx]!)), toward));
}

const UNMOVED: Rigid = { rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1], translation: [0, 0, 0] };

export type FingerFolding = (finger: Finger, shape: HandShape) => readonly [Rigid, Rigid, Rigid];

export function createFingerFolding(rest: HandRest): FingerFolding {
  const axes = Object.fromEntries(FINGERS.map((finger) => [finger, PHALANGES.map((phalanx) => foldAxis(rest, finger, phalanx))])) as unknown as Readonly<Record<Finger, readonly Vec3[]>>;
  return (finger, shape) => {
    const ranges = finger === 'thumb' ? FINGER_RANGE.thumb : FINGER_RANGE.finger;
    let carried = finger === 'thumb' ? about(rest.thumb[0], ALONG_ARM, kept(shape.across, FINGER_RANGE.across)) : UNMOVED;
    return PHALANGES.map((phalanx) => {
      carried = after(about(rest[finger][phalanx]!, axes[finger][phalanx]!, kept(shape[finger][phalanx]!, ranges[phalanx]!)), carried);
      return carried;
    }) as unknown as readonly [Rigid, Rigid, Rigid];
  };
}

export const foldedFinger = createFingerFolding(HAND_REST);

export function mirrored({ rotation, translation }: Rigid): Rigid {
  const [a, b, c, d, e, f, g, h, i] = rotation as unknown as [number, number, number, number, number, number, number, number, number];
  return { rotation: [a, -b, -c, -d, e, f, -g, h, i], translation: [-translation[0], translation[1], translation[2]] };
}

export function fingersOf(hand: Rigid, shape: HandShape, side: Side, folded: FingerFolding): readonly Rigid[] {
  return FINGERS.flatMap((finger) => folded(finger, shape).map((bone) => after(side === 'R' ? bone : mirrored(bone), hand)));
}

export function palmOf(hand: readonly number[]): Vec3 {
  return turnedBy(hand, PALM_DOWN);
}

export function blendedShape(from: HandShape, to: HandShape, share: number): HandShape {
  const between = (a: number, b: number): number => a + (b - a) * share;
  const folds = FINGERS.map((finger) => [finger, PHALANGES.map((k) => between(from[finger][k]!, to[finger][k]!))]);
  return { ...Object.fromEntries(folds), across: between(from.across, to.across) } as HandShape;
}

export function exchangedShape(shape: HandShape, from: HandShape, to: HandShape, share: number): HandShape {
  const moved = (at: number, before: number, after: number): number => at + (after - before) * share;
  const folds = FINGERS.map((finger) => [finger, PHALANGES.map((k) => moved(shape[finger][k]!, from[finger][k]!, to[finger][k]!))]);
  return { ...Object.fromEntries(folds), across: moved(shape.across, from.across, to.across) } as HandShape;
}

export function blendedHand(from: HandPose, to: HandPose, share: number): HandPose {
  if (share <= 0) return from;
  if (share >= 1) return to;
  const facing = from.held <= 0 ? to.palm : to.held <= 0 ? from.palm : mix(from.palm, to.palm, share);
  const [before, after] = [from.pinches ?? 0, to.pinches ?? 0];
  return { shape: blendedShape(from.shape, to.shape, share), palm: normalize(facing), held: from.held + (to.held - from.held) * share, pinches: before + (after - before) * share };
}

export function blendedHands(from: HandsPose, to: HandsPose, share: number): HandsPose {
  return { L: blendedHand(from.L, to.L, share), R: blendedHand(from.R, to.R, share) };
}

export function openedHands(hands: HandsPose, share: number): HandsPose {
  const opened = (hand: HandPose): HandPose => ({ ...hand, shape: blendedShape(hand.shape, HAND_SHAPES.open, share) });
  return { L: opened(hands.L), R: opened(hands.R) };
}

export const heldLoose = (shape: HandShape): HandPose => ({ shape, palm: [0, 1, 0], held: 0 });
export const EASY_HANDS: HandsPose = { L: heldLoose(HAND_SHAPES.easy), R: heldLoose(HAND_SHAPES.easy) };
export const OPEN_HANDS: HandsPose = { L: heldLoose(HAND_SHAPES.open), R: heldLoose(HAND_SHAPES.open) };

export const WRIST_AT_REST: Vec3 = FIGURE_REST.wristR;
