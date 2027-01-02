/** @central The page of the magic book that is being turned, as real paper. It is a thin sheet sewn in at the spine: the pads of thumb and index hold it where they truly are and in the plane they truly make, every finger, the palm and the arm push it from their own side, its own weight bends the rest, and the pages under it bear it. Before the fingers have closed it lies as its book does, and once they have let go it falls and comes to lie exactly so again. `bends` is how far each of its points is from the plain curve of page-bend.ts, which is all the picture needs. PAGE_PAPER holds what the paper is like, in metres; `armRoom` leaves room for the arm of every body, as each has its elbow elsewhere. */
import { handSpace, PINCHING } from '../body/book-grip.ts';
import type { Side } from '../body/anatomy.ts';
import { fleshed } from '../body/grip.ts';
import { FINGERS } from '../body/hand-rig.ts';
import { WRIST_AT_REST } from '../body/hands.ts';
import type { Reached } from '../anim/reaching.ts';
import { GRAVITY } from '../gravity/pull.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { foundIn, type Pose } from '../math/pose.ts';
import { undone } from '../math/quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { BOOK } from '../world/cave/cave-book.ts';
import { CURVE_FLOATS, type Curve, type Leaf, leavesBent, PAGE_KNOTS, pagePoint } from '../world/cave/page-bend.ts';
import { PAPER_NET } from '../world/cave/page-net.ts';
import { IN_HANDS } from './book-in-hands.ts';
import { leafOf, PAGE_TURNING, type PageTurn, turningHand } from './page-turning.ts';
import { createSheet, type Hold, type RoundThing, type Sheet, type SheetState } from './thin-sheet.ts';

export const PAGE_PAPER = {
  droops: 0.075,
  creased: 4,
  shears: 2e-7,
  air: 9,
  calms: 2,
  pad: 0.013,
  slips: 0.7,
  palm: { from: 0.02, to: 0.1, radius: 0.026 },
  armRoom: 0.058,
  armLeaves: [0.74, 0.86],
  liesFirm: 900,
  comesDown: 900,
  comes: [0.72, 1],
} as const;

const { columns, rows } = PAPER_NET;
const inBook = (metres: number): number => metres / IN_HANDS.size;

let sewn: Sheet | undefined;
const paper = (): Sheet => (sewn ??= createSheet({ columns, rows, wide: BOOK.page.wide, tall: BOOK.page.tall, droops: inBook(PAGE_PAPER.droops), creased: PAGE_PAPER.creased, shears: PAGE_PAPER.shears, air: PAGE_PAPER.air * IN_HANDS.size, calms: PAGE_PAPER.calms }, lyingAlong({ flown: 0, edge: 'leads' }), inBook(GRAVITY)));

function lyingAlong(leaf: Leaf): Float64Array {
  const curve = leavesBent([leaf], 1)[0]!;
  const across = Array.from({ length: columns + 1 }, (_, column) => pagePoint(curve, column / columns));
  const at = new Float64Array((columns + 1) * (rows + 1) * 3);
  for (let row = 0; row <= rows; row++) across.forEach(({ out, high }, column) => at.set([out, (row / rows - 0.5) * BOOK.page.tall, high], (row * (columns + 1) + column) * 3));
  return at;
}

let bearing: Curve | undefined;
function heightOfPages(x: number): number {
  bearing ??= leavesBent([{ flown: 0, edge: 'leads' }], 1)[0]!;
  const out = Math.abs(x);
  const knot = PAGE_KNOTS.findIndex((_, each) => bearing![each * CURVE_FLOATS]! >= out);
  if (knot === 0) return bearing[1]!;
  if (knot < 0) return bearing[(PAGE_KNOTS.length - 1) * CURVE_FLOATS + 1]!;
  const [from, to] = [(knot - 1) * CURVE_FLOATS, knot * CURVE_FLOATS];
  const share = (out - bearing[from]!) / (bearing[to]! - bearing[from]!);
  return bearing[from + 1]! + (bearing[to + 1]! - bearing[from + 1]!) * share;
}

export interface TurningScene {
  readonly turn: PageTurn;
  readonly book: Pose;
  readonly up: Vec3;
  readonly body: Reached;
  readonly side: Side;
}

