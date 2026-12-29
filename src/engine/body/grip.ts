/** @central Taking hold of a round bar. `gripAround` lays the bar across the roots of the fingers and folds every finger, joint by joint, until its flesh touches the bar, so a hand never sinks into what it holds and never floats off it. `handOnBar` then says where the wrist must be for a hand to hold a bar at a point, choosing how far round the bar the hand sits so that the wrist stays as straight as it can. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { sideSign, type Side } from './anatomy.ts';
import { FINGER_FLESH, FINGERS, HAND_REST, type Finger, type HandFlesh, type HandRest } from './hand-rig.ts';
import { createFingerFolding, foldedFinger, type FingerFolding, HAND_SHAPES, movedBy, WRIST_AT_REST, type HandShape } from './hands.ts';

export const GRIPPING = {
  barFromWrist: 0.119,
  palmUnder: 1.304,
  barAt: -0.012,
  slants: [0.1, 0.13, 1],
  mostFold: [1.75, 1.95, 1.4],
  thumbReach: { least: [0, -0.5, -0.1, -0.2], most: [1.4, 0.9, 1, 1.2] },
  thumbCares: { sinking: 60, touching: 6, opposing: 0.004, resting: 0.00004 },
  finest: 0.01,
  presses: 0.0015,
  thumbPresses: 0.001,
  samples: 5,
  settles: 4,
} as const;

export interface Grip {
  readonly shape: HandShape;
  readonly bar: Vec3;
  readonly along: Vec3;
}

function gapToBar(point: Vec3, { bar, along }: Pick<Grip, 'bar' | 'along'>): number {
  const away = sub(point, bar);
  return length(sub(away, scale(along, dot(away, along))));
}

export type GapTo = (point: Vec3) => number;

const gapToRound = (line: Pick<Grip, 'bar' | 'along'>, radius: number): GapTo => (point) => gapToBar(point, line) - radius;

export function fleshOver(finger: Finger, phalanx: number, shape: HandShape, gapTo: GapTo): number {
  const bone = foldedFinger(finger, shape)[phalanx]!;
  const [from, to] = [HAND_REST[finger][phalanx]!, HAND_REST[finger][phalanx + 1]!];
  let least = Infinity;
  for (let sample = 1; sample <= GRIPPING.samples; sample++) {
    const point = movedBy(bone, add(from, scale(sub(to, from), sample / GRIPPING.samples)));
    least = Math.min(least, gapTo(point));
  }
  return least - FINGER_FLESH[finger][phalanx]!;
}

export function foldedOnto(finger: Finger, start: HandShape, gapTo: GapTo): HandShape {
  let shape = start;
  for (const phalanx of [0, 1, 2] as const) {
    for (let fold = shape[finger][phalanx]; fold <= GRIPPING.mostFold[phalanx]; fold += GRIPPING.finest) {
      const folds = [...shape[finger]] as [number, number, number];
      folds[phalanx] = fold;
      const next = { ...shape, [finger]: folds };
      if (fleshOver(finger, phalanx, next, gapTo) < -GRIPPING.presses) break;
      shape = next;
    }
  }
  return shape;
}

export interface Fleshed {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly radius: number;
}

export interface FleshedHand {
  readonly rest: HandRest;
  readonly flesh: HandFlesh;
  readonly folded: FingerFolding;
}

export const fleshedHand = (rest: HandRest, flesh: HandFlesh): FleshedHand => ({ rest, flesh, folded: createFingerFolding(rest) });
const SKELETON_HAND: FleshedHand = { rest: HAND_REST, flesh: FINGER_FLESH, folded: foldedFinger };

export function fleshed(finger: Finger, shape: HandShape, { rest, flesh, folded }: FleshedHand = SKELETON_HAND): readonly Fleshed[] {
  return folded(finger, shape).map((bone, phalanx) => ({ from: movedBy(bone, rest[finger][phalanx]!), to: movedBy(bone, rest[finger][phalanx + 1]!), radius: flesh[finger][phalanx]! }));
}

function segmentsApart(a: Fleshed, b: Fleshed): number {
  let least = Infinity;
  for (let i = 0; i <= GRIPPING.samples; i++) {
    const point = add(a.from, scale(sub(a.to, a.from), i / GRIPPING.samples));
    const run = sub(b.to, b.from);
    const share = Math.max(0, Math.min(1, dot(sub(point, b.from), run) / dot(run, run)));
    least = Math.min(least, length(sub(point, add(b.from, scale(run, share)))));
  }
  return least - a.radius - b.radius;
}

export type ThumbLie = readonly [across: number, root: number, middle: number, tip: number];
const withThumb = (shape: HandShape, [across, root, middle, tip]: ThumbLie): HandShape => ({ ...shape, across, thumb: [root, middle, tip] });

function thumbUnease(held: HandShape, lie: ThumbLie, bar: Pick<Grip, 'bar' | 'along'>, radius: number, others: readonly Fleshed[]): number {
  const [, middle, tip] = fleshed('thumb', held) as readonly [Fleshed, Fleshed, Fleshed];
  const gaps = [0, 1, 2].map((phalanx) => fleshOver('thumb', phalanx, held, gapToRound(bar, radius)));
  const sunk = gaps.reduce((sum, gap) => sum + Math.max(0, -gap - GRIPPING.thumbPresses) ** 2, 0);
  const bumped = [middle, tip].reduce((sum, part) => sum + others.reduce((each, other) => each + Math.max(0, -segmentsApart(part, other)) ** 2, 0), 0);
  const under = normalize(sub(tip.to, bar.bar));
  const { sinking, touching, opposing, resting } = GRIPPING.thumbCares;
  return sinking * (sunk + bumped) + touching * (Math.max(0, gaps[2]!) ** 2 + 0.3 * Math.max(0, gaps[1]!) ** 2) + opposing * Math.max(0, 0.75 + under[1]) ** 2 + resting * (lie[1] ** 2 + lie[2] ** 2 + lie[3] ** 2);
}

export function thumbAtEase(shape: HandShape, uneaseOf: (held: HandShape, lie: ThumbLie) => number): HandShape {
  const { least, most } = GRIPPING.thumbReach;
  const weigh = (lie: ThumbLie): number => uneaseOf(withThumb(shape, lie), lie);
  let best: ThumbLie = [0.9, 0.2, 0.3, 0.3];
  let lowest = weigh(best);
  for (const across of [0.4, 0.8, 1.2]) for (const root of [-0.3, 0.1, 0.5]) for (const middle of [0.1, 0.6]) {
    const lie: ThumbLie = [across, root, middle, 0.4];
    const unease = weigh(lie);
    if (unease < lowest) [best, lowest] = [lie, unease];
  }
  for (let stride = 0.2; stride > GRIPPING.finest / 2; stride *= 0.7) {
    for (const angle of [0, 1, 2, 3, 0, 1, 2, 3]) for (const way of [1, -1]) {
      const lie = best.map((value, index) => (index === angle ? Math.max(least[index]!, Math.min(most[index]!, value + way * stride)) : value)) as unknown as ThumbLie;
      const unease = weigh(lie);
      if (unease < lowest) [best, lowest] = [lie, unease];
    }
  }
  return withThumb(shape, best);
}

function thumbClosed(shape: HandShape, bar: Pick<Grip, 'bar' | 'along'>, radius: number): HandShape {
  const others = (['index', 'middle'] as const).flatMap((finger) => fleshed(finger, shape));
  return thumbAtEase(shape, (held, lie) => thumbUnease(held, lie, bar, radius, others));
}

const known = new Map<number, Grip>();

export function gripAround(radius: number): Grip {
  const before = known.get(radius);
  if (before) return before;
  const bar: Vec3 = [WRIST_AT_REST[0] + GRIPPING.barFromWrist, GRIPPING.palmUnder - radius, GRIPPING.barAt];
  const along = normalize(GRIPPING.slants);
  const line = { bar, along };
  const fingers = FINGERS.filter((finger) => finger !== 'thumb').reduce<HandShape>((shape, finger) => foldedOnto(finger, shape, gapToRound(line, radius)), HAND_SHAPES.open);
  const shape = thumbClosed(fingers, line, radius);
  const grip = { shape, ...line };
  known.set(radius, grip);
  return grip;
}

const ALONG_HAND: Vec3 = [1, 0, 0];
const PALM_DOWN: Vec3 = [0, -1, 0];

export interface HandOnBar {
  readonly wrist: Vec3;
  readonly hand: Vec3;
  readonly palm: Vec3;
}

export interface BarToHold {
  readonly at: Vec3;
  readonly thumbward: Vec3;
  readonly radius: number;
}

function placedOnBar({ at, thumbward }: BarToHold, grip: Grip, side: Side, fingersward: Vec3): HandOnBar {
  const flatRest = normalize(sub(ALONG_HAND, scale(grip.along, dot(ALONG_HAND, grip.along))));
  const backRest = cross(grip.along, flatRest);
  const flat = normalize(sub(fingersward, scale(thumbward, dot(fingersward, thumbward))));
  const back = scale(cross(thumbward, flat), sideSign(side));
  const carried = (v: Vec3): Vec3 => add(add(scale(thumbward, dot(v, grip.along)), scale(flat, dot(v, flatRest))), scale(back, dot(v, backRest)));
  return { wrist: sub(at, carried(sub(grip.bar, WRIST_AT_REST))), hand: carried(ALONG_HAND), palm: carried(PALM_DOWN) };
}

export function handOnBar(bar: BarToHold, side: Side, wristwardOf: (wrist: Vec3) => Vec3, first: Vec3): HandOnBar {
  const grip = gripAround(bar.radius);
  let placed = placedOnBar(bar, grip, side, first);
  for (let settling = 0; settling < GRIPPING.settles; settling++) {
    placed = placedOnBar(bar, grip, side, wristwardOf(placed.wrist));
  }
  return placed;
}
