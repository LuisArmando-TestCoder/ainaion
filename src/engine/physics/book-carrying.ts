/** @central The being and its magic book together. One number, `carried`, says where the book is: 0 at the hip, 1 shut in the right hand, 2 open before the chest in both hands, and everything between is the way from one to the next, the same in both directions, and the book is as large everywhere. It is solid to its own bearer: at the hip it is pushed out by the leg that swings against it and the arm beside it swings wide, and in the hand the arm holds it clear of the leg (room-for-held.ts). `wish` is where the being wants it. In the hand it needs nothing held down: the arm keeps a quiet swing of its own and tucks the book to the ribs in a run. While it is open a page is turned by the fingers, one at a time, and moves as the paper of page-paper.ts; and pages asked for meanwhile wait their turn. Before the book is found, the pages of it that were gathered are carried the same way, with no covers round them. Without the book a gathered chapter is only the one page that was found, so there is nothing to leaf through until a second page has come; the book holds the gathered chapters in full and no others. Loose pages show the knitted signs, and once the book binds them the signs turn into words before the reader's eyes, each time new pages have come. BOOK_CARRYING holds the times and the arms. */
import type { OnItsCarrier } from './on-its-carrier.ts';
import { carriedTurning } from './gateway.ts';
import { type ArmHold, type ArmHolds, armOf, onTheWay, turnedToward, turnsOf, withArmsHolding } from '../anim/holding.ts';
import type { Reached } from '../anim/reaching.ts';
import { type BodyPose, type Side, sideSign } from '../body/anatomy.ts';
import { type ArmTurns, laidArm, mixedTurns } from '../body/arm-joints.ts';
import { carryingShape, PINCHING, supportingShape } from '../body/book-grip.ts';
import { frameOf } from '../body/frames.ts';
import { blendedShape, EASY_HANDS, HAND_SHAPES, type HandShape } from '../body/hands.ts';
import { placedBy, type Pose, poseBetween, swungAbout } from '../math/pose.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, distanceBetween, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { BOOK } from '../world/cave/book-measures.ts';
import { heldSheets, sheetOf } from '../world/cave/cave-book.ts';
import { leavesBent } from '../world/cave/page-bend.ts';
import { HELD_BOOK_ROW, packedChapters } from '../world/cave/shown-book.ts';
import { bookInHand, CARRYING_SIDE, hipPose, hookLie, IN_HANDS, pinchLie, readingPose, SHUT_BOOK, type Stance, supportLie, thicknessOf } from './book-in-hands.ts';
import { BOTH_HANDS, handOf, NO_HANDS } from './carrying.ts';
import type { GliderRod } from './gliding.ts';
import { leafOf, PAGE_TURNING, type PageTurn, turningHand, type Way } from './page-turning.ts';
import { bends, startedPaper, steppedPaper } from './page-paper.ts';
import type { SheetState } from './thin-sheet.ts';
import { isDown } from './landing.ts';
import { HELD_ROOM, leastGiving, roomBetween } from './room-for-held.ts';
import { swimming, type WalkerState } from './walker.ts';
import { type FleshRegion, type WornFlesh, wornFlesh } from './worn-flesh.ts';

const DEGREE = Math.PI / 180;
const inDegrees = (ahead: number, out: number, inward: number, bend: number, palmDown: number, toPalm: number, toThumb: number): ArmTurns => ({ ahead: ahead * DEGREE, out: out * DEGREE, inward: inward * DEGREE, bend: bend * DEGREE, palmDown: palmDown * DEGREE, toPalm: toPalm * DEGREE, toThumb: toThumb * DEGREE });

export const BOOK_ARMS = {
  hanging: inDegrees(-2, 16, 57, 35, -36, -16, -9),
  tucked: inDegrees(-14, 15, 2, 78, 4, -16, 4),
  atTheHip: inDegrees(-2, 18, 57, 35, -36, -16, -9),
  calling: inDegrees(68, 12, 8, 42, -20, -14, 0),
  lifting: inDegrees(28, 16, 8, 84, -40, 6, 0),
  supporting: inDegrees(21, 2, 14, 72, -72, 30, -8),
  pinching: inDegrees(25, 14, 10, 95, 20, 10, 0),
  besideThePage: inDegrees(8, 34, 6, 92, -20, 6, 0),
} as const satisfies Record<string, ArmTurns>;

export const CARRIED_AT = { hip: 0, hand: 1, reading: 2 } as const;

