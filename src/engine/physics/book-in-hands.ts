/** @central Where the magic book lies in the hands and where the hands lie on the book. It has one size, `size`, wherever it is: in the hands, at the hip, as a page on the ground and on the way between them. A shut book hangs from the hooked fingers of one hand, its spine down and its cover along the palm; an open one rests on both hands before the chest, each beneath its own cover with the thumb over the edge; and a page is pinched near its edge and followed along its own curve. IN_HANDS holds the places, on the book in shares of a page and before the body in metres. */
import { BOOK_GRIPS, handHolding, handSpace, type HandSpace } from '../body/book-grip.ts';
import type { Side } from '../body/anatomy.ts';
import type { HandLie } from '../body/arm-joints.ts';
import { WRIST_AT_REST } from '../body/hands.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { boxOf, type LayeredBody } from '../mappings/collision/index.ts';
import { placedBy, type Pose } from '../math/pose.ts';
import { turnToBasis } from '../math/quaternion.ts';
import { add, cross, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { BOOK } from '../world/cave/cave-book.ts';
import { type Curve, PAGE_BEND, pagePoint, restingAngle } from '../world/cave/page-bend.ts';

const DEGREE = Math.PI / 180;

export const IN_HANDS = {
  size: 0.38,
  reading: { high: -0.06, ahead: 0.37, tilt: 52 * DEGREE },
  hip: { at: [-0.14, -0.12, 0.02], leans: -4 * DEGREE, tilts: -20 * DEGREE, givesWay: 0.16 },
  supports: { up: 0.3 },
  pinches: { share: 0.96, up: 0.65, points: 52 * DEGREE, rolls: [42 * DEGREE, 70 * DEGREE], yields: 9 * DEGREE },
} as const;

export const CARRYING_SIDE: Side = 'L';
export const sideOfHalf = (half: number): Side => (half > 0 ? 'L' : 'R');
const HALF_BOARD = BOOK.page.wide / 2 + BOOK.overhang / 2 + BOOK.cover / 2;
export const SHUT_BOOK: LayeredBody = boxOf([0, 0, HALF_BOARD - BOOK.cover], [BOOK.thick + BOOK.cover, BOOK.page.tall / 2 + BOOK.overhang, HALF_BOARD]);
const HIGH_OPEN = BOOK.cover + PAGE_BEND.openAngle * BOOK.page.wide;
export const OPEN_BOOK: LayeredBody = boxOf([0, 0, HIGH_OPEN / 2 - BOOK.cover], [BOOK.thick + BOOK.page.wide + BOOK.overhang, BOOK.page.tall / 2 + BOOK.overhang, HIGH_OPEN / 2]);
export const thicknessOf = (size: number): number => 2 * (BOOK.thick + BOOK.cover) * size;

export interface Stance {
  readonly at: Vec3;
  readonly up: Vec3;
  readonly forward: Vec3;
}

export function readingPose({ at, up, forward }: Stance): Pose {
  const { high, ahead, tilt } = IN_HANDS.reading;
  const across = cross(forward, up);
  const rises = add(scale(up, Math.cos(tilt)), scale(forward, Math.sin(tilt)));
  return { at: add(at, add(scale(up, high), scale(forward, ahead))), turn: turnToBasis(across, rises, cross(across, rises)), size: IN_HANDS.size };
}

export function hipPose({ at, up, forward }: Stance, pushedOut = 0): Pose {
  const { at: [x, y, z], leans, tilts } = IN_HANDS.hip;
  const right = cross(up, forward);
  const rises = rotateAround(forward, right, leans);
  const outward = rotateAround(normalize(cross(rises, right)), rises, tilts);
  return { at: add(at, add(add(scale(right, x - pushedOut), scale(up, y)), scale(forward, z))), turn: turnToBasis(cross(rises, outward), rises, outward), size: IN_HANDS.size };
}

export function bookInHand(hand: HandLie, size: number, side: Side = CARRYING_SIDE): Pose {
  const { palmAt, spineAt } = BOOK_GRIPS.carries;
  const space: HandSpace = handSpace(hand, side);
  const rises = space.turned([0, 0, 1]);
  const outward = scale(hand.fingers, -1);
  const spine = space.toWorld(sub([spineAt - BOOK.cover * size, palmAt - thicknessOf(size) / 2, WRIST_AT_REST[2]], WRIST_AT_REST));
  return { at: spine, turn: turnToBasis(cross(rises, outward), rises, outward), size };
}

export function hookLie(book: Pose, hand: HandLie, side: Side = CARRYING_SIDE): HandLie {
  return { ...hand, wrist: add(hand.wrist, sub(book.at, bookInHand(hand, book.size, side).at)) };
}

const inWorld = (book: Pose, [x, y, z]: Vec3): Vec3 => rotateByQuaternion(book.turn, [x, y, z]);

export function supportLie(book: Pose, half: number, open: number): HandLie {
  const side = sideOfHalf(half);
  const angle = restingAngle(1, 0, open);
  const { turned, edgeAt } = BOOK_GRIPS.supports;
  const out = inWorld(book, [half * Math.cos(angle), 0, Math.sin(angle)]);
  const palm = inWorld(book, [-half * Math.sin(angle), 0, Math.cos(angle)]);
  const rises = inWorld(book, [0, 1, 0]);
  const fingers = add(scale(out, -Math.cos(turned)), scale(rises, Math.sin(turned)));
  const wide = BOOK.page.wide + BOOK.overhang;
  const edge = placedBy(book, [half * (BOOK.thick + Math.cos(angle) * wide + Math.sin(angle) * BOOK.cover), (IN_HANDS.supports.up - 0.5) * BOOK.page.tall, Math.sin(angle) * wide - Math.cos(angle) * BOOK.cover]);
  const space = handSpace({ wrist: [0, 0, 0], fingers, palm }, side);
  return { wrist: sub(edge, space.turned(sub(edgeAt, WRIST_AT_REST))), fingers, palm };
}

export interface Pinched {
  readonly at: Vec3;
  readonly lie: HandLie;
}

const rolledTo = (angle: number): number => {
  const { rolls: [least, most], yields } = IN_HANDS.pinches;
  const soft = (over: number): number => yields * Math.log(1 + Math.exp(over / yields));
  return least + soft(angle - least) - soft(angle - most);
};

export function pinchLie(book: Pose, curve: Curve, side: Side): Pinched {
  const { share, up, points } = IN_HANDS.pinches;
  const { out, high, angle } = pagePoint(curve, share);
  const half = side === CARRYING_SIDE ? 1 : -1;
  const at = placedBy(book, [out, (up - 0.5) * BOOK.page.tall, high]);
  const rolled = rolledTo(half > 0 ? angle : Math.PI - angle);
  const inward = inWorld(book, [-Math.cos(rolled) * half, 0, -Math.sin(rolled)]);
  const thumbward = inWorld(book, [-Math.sin(rolled) * half, 0, Math.cos(rolled)]);
  const pointed = add(scale(inward, Math.cos(points)), scale(inWorld(book, [0, 1, 0]), Math.sin(points)));
  return { at, lie: handHolding(at, thumbward, pointed, side) };
}

export const lieBetween = (from: HandLie, to: HandLie, share: number): HandLie => ({ wrist: mix(from.wrist, to.wrist, share), fingers: normalize(mix(from.fingers, to.fingers, share)), palm: normalize(mix(from.palm, to.palm, share)) });
