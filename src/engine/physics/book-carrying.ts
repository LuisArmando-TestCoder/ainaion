/** @central The being and its magic book together. One number, `carried`, says where the book is: 0 small at the hip, 1 shut in the right hand, 2 open before the chest in both hands, and everything between is the way from one to the next, the same in both directions. `wish` is where the being wants it. In the hand it needs nothing held down: the arm keeps a quiet swing of its own and tucks the book to the ribs in a run. While it is open a page is turned by the fingers, one at a time, and moves as the paper of page-paper.ts; and pages asked for meanwhile wait their turn. Before the book is found, the pages of it that were gathered are carried the same way, with no covers round them. Without the book a gathered chapter is only the one page that was found, so there is nothing to leaf through until a second page has come; the book holds the gathered chapters in full and no others. Loose pages show the knitted signs, and once the book binds them the signs turn into words before the reader's eyes, each time new pages have come. BOOK_CARRYING holds the times and the arms. */
import { type ArmHold, type ArmHolds, armOf, onTheWay, turnedToward, turnsOf, withArmsHolding } from '../anim/holding.ts';
import type { Reached } from '../anim/reaching.ts';
import type { BodyPose, Side } from '../body/anatomy.ts';
import { type ArmTurns, laidArm, mixedTurns } from '../body/arm-joints.ts';
import { carryingShape, PINCHING, supportingShape } from '../body/book-grip.ts';
import { frameOf } from '../body/frames.ts';
import { blendedShape, HAND_SHAPES, type HandShape } from '../body/hands.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { placedBy, type Pose, poseBetween } from '../math/pose.ts';
import { turnToBasis } from '../math/quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, normalize, rotateAround, sub, type Vec3 } from '../math/vec3.ts';
import type { Restore } from '../math/restore.ts';
import { BOOK, heldSheets, sheetOf } from '../world/cave/cave-book.ts';
import { leavesBent } from '../world/cave/page-bend.ts';
import { HELD_BOOK_ROW, packedChapters } from '../world/cave/shown-book.ts';
import type { Passage } from '../world/portal.ts';
import { bookInHand, CARRYING_SIDE, hipPose, IN_HANDS, pinchLie, readingPose, type Stance, supportLie, thicknessOf } from './book-in-hands.ts';
import { BOTH_HANDS, handOf, NO_HANDS } from './carrying.ts';
import type { GliderRod } from './gliding.ts';
import { leafOf, PAGE_TURNING, type PageTurn, turningHand, type Way } from './page-turning.ts';
import { bends, startedPaper, steppedPaper } from './page-paper.ts';
import type { SheetState } from './thin-sheet.ts';
import { isDown } from './landing.ts';
import { swimming, type WalkerState } from './walker.ts';

const DEGREE = Math.PI / 180;
const inDegrees = (ahead: number, out: number, inward: number, bend: number, palmDown: number, toPalm: number, toThumb: number): ArmTurns => ({ ahead: ahead * DEGREE, out: out * DEGREE, inward: inward * DEGREE, bend: bend * DEGREE, palmDown: palmDown * DEGREE, toPalm: toPalm * DEGREE, toThumb: toThumb * DEGREE });

export const BOOK_ARMS = {
  hanging: inDegrees(-2, 13, 4, 14, 4, 0, 0),
  tucked: inDegrees(-14, 15, 2, 78, 4, 6, 4),
  atTheHip: inDegrees(-8, 12, 12, 38, 14, 6, 0),
  calling: inDegrees(68, 12, 8, 42, -20, -14, 0),
  lifting: inDegrees(28, 16, 8, 84, -40, 6, 0),
  supporting: inDegrees(21, 2, 14, 72, -72, 30, -8),
  pinching: inDegrees(25, 14, 10, 95, 20, 10, 0),
  besideThePage: inDegrees(8, 34, 6, 92, -20, 6, 0),
} as const satisfies Record<string, ArmTurns>;