export const BOOK_CARRYING = {
  takeSeconds: 1.6,
  drawSeconds: 1.3,
  liftSeconds: 1.35,
  hurries: 2.2,
  comes: [0.15, 0.85],
  shuts: [0, 0.5],
  reachesOut: [0, 0.35],
  closesHand: [0.78, 0.96],
  lowers: [0.55, 1],
  hipReached: 0.42,
  hookSettles: 4,
  reachesWide: 50 * DEGREE,
  comesAlong: [0.34, 0.46],
  halfClosed: 0.5,
  closesOnSpine: [0.36, 0.44],
  standsOff: { metres: 0.04, until: [0, 0.25] },
  thumbComesOver: [0.3, 0.8],
  liftedAhead: 0.1,
  rises: [0, 0.62],
  opens: [0.5, 1],
  unhooks: [0, 0.35],
  secondHand: [0.55, 0.95],
  swings: 0.3,
  runs: [2.4, 4.6],
  readsBelow: 1.9,
  givesWay: 40 * DEGREE,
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

export interface BookCarrying extends OnItsCarrier {
  readonly stage: () => BookStage;
  readonly carried: () => number;
  readonly hangs: () => number;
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
  readonly placed: () => Pose;
  readonly pack: (out: Float32Array, shaded: number) => Float32Array;
  readonly rods: () => readonly GliderRod[];
}

interface Gives {
  readonly hip: number;
  readonly arm: number;
  readonly hand: number;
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
  readonly gives: Gives;
}

const NO_HOLDS: ArmHolds = { L: null, R: null };
const NOTHING: CarryState = { found: null, taking: null, isOwned: false, isBound: false, chapters: [], translated: 0, isHidden: false, carried: 0, wish: 0, isHurried: false, sheet: 0, turning: null, paper: null, waiting: 0, placed: { at: [0, 0, 0], turn: [0, 0, 0, 1], size: 1 }, open: 0, arms: NO_HOLDS, gives: { hip: 0, arm: 0, hand: 0 } };
const SUPPORTING: Side = CARRYING_SIDE === 'L' ? 'R' : 'L';
const HALF_OF: Readonly<Record<Side, number>> = { [CARRYING_SIDE]: 1, [SUPPORTING]: -1 } as Readonly<Record<Side, number>>;

const during = (value: number, [from, to]: readonly [number, number]): number => smoothstep(from, to, value);
const toward = (value: number, goal: number, most: number): number => value + Math.max(-most, Math.min(most, goal - value));

export const stanceOf = (body: BodyPose, walker: Pick<WalkerState, 'position' | 'forward'>): Stance => ({ at: body.chest, up: normalize(walker.position), forward: walker.forward });

const movedPose = (pose: Pose, by: Vec3): Pose => ({ ...pose, at: add(pose.at, by) });
const farthestFrom = (pivot: Vec3, { at, size }: Pose): number => distanceBetween(pivot, at) + 2 * SHUT_BOOK.reach * size;

const clearOf = (region: FleshRegion, book: Pose, flesh: readonly WornFlesh[], hangs: number): number => {
  const reach = SHUT_BOOK.reach * book.size + HELD_ROOM.looks;
  return flesh.reduce((least, { aside, near }) => {
    const worn = movedPose(book, scale(aside, hangs));
    return Math.min(least, roomBetween(SHUT_BOOK, worn, near(region, placedBy(worn, SHUT_BOOK.middle), reach), HELD_ROOM.looks));
  }, Infinity);
};

const hipStance = (body: BodyPose): Stance => {
  const { up, forward } = frameOf(body, 'pelvis');
  return { at: body.pelvis, up, forward };
};


const HOLDS = 0.5;

interface ArmSwing {
  readonly pivot: Vec3;
  readonly axis: Vec3;
}

const armSwing = (body: BodyPose): ArmSwing => ({ pivot: body[`shoulder${CARRYING_SIDE}`], axis: scale(frameOf(body, 'chest').forward, sideSign(CARRYING_SIDE)) });

function armSwung(body: Reached, { pivot, axis }: ArmSwing, angle: number): Reached {
  if (angle === 0) return body;
  const side = CARRYING_SIDE;
  const hand = body.hands[side];
  const swung = (joint: 'elbow' | 'wrist' | 'hand'): Vec3 => add(pivot, rotateAround(sub(body.pose[`${joint}${side}`], pivot), axis, angle));
  const pose = { ...body.pose, [`elbow${side}`]: swung('elbow'), [`wrist${side}`]: swung('wrist'), [`hand${side}`]: swung('hand') };
  return { pose, hands: { ...body.hands, [side]: { ...hand, palm: rotateAround(hand.palm, axis, angle) } } };
}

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
  const givesWay = (which: keyof Gives, roomAt: (giving: number) => number, most: number, lever = 1): number => {
    const giving = leastGiving(roomAt, { from: state.gives[which], most, lever });
    change({ gives: { ...state.gives, [which]: giving } });
    return giving;
  };
  const onTheHip = (body: BodyPose, flesh: readonly WornFlesh[]): Pose => {
    const stance = hipStance(body);
    return hipPose(stance, givesWay('hip', (pushed) => clearOf('trunk', hipPose(stance, pushed), flesh, 1), IN_HANDS.hip.givesWay));
  };
  const armAside = (body: Reached, book: Pose, flesh: readonly WornFlesh[]): Reached => {
    const swing = armSwing(body.pose);
    const { pivot, axis } = swing;
    return armSwung(body, swing, givesWay('arm', (angle) => clearOf(CARRYING_SIDE, swungAbout(book, pivot, axis, -angle), flesh, 1), BOOK_CARRYING.givesWay, farthestFrom(pivot, book)));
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
  const carryingClear = (body: Reached, speed: number, flesh: readonly WornFlesh[]): ArmTurns => {
    const turns = carryingTurns(body, speed);
    const wider = (giving: number): ArmTurns => ({ ...turns, out: turns.out + giving });
    const bookAt = (giving: number): Pose => inTheHand(body.pose, wider(giving));
    return wider(givesWay('hand', (giving) => clearOf('trunk', bookAt(giving), flesh, 0), BOOK_CARRYING.givesWay, farthestFrom(body.pose[`shoulder${CARRYING_SIDE}`], bookAt(0))));
  };
  const hookedUnder = (body: BodyPose, book: Pose): ArmTurns => Array.from({ length: BOOK_CARRYING.hookSettles }).reduce<ArmTurns>((turns) => armLaid(body, CARRYING_SIDE, hookLie(book, armOf(body, CARRYING_SIDE, turns)), BOOK_ARMS.atTheHip), BOOK_ARMS.atTheHip);
  const oneArm = (hold: ArmHold): ArmHolds => ({ ...NO_HOLDS, [CARRYING_SIDE]: hold });
  const inTheHand = (body: BodyPose, turns: ArmTurns): Pose => bookInHand(armOf(body, CARRYING_SIDE, turns), BOOK.size);
  const hooked = (): HandShape => carryingShape(thicknessOf(BOOK.size));

  const reachingUnder = (): HandShape => blendedShape({ ...HAND_SHAPES.open, thumb: hooked().thumb }, hooked(), BOOK_CARRYING.halfClosed);

  const bind = (foundOpenAt: number): void => {
    const { chapters } = state;
    const newest = chapters.at(-1);
    change({ taking: null, found: null, isOwned: true, isBound: true, carried: CARRIED_AT.hand, wish: CARRIED_AT.hand, sheet: newest === undefined ? foundOpenAt : sheetOf(newest, { chapters, isBound: true }), translated: newest === undefined ? 1 : 0 });
  };

  const taken = (body: Reached, walker: WalkerState, seconds: number, found: BookFound): Reached => {
    const { takeSeconds, reachesOut, comes, shuts, closesHand, lowers } = BOOK_CARRYING;
    const taking = state.taking! + seconds / takeSeconds;
    const turns = mixedTurns(BOOK_ARMS.calling, carryingClear(body, walker.speed, wornFlesh(body)), during(taking, lowers));
    const held = withHolds(body, oneArm({ turns, share: during(taking, reachesOut), shape: hooked(), opens: 1 - during(taking, closesHand) }), seconds);
    const hand = inTheHand(body.pose, state.arms[CARRYING_SIDE]!.turns);
    change({ taking, placed: poseBetween(found.pose, hand, during(taking, comes)), open: found.open * (1 - during(taking, shuts)) });
    if (taking >= 1) bind(found.sheet);
    return held;
  };

  const drawnOrStowed = (free: Reached, walker: WalkerState, seconds: number): Reached => {
    const { carried } = state;
    const { hipReached, reachesWide, comesAlong, closesOnSpine } = BOOK_CARRYING;
    const flesh = wornFlesh(free);
    const hip = onTheHip(free.pose, flesh);
    const body = armAside(free, hip, flesh);
    const reached = during(carried, [0, hipReached]);
    const hooking = hookedUnder(body.pose, hip);
    const turns = mixedTurns({ ...hooking, out: hooking.out + reachesWide * (1 - reached) }, carryingClear(body, walker.speed, flesh), during(carried, [hipReached, 1]));
    const held = withHolds(body, oneArm({ turns, share: reached, shape: blendedShape(reachingUnder(), hooked(), during(carried, closesOnSpine)), opens: 0 }), seconds);
    const hand = inTheHand(body.pose, state.arms[CARRYING_SIDE]!.turns);
    change({ placed: poseBetween(hip, hand, during(carried, comesAlong)), open: 0 });
    return held;
  };

  const supportHold = (body: BodyPose, side: Side, book: Pose, open: number, thumbLifted: number): ArmHold => {
    const lifted = Math.max(thumbLifted, 1 - during(open, BOOK_CARRYING.thumbComesOver));
    const shape = blendedShape(supportingShape(thicknessOf(book.size) / 2), HAND_SHAPES.open, lifted);
    const { metres, until } = BOOK_CARRYING.standsOff;
    const under = supportLie(book, HALF_OF[side], open);
    const lie = { ...under, wrist: add(under.wrist, scale(under.palm, -metres * (1 - during(open, until)))) };
    return { turns: armLaid(body, side, lie, BOOK_ARMS.supporting), share: 1, shape, opens: 0 };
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
    const { rises, opens, secondHand, unhooks } = BOOK_CARRYING;
    const lifted = state.carried - 1;
    const pose = bowed(body.pose, during(lifted, rises));
    const open = during(lifted, opens);
    const risen = during(lifted, rises);
    const lap = readingPose(stanceOf(pose, walker));
    const carrying = risen >= 1 ? carryingTurns(body, walker.speed) : carryingClear(body, walker.speed, wornFlesh(body));
    const book = risen >= 1 ? lap : movedPose(poseBetween(inTheHand(pose, onTheWay(carrying, BOOK_ARMS.lifting, BOOK_ARMS.lifting, risen)), lap, risen), scale(walker.forward, BOOK_CARRYING.liftedAhead * Math.sin(Math.PI * risen)));
    const turningSide = state.turning && (state.turning.way > 0 ? CARRYING_SIDE : SUPPORTING);
    const holdOf = (side: Side): ArmHold => {
      const isTurning = side === turningSide;
      const rest = supportHold(pose, side, book, open, state.turning && !isTurning ? turningHand(state.turning).thumbLifted : 0);
      return isTurning ? pageHold(pose, side, book, rest, state.turning!) : rest;
    };
    const first = holdOf(CARRYING_SIDE);
    const main: ArmHold = risen >= 1 ? first : { ...first, turns: onTheWay(carrying, BOOK_ARMS.lifting, first.turns, risen), shape: blendedShape(hooked(), first.shape, during(risen, unhooks)) };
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
    hangs: () => (state.isOwned && state.taking === null ? 1 - during(state.carried, BOOK_CARRYING.comesAlong) : 0),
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
        change({ placed: hipPose(hipStance(body.pose)) });
        return body;
      }
      if (isBusy(walker) && state.wish !== CARRIED_AT.hip) goFor(CARRIED_AT.hip, true);
      else if (state.wish === CARRIED_AT.reading && !canRead(walker)) goFor(CARRIED_AT.hand, true);
      if (state.wish !== CARRIED_AT.reading) change({ waiting: 0 });
      turnPages(seconds);
      moveOn(seconds);
      if (state.isBound && state.carried === CARRIED_AT.reading) change({ translated: Math.min(1, state.translated + seconds / BOOK_CARRYING.translates) });
      if (state.carried <= 0) {
        const flesh = wornFlesh(body);
        const placed = onTheHip(body.pose, flesh);
        const isHeldElsewhere = state.arms[CARRYING_SIDE] === null && body.hands[CARRYING_SIDE].held > HOLDS;
        change({ placed, arms: NO_HOLDS, open: 0 });
        return isHeldElsewhere ? body : armAside(body, placed, flesh);
      }
      if (state.carried < 1) return drawnOrStowed(body, walker, seconds);
      if (state.carried > 1) return readOrLifted(body, walker, seconds);
      const held = withHolds(body, oneArm({ turns: carryingClear(body, walker.speed, wornFlesh(body)), share: 1, shape: hooked(), opens: 0 }), seconds);
      change({ placed: inTheHand(body.pose, state.arms[CARRYING_SIDE]!.turns), open: 0 });
      return held;
    },
    hang: (body) => {
      const { turning, sheet } = state;
      change({ taking: null, found: null, carried: 0, wish: 0, turning: null, paper: null, waiting: 0, sheet: turning && turning.way > 0 ? sheet + 1 : sheet, arms: NO_HOLDS, open: 0, isHidden: false, placed: state.isOwned ? onTheHip(body, wornFlesh({ pose: body, hands: EASY_HANDS })) : hipPose(hipStance(body)) });
    },
    hide: () => change({ isHidden: true }),
    carry: (passage) => {
      const { at, turn, size } = state.placed;
      if (state.isOwned) change({ placed: { at: passage.point(at), turn: carriedTurning(turn, passage), size } });
    },
    keep: () => {
      const kept = state;
      return () => {
        state = kept;
      };
    },
    isCarried: () => state.isOwned && state.taking === null,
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
      return isOwned && !isHidden ? [{ from: placedBy(placed, [0, -reach, BOOK.page.wide / 4]), to: placedBy(placed, [0, reach, BOOK.page.wide / 4]), radius: BOOK_CARRYING.shades * (placed.size / BOOK.size) }] : [];
    },
  };
}

export const newHeldBookRow = (): Float32Array => new Float32Array(HELD_BOOK_ROW.floats);
