/** @central How a hand holds a book and a page. Measured on the resting right hand, palm down: `CARRYING` hooks the fingers under the spine of a shut book that lies against the palm, `SUPPORTING` lays them beneath one open cover with the thumb over its edge, and `PINCHING` presses the thumb on the side of the bent index with one page between them, as one holds a card. `pinchOf` finds that pinch for any hand by its own bones and flesh. Every finger folds until its flesh meets the book, so none sinks in and none floats. BOOK_GRIPS holds the measures. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { sideSign, type Side } from './anatomy.ts';
import { BODIES, type Physique } from './bodies.ts';
import type { HandLie } from './arm-joints.ts';
import { fleshed, fleshedHand, fleshOver, foldedOnto, type GapTo, thumbAtEase } from './grip.ts';
import type { Finger } from './hand-rig.ts';
import { HAND_SHAPES, WRIST_AT_REST, type HandShape } from './hands.ts';

export const BOOK_GRIPS = {
  carries: { palmAt: 1.292, spineAt: 0.728 },
  supports: { palmAt: 1.304, turned: 1.15, edgeAt: [0.7, 1.304, 0.034] },
  pinches: { index: [[1, 0.6, 0.3], [0.8, 1, 0.3]], middle: [1.1, 0.8, 0.4], ring: [1.2, 0.9, 0.45], pinky: [1.25, 0.9, 0.45], holds: 0.0012 },
  thumbCares: { sinking: 60, touching: 6, resting: 0.0004, faces: 0.0006 },
} as const;

export interface HandSpace {
  readonly toWorld: (offset: Vec3) => Vec3;
  readonly turned: (direction: Vec3) => Vec3;
}

export function handSpace({ wrist, fingers, palm }: HandLie, side: Side): HandSpace {
  const back = scale(palm, -1);
  const thumb = scale(cross(fingers, back), sideSign(side));
  const turned = ([x, y, z]: Vec3): Vec3 => add(add(scale(fingers, x), scale(back, y)), scale(thumb, z));
  return { turned, toWorld: (offset) => add(wrist, turned(offset)) };
}

const FOLDING = ['index', 'middle', 'ring', 'pinky'] as const;

const boxGap = (...insides: readonly number[]): number => {
  const outside = insides.map((inside) => Math.max(0, inside));
  const deepest = Math.max(...insides);
  return deepest <= 0 ? deepest : length(outside as unknown as Vec3);
};

function heldFlat(gapTo: GapTo, beyond: Vec3): HandShape {
  const folded = FOLDING.reduce<HandShape>((shape, finger) => foldedOnto(finger, shape, gapTo), HAND_SHAPES.open);
  const { sinking, touching, resting, faces } = BOOK_GRIPS.thumbCares;
  return thumbAtEase(folded, (held, lie) => {
    const gaps = [0, 1, 2].map((phalanx) => fleshOver('thumb', phalanx, held, gapTo));
    const tip = fleshed('thumb', held)[2]!.to;
    const sunk = gaps.reduce((sum, gap) => sum + Math.min(0, gap) ** 2, 0);
    return sinking * sunk + touching * Math.max(0, gaps[2]!) ** 2 + resting * lie.slice(1).reduce((sum, turn) => sum + turn ** 2, 0) - faces * dot(sub(tip, WRIST_AT_REST), beyond) * 10;
  });
}

const known = new Map<string, HandShape>();
const once = (name: string, thick: number, make: () => HandShape): HandShape => {
  const key = `${name} ${thick}`;
  const shape = known.get(key) ?? make();
  known.set(key, shape);
  return shape;
};

export const carryingShape = (thick: number): HandShape => once('carrying', thick, () => {
  const { palmAt, spineAt } = BOOK_GRIPS.carries;
  return heldFlat(([x, y]) => boxGap(x - spineAt, y - palmAt, palmAt - thick - y), [0, 0, 1]);
});

const edgeward = (): Vec3 => [-Math.cos(BOOK_GRIPS.supports.turned), 0, Math.sin(BOOK_GRIPS.supports.turned)];
const edgeOf = (): number => dot(BOOK_GRIPS.supports.edgeAt, edgeward());

export const supportingShape = (thick: number): HandShape => once('supporting', thick, () => {
  const { palmAt } = BOOK_GRIPS.supports;
  return heldFlat((point) => boxGap(dot(point, edgeward()) - edgeOf(), point[1] - palmAt, palmAt - thick - point[1]), scale(edgeward(), -1));
});

export interface Pinch {
  readonly shape: HandShape;
  readonly at: Vec3;
  readonly thumbward: Vec3;
}

type Pincher = Pick<Physique, 'rest' | 'hands' | 'flesh'>;

function pinching({ rest, hands, flesh }: Pincher): Pinch {
  const { index: folds, holds, ...others } = BOOK_GRIPS.pinches;
  const hand = fleshedHand(hands, flesh);
  const tipOf = (finger: Finger, shape: HandShape): Vec3 => fleshed(finger, shape, hand)[2]!.to;
  const pinches = folds.map((index) => {
    const folded: HandShape = { ...HAND_SHAPES.open, ...others, index };
    const under = tipOf('index', folded);
    const onTop = add(under, [0, 0, flesh.index[2] + flesh.thumb[2] + holds]);
    const missedBy = (held: HandShape): number => length(sub(tipOf('thumb', held), onTop));
    const shape = thumbAtEase(folded, (held, lie) => missedBy(held) ** 2 + 1e-7 * lie.reduce((sum, turn) => sum + turn ** 2, 0));
    return { shape, under, missed: missedBy(shape) };
  });
  const { shape, under } = pinches.reduce((best, next) => (next.missed < best.missed ? next : best));
  const thumbward = normalize(sub(tipOf('thumb', shape), under));
  return { shape, at: sub(add(under, scale(thumbward, flesh.index[2] + holds / 2)), rest.wristR), thumbward };
}

const pinches = new WeakMap<Pincher['hands'], Pinch>();

export function pinchOf(body: Pincher): Pinch {
  const pinch = pinches.get(body.hands) ?? pinching(body);
  pinches.set(body.hands, pinch);
  return pinch;
}

export const PINCHING = (): Pinch => pinchOf(BODIES.male);

export function handHolding(at: Vec3, thumbward: Vec3, pointing: Vec3, side: Side): HandLie {
  const pinch = PINCHING();
  const levelled = (v: Vec3, normal: Vec3): Vec3 => normalize(sub(v, scale(normal, dot(v, normal))));
  const [ahead, aheadRest] = [levelled(pointing, thumbward), levelled([1, 0, 0], pinch.thumbward)];
  const [across, acrossRest] = [scale(cross(thumbward, ahead), sideSign(side)), cross(pinch.thumbward, aheadRest)];
  const carried = (v: Vec3): Vec3 => add(add(scale(thumbward, dot(v, pinch.thumbward)), scale(ahead, dot(v, aheadRest))), scale(across, dot(v, acrossRest)));
  return { wrist: sub(at, carried(pinch.at)), fingers: carried([1, 0, 0]), palm: carried([0, -1, 0]) };
}