export const CARRIED_AT = { hip: 0, hand: 1, reading: 2 } as const;

export const BOOK_CARRYING = {
  takeSeconds: 1.6,
  drawSeconds: 0.9,
  liftSeconds: 1.35,
  hurries: 2.2,
  comes: [0.15, 0.85],
  shuts: [0, 0.5],
  reachesOut: [0, 0.35],
  closesHand: [0.78, 0.96],
  lowers: [0.55, 1],
  hipReached: 0.42,
  grows: [0.42, 0.9],
  rises: [0, 0.62],
  opens: [0.5, 1],
  secondHand: [0.18, 0.55],
  swings: 0.3,
  runs: [2.4, 4.6],
  readsBelow: 1.9,
  bows: 24 * DEGREE,
  mostWaiting: 3,
  shades: 0.07,
  translates: 4.5,
} as const;

export type BookStage = 'none' | 'taking' | 'hip' | 'hand' | 'moving' | 'reading';

export interface BookFound {
  readonly pose: Pose;
  readonly open: number;
  readonly sheet: number;
}

export interface Belongings {
  readonly isBound: boolean;
  readonly sheet: number;
  readonly chapters: readonly string[];
}

export interface BookCarrying {
  readonly stage: () => BookStage;
  readonly carried: () => number;
  readonly sheet: () => number;
  readonly take: (found: BookFound) => boolean;
  readonly give: (belongings: Belongings) => void;
  readonly gather: (chapter: string) => void;
  readonly hasBook: () => boolean;
  readonly chapters: () => readonly string[];
  readonly translated: () => number;
  readonly turnHand: () => boolean;
  readonly turnReading: () => boolean;
  readonly hasLeaves: () => boolean;
  readonly turnPage: (way: Way) => boolean;
  readonly claims: () => readonly Side[];
  readonly putAway: () => void;
  readonly hold: (body: Reached, walker: WalkerState, seconds: number) => Reached;
  readonly hang: (body: BodyPose) => void;
  readonly hide: () => void;
  readonly carry: (passage: Passage) => void;
  readonly keep: () => Restore;
  readonly placed: () => Pose;
  readonly pack: (out: Float32Array, shaded: number) => Float32Array;
  readonly rods: () => readonly GliderRod[];
}

interface CarryState {
  readonly found: BookFound | null;
  readonly taking: number | null;
  readonly isOwned: boolean;
  readonly isBound: boolean;
  readonly chapters: readonly string[];
  readonly translated: number;
  readonly isHidden: boolean;
  readonly carried: number;
  readonly wish: number;
  readonly isHurried: boolean;
  readonly sheet: number;
  readonly turning: PageTurn | null;
  readonly paper: SheetState | null;
  readonly waiting: number;
  readonly placed: Pose;
  readonly open: number;
  readonly arms: ArmHolds;
}

const NO_HOLDS: ArmHolds = { L: null, R: null };
const NOTHING: CarryState = { found: null, taking: null, isOwned: false, isBound: false, chapters: [], translated: 0, isHidden: false, carried: 0, wish: 0, isHurried: false, sheet: 0, turning: null, paper: null, waiting: 0, placed: { at: [0, 0, 0], turn: [0, 0, 0, 1], size: 1 }, open: 0, arms: NO_HOLDS };
const SUPPORTING: Side = CARRYING_SIDE === 'L' ? 'R' : 'L';
const HALF_OF: Readonly<Record<Side, number>> = { [CARRYING_SIDE]: 1, [SUPPORTING]: -1 } as Readonly<Record<Side, number>>;

const during = (value: number, [from, to]: readonly [number, number]): number => smoothstep(from, to, value);
const toward = (value: number, goal: number, most: number): number => value + Math.max(-most, Math.min(most, goal - value));