interface HoldingHand {
  readonly holds: readonly Hold[];
  readonly things: readonly RoundThing[];
}

export function pinchedIn({ book, body: { pose, hands }, side }: Pick<TurningScene, 'book' | 'body' | 'side'>): { readonly at: Vec3; readonly thumbward: Vec3; readonly fingerward: Vec3 } {
  const [wrist, hand] = [pose[`wrist${side}`], pose[`hand${side}`]];
  const space = handSpace({ wrist, fingers: normalize(sub(hand, wrist)), palm: hands[side].palm }, side);
  const { at, thumbward } = PINCHING();
  const intoBook = (direction: Vec3): Vec3 => normalize(rotateByQuaternion(undone(book.turn), space.turned(direction)));
  return { at: foundIn(book, space.toWorld(at)), thumbward: intoBook(thumbward), fingerward: intoBook(normalize(tangentPart([1, 0, 0], thumbward))) };
}

function handOn(scene: TurningScene): HoldingHand {
  const { turn, book, body: { pose, hands }, side } = scene;
  const { palm, armRoom, armLeaves, pad, slips } = PAGE_PAPER;
  const { pinched } = turningHand(turn);
  const armStays = turn.spent < armLeaves[0] ? Math.max(0, 2 * smoothstep(...PAGE_TURNING.pinches, turn.spent) - 1) : 1 - smoothstep(...armLeaves, turn.spent);
  if (pinched <= 0 && armStays <= 0) return { holds: [], things: [] };
  const { at, thumbward, fingerward } = pinchedIn(scene);
  const { share, up, points } = IN_HANDS.pinches;
  const acrossFingers = cross(fingerward, scale(thumbward, turn.way));
  const [along, upThePage] = [sub(scale(acrossFingers, Math.sin(points)), scale(fingerward, Math.cos(points))), add(scale(fingerward, Math.sin(points)), scale(acrossFingers, Math.cos(points)))];
  const hold: Hold = { at, along, up: upThePage, column: share * columns, row: up * rows, within: inBook(pad), share: pinched, slips };
  const wrist = pose[`wrist${side}`];
  const space = handSpace({ wrist, fingers: normalize(sub(pose[`hand${side}`], wrist)), palm: hands[side].palm }, side);
  const firm = Math.max(0, 2 * pinched - 1);
  const round = (from: Vec3, to: Vec3, radius: number, way: number): RoundThing => ({ from: foundIn(book, from), to: foundIn(book, to), radius: inBook(radius), toSheet: scale(thumbward, way) });
  const ofHand = (point: Vec3): Vec3 => space.toWorld(sub(point, WRIST_AT_REST));
  const fingers = FINGERS.flatMap((finger) => fleshed(finger, hands[side].shape).map(({ from, to, radius }) => round(ofHand(from), ofHand(to), radius * firm, finger === 'thumb' ? -1 : 1)));
  return { holds: pinched > 0 ? [hold] : [], things: [...fingers, round(space.toWorld([palm.from, 0, 0]), space.toWorld([palm.to, 0, 0]), palm.radius * firm, 1), round(pose[`elbow${side}`], wrist, armRoom * armStays, 1), round(pose[`shoulder${side}`], pose[`elbow${side}`], armRoom * armStays, 1)] };
}

function ledBack({ spent }: PageTurn): number {
  const { liesFirm, comesDown, comes: [from, to] } = PAGE_PAPER;
  return liesFirm * (1 - smoothstep(...PAGE_TURNING.pinches, spent)) + comesDown * smoothstep(from, to, spent) ** 3;
}

export const startedPaper = (turn: PageTurn): SheetState => paper().laid(lyingAlong(leafOf(turn)));

export function steppedPaper(state: SheetState, scene: TurningScene, seconds: number): SheetState {
  const { turn, book, up } = scene;
  const gravity = scale(rotateByQuaternion(undone(book.turn), up), -inBook(GRAVITY));
  return paper().step(state, { gravity, ...handOn(scene), floorAt: heightOfPages, guide: { to: lyingAlong(leafOf(turn)), rate: ledBack(turn) } }, seconds);
}

export function bends({ at }: SheetState, turn: PageTurn): Float64Array {
  const plain = lyingAlong(leafOf(turn));
  return at.map((value, k) => value - plain[k]!);
}