export const stanceOf = (body: BodyPose, walker: Pick<WalkerState, 'position' | 'forward'>): Stance => ({ at: body.chest, up: normalize(walker.position), forward: walker.forward });

const onTheHip = (body: BodyPose): Pose => {
  const { up, forward } = frameOf(body, 'pelvis');
  return hipPose({ at: body.pelvis, up, forward });
};

const bowed = (body: BodyPose, share: number): BodyPose => ({ ...body, head: add(body.neck, rotateAround(sub(body.head, body.neck), frameOf(body, 'chest').right, BOOK_CARRYING.bows * share)) });

export function carryingTurns(body: Reached, speed: number, side: Side = CARRYING_SIDE): ArmTurns {
  const { hanging, tucked } = BOOK_ARMS;
  const held = mixedTurns(hanging, tucked, during(Math.abs(speed), BOOK_CARRYING.runs));
  return { ...held, ahead: held.ahead + turnsOf(body, side).ahead * BOOK_CARRYING.swings };
}

const isBusy = (walker: WalkerState): boolean => swimming(walker) || walker.slide > 0.2 || walker.ledge !== null || walker.hold !== null || isDown(walker.landing);
const canRead = (walker: WalkerState): boolean => walker.grounded && Math.abs(walker.speed) < BOOK_CARRYING.readsBelow;

export function createBookCarrying(): BookCarrying {
  let state = NOTHING;
  const change = (next: Partial<CarryState>): void => {
    state = { ...state, ...next };
  };
  const goFor = (wish: number, isHurried = false): void => change({ wish, isHurried });

  const armLaid = (body: BodyPose, side: Side, lie: ReturnType<typeof supportLie>, easy: ArmTurns): ArmTurns => laidArm({ chest: frameOf(body, 'chest'), shoulder: body[`shoulder${side}`], side, lie, easy });
  const eased = (side: Side, wanted: ArmHold, seconds: number): ArmHold => {
    const before = state.arms[side];
    return before ? { ...wanted, turns: turnedToward(before.turns, wanted.turns, seconds) } : wanted;
  };
  const withHolds = (body: Reached, wanted: ArmHolds, seconds: number): Reached => {
    const arms: ArmHolds = { L: wanted.L && eased('L', wanted.L, seconds), R: wanted.R && eased('R', wanted.R, seconds) };
    change({ arms });
    return withArmsHolding(body, arms);
  };
  const oneArm = (hold: ArmHold): ArmHolds => ({ ...NO_HOLDS, [CARRYING_SIDE]: hold });
  const inTheHand = (body: BodyPose, turns: ArmTurns, size: number): Pose => bookInHand(armOf(body, CARRYING_SIDE, turns), size);
  const hooked = (): HandShape => carryingShape(thicknessOf(IN_HANDS.size));

  const bind = (foundOpenAt: number): void => {
    const { chapters } = state;
    const newest = chapters.at(-1);
    change({ taking: null, found: null, isOwned: true, isBound: true, carried: CARRIED_AT.hand, wish: CARRIED_AT.hand, sheet: newest === undefined ? foundOpenAt : sheetOf(newest, { chapters, isBound: true }), translated: newest === undefined ? 1 : 0 });
  };

  const taken = (body: Reached, walker: WalkerState, seconds: number, found: BookFound): Reached => {
    const { takeSeconds, reachesOut, comes, shuts, closesHand, lowers } = BOOK_CARRYING;
    const taking = state.taking! + seconds / takeSeconds;
    const turns = mixedTurns(BOOK_ARMS.calling, carryingTurns(body, walker.speed), during(taking, lowers));
    const held = withHolds(body, oneArm({ turns, share: during(taking, reachesOut), shape: hooked(), opens: 1 - during(taking, closesHand) }), seconds);
    const hand = inTheHand(body.pose, state.arms[CARRYING_SIDE]!.turns, IN_HANDS.size);
    change({ taking, placed: poseBetween(found.pose, hand, during(taking, comes)), open: found.open * (1 - during(taking, shuts)) });
    if (taking >= 1) bind(found.sheet);
    return held;
  };

  const drawnOrStowed = (body: Reached, walker: WalkerState, seconds: number): Reached => {
    const { carried } = state;
    const { hipReached, grows } = BOOK_CARRYING;
    const turns = mixedTurns(BOOK_ARMS.atTheHip, carryingTurns(body, walker.speed), during(carried, [hipReached, 1]));
    const held = withHolds(body, oneArm({ turns, share: during(carried, [0, hipReached]), shape: hooked(), opens: 0 }), seconds);
    const size = IN_HANDS.stowed + (IN_HANDS.size - IN_HANDS.stowed) * during(carried, grows);
    const hand = inTheHand(body.pose, state.arms[CARRYING_SIDE]!.turns, size);
    change({ placed: poseBetween(onTheHip(body.pose), hand, during(carried, [hipReached * 0.7, hipReached * 1.6])), open: 0 });
    return held;
  };

  const supportHold = (body: BodyPose, side: Side, book: Pose, open: number, thumbLifted: number): ArmHold => {
    const shape = blendedShape(supportingShape(thicknessOf(book.size) / 2), HAND_SHAPES.open, thumbLifted);
    return { turns: armLaid(body, side, supportLie(book, HALF_OF[side], open), BOOK_ARMS.supporting), share: 1, shape, opens: 0 };
  };

  const pageHold = (body: BodyPose, side: Side, book: Pose, rest: ArmHold, turn: PageTurn): ArmHold => {
    const { reached, pinched, returned } = turningHand(turn);
    if (returned >= 1) return rest;
    const pinching = armLaid(body, side, pinchLie(book, leavesBent([leafOf(turn)], 1)[0]!, side).lie, BOOK_ARMS.pinching);
    const turns = returned > 0 ? onTheWay(state.arms[side]?.turns ?? pinching, BOOK_ARMS.besideThePage, rest.turns, returned) : onTheWay(rest.turns, BOOK_ARMS.besideThePage, pinching, reached);
    const empty = blendedShape(rest.shape, HAND_SHAPES.open, Math.max(0, during(reached, [0, 0.3]) - returned));
    return { turns, share: 1, shape: blendedShape(empty, PINCHING().shape, pinched), opens: 0, pinches: pinched };
  };

  const readOrLifted = (body: Reached, walker: WalkerState, seconds: number): Reached => {
    const { rises, opens, secondHand } = BOOK_CARRYING;
    const lifted = state.carried - 1;
    const pose = bowed(body.pose, during(lifted, rises));
    const open = during(lifted, opens);
    const risen = during(lifted, rises);
    const lap = readingPose(stanceOf(pose, walker));
    const carrying = carryingTurns(body, walker.speed);
    const book = risen >= 1 ? lap : poseBetween(inTheHand(pose, onTheWay(carrying, BOOK_ARMS.lifting, BOOK_ARMS.lifting, risen), IN_HANDS.size), lap, risen);
    const turningSide = state.turning && (state.turning.way > 0 ? CARRYING_SIDE : SUPPORTING);
    const holdOf = (side: Side): ArmHold => {
      const isTurning = side === turningSide;
      const rest = supportHold(pose, side, book, open, state.turning && !isTurning ? turningHand(state.turning).thumbLifted : 0);
      return isTurning ? pageHold(pose, side, book, rest, state.turning!) : rest;
    };
    const first = holdOf(CARRYING_SIDE);
    const main: ArmHold = risen >= 1 ? first : { ...first, turns: onTheWay(carrying, BOOK_ARMS.lifting, first.turns, risen), shape: blendedShape(hooked(), first.shape, risen) };
    const second: ArmHold = { ...holdOf(SUPPORTING), share: during(lifted, secondHand) };
    change({ placed: book, open });
    const held = withHolds({ ...body, pose }, { [CARRYING_SIDE]: main, [SUPPORTING]: second } as unknown as ArmHolds, seconds);
    const { turning, paper } = state;
    if (turning && turningSide) change({ paper: steppedPaper(paper ?? startedPaper(turning), { turn: turning, book, up: normalize(walker.position), body: held, side: turningSide }, seconds) });
    return held;
  };

  const turnPages = (seconds: number): void => {
    const { turning, waiting, sheet } = state;
    const way: Way = waiting < 0 ? -1 : 1;
    if (!turning) {
      if (waiting !== 0 && state.carried === CARRIED_AT.reading) change({ turning: { way, spent: 0 }, waiting: waiting - way, sheet: way > 0 ? sheet : sheet - 1 });
      return;
    }
    const isHurried = waiting !== 0 || state.wish !== CARRIED_AT.reading;
    const spent = turning.spent + (seconds / PAGE_TURNING.seconds) * (isHurried ? PAGE_TURNING.hurries : 1);
    if (spent < 1) change({ turning: { ...turning, spent } });
    else change({ turning: null, paper: null, sheet: turning.way > 0 ? sheet + 1 : sheet });
  };

  const hasLeaves = (): boolean => heldSheets(state) > 1;

  const moveOn = (seconds: number): void => {
    const { carried, wish, isHurried, turning } = state;
    if (turning) return;
    const isAbove = carried > 1 || (carried === 1 && wish > 1);
    const next = toward(carried, wish, (seconds / (isAbove ? BOOK_CARRYING.liftSeconds : BOOK_CARRYING.drawSeconds)) * (isHurried ? BOOK_CARRYING.hurries : 1));
    change({ carried: (carried - 1) * (next - 1) < 0 ? 1 : next });
  };

  return {
    stage: () => {
      if (state.taking !== null) return 'taking';
      if (!state.isOwned) return 'none';
      if (state.carried !== state.wish) return 'moving';
      return state.carried === CARRIED_AT.hip ? 'hip' : state.carried === CARRIED_AT.hand ? 'hand' : 'reading';
    },
    carried: () => (state.isOwned ? state.carried : 0),
    sheet: () => state.sheet,
    take: (found) => {
      if (state.isBound || state.taking !== null || state.turning || state.carried > CARRIED_AT.hand) return false;
      change({ taking: 0, found, placed: found.pose, open: found.open });
      return true;
    },
    give: ({ isBound, sheet, chapters }) => change({ isOwned: isBound || chapters.length > 0, isBound, sheet: Math.min(sheet, Math.max(0, heldSheets({ chapters, isBound }) - 1)), chapters, translated: Number(isBound) }),
    gather: (chapter) => {
      if (state.chapters.includes(chapter)) return;
      const chapters = [...state.chapters, chapter];
      change({ isOwned: true, chapters, sheet: sheetOf(chapter, { chapters, isBound: state.isBound }), translated: 0 });
    },
    hasBook: () => state.isBound || state.taking !== null,
    chapters: () => state.chapters,
    translated: () => state.translated,
    turnHand: () => {
      if (!state.isOwned) return false;
      goFor(state.wish === CARRIED_AT.hip ? CARRIED_AT.hand : CARRIED_AT.hip);
      return true;
    },
    turnReading: () => {
      if (!state.isOwned) return false;
      goFor(state.wish === CARRIED_AT.reading ? CARRIED_AT.hand : CARRIED_AT.reading);
      return true;
    },
    hasLeaves,
    turnPage: (way) => {
      if (!state.isOwned || !hasLeaves() || state.wish !== CARRIED_AT.reading) return false;
      change({ waiting: Math.max(-BOOK_CARRYING.mostWaiting, Math.min(BOOK_CARRYING.mostWaiting, state.waiting + way)) });
      return true;
    },
    claims: () => (state.taking !== null || (state.isOwned && state.wish === CARRIED_AT.hand) ? handOf('book') : state.isOwned && state.wish === CARRIED_AT.reading ? BOTH_HANDS : NO_HANDS),
    putAway: () => {
      if (state.isOwned && state.wish !== CARRIED_AT.hip) goFor(CARRIED_AT.hip, true);
    },
    hold: (body, walker, seconds) => {
      change({ isHidden: false });
      if (state.taking !== null && state.found) return taken(body, walker, seconds, state.found);
      if (!state.isOwned) {
        change({ placed: onTheHip(body.pose) });
        return body;
      }
      if (isBusy(walker) && state.wish !== CARRIED_AT.hip) goFor(CARRIED_AT.hip, true);
      else if (state.wish === CARRIED_AT.reading && !canRead(walker)) goFor(CARRIED_AT.hand, true);
      if (state.wish !== CARRIED_AT.reading) change({ waiting: 0 });
      turnPages(seconds);
      moveOn(seconds);
      if (state.isBound && state.carried === CARRIED_AT.reading) change({ translated: Math.min(1, state.translated + seconds / BOOK_CARRYING.translates) });
      if (state.carried <= 0) {
        change({ placed: onTheHip(body.pose), arms: NO_HOLDS, open: 0 });
        return body;
      }
      if (state.carried < 1) return drawnOrStowed(body, walker, seconds);
      if (state.carried > 1) return readOrLifted(body, walker, seconds);
      const held = withHolds(body, oneArm({ turns: carryingTurns(body, walker.speed), share: 1, shape: hooked(), opens: 0 }), seconds);
      change({ placed: inTheHand(body.pose, state.arms[CARRYING_SIDE]!.turns, IN_HANDS.size), open: 0 });
      return held;
    },
    hang: (body) => {
      const { turning, sheet } = state;
      change({ taking: null, found: null, carried: 0, wish: 0, turning: null, paper: null, waiting: 0, sheet: turning && turning.way > 0 ? sheet + 1 : sheet, arms: NO_HOLDS, open: 0, isHidden: false, placed: onTheHip(body) });
    },
    hide: () => change({ isHidden: true }),
    carry: (passage) => {
      const { at, turn, size } = state.placed;
      const [x, y, z] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((axis) => normalize(passage.direction(rotateByQuaternion(turn, axis)))) as [Vec3, Vec3, Vec3];
      if (state.isOwned) change({ placed: { at: passage.point(at), turn: turnToBasis(x, y, z), size } });
    },
    keep: () => {
      const kept = state;
      return () => {
        state = kept;
      };
    },
    placed: () => state.placed,
    pack: (out, shaded) => {
      const { placed, open, turning, paper, isOwned, taking, found, isHidden } = state;
      const { sheet, chapters, isBound, translated } = found ? { sheet: found.sheet, chapters: [], isBound: true, translated: 1 } : state;
      const leaf = turning && leafOf(turning);
      out.set([...placed.turn, ...placed.at, placed.size, open, shaded, translated, sheet, leaf ? 1 : 0, leaf?.flown ?? 0, leaf?.edge === 'leads' ? 1 : 0, ...packedChapters(chapters), Number(isBound), !isHidden && (isOwned || taking !== null) ? 1 : 0], HELD_BOOK_ROW.turn);
      if (turning && paper) out.set(bends(paper, turning), HELD_BOOK_ROW.paper);
      return out;
    },
    rods: () => {
      const { placed, isOwned, isHidden } = state;
      const reach = BOOK.page.tall / 2;
      return isOwned && !isHidden ? [{ from: placedBy(placed, [0, -reach, BOOK.page.wide / 4]), to: placedBy(placed, [0, reach, BOOK.page.wide / 4]), radius: BOOK_CARRYING.shades * (placed.size / IN_HANDS.size) }] : [];
    },
  };
}

export const newHeldBookRow = (): Float32Array => new Float32Array(HELD_BOOK_ROW.floats);
