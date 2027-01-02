/** @central The stairs and bridges as the being meets them: which floor it stands on where several lie over one another, the rails that hold it in, how a bridge gives under its weight, and the loose boards that crack, fall, come to rest and can be kicked about. `withDecks` lays the floors over the land for the being alone; animals, the wind and the giants keep the bare land. Boards that lie still cost nothing, and TIMBER_PLAY.mostAwake limits how many may move at once. */
import type { BodyPose } from '../body/anatomy.ts';
import type { Quaternion } from '../math/dual-quaternion.ts';
import { add, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { PURE, type GroundKind } from '../world/ground-kind.ts';
import { PLANET } from '../world/terrain-params.ts';
import { TIMBER_BODY, timberBody, timberPiece } from '../world/timber-body.ts';
import { type Floor, timberFloors } from '../world/timber-floors.ts';
import { type Deck, packPiece, PIECE_FLOATS, type Piece, TIMBER, type Timberwork } from '../world/timberwork.ts';
import { type LayeredBody, TOUCHED_BODY } from '../mappings/collision/index.ts';
import type { FloorAt } from './entering.ts';
import { type HeavyThings, heavyOf, solidKilograms } from './heavy-things.ts';
import { boardPlan, LOOSE_BOARD, shoveOn } from './loose-board.ts';
import type { BodyId, RigidMotion, RigidStep } from './rigid/index.ts';
import { createRigidBodies, type Embodied } from './rigid-bodies.ts';
import { STEP_UP, type Ground, type WalkerState } from './walker.ts';

export const TIMBER_PLAY = {
  mostAwake: 14,
  feltWithin: 4,
  strays: 12,
  headroom: 1.85,
  aloftReach: 0.12,
  nearby: 0.32,
  onIt: 0.4,
  keepsIn: 0.26,
  keptReach: 0.9,
  meetsLanding: 0.3,
  beforeTheEdge: 0.03,
  cracksFor: 0.22,
  followsAlong: 0.3,
  followsWithin: 3,
  minds: 45,
  followsDown: { within: 0.2, slowerThan: 1 },
  slips: { outward: 1.5, up: 0.7, spin: 1.6 },
  drops: { spin: 1.1 },
  clearsOwnDeck: 0.9,
  shovesWithin: 1.6,
  shoves: { toe: 0.1, ankle: 0.09 },
  quietest: 0.7,
  loudest: 6,
  perCubicMetre: 620,
} as const;

export const BRIDGE_SWAY = {
  within: 75,
  slowsFrom: 24,
  slows: 0.4,
  sinks: 0.085,
  tips: 0.03,
  modes: [{ hertz: 0.95, damping: 0.13 }, { hertz: 1.7, damping: 0.14 }, { hertz: 0.55, damping: 0.09 }],
  footfall: 0.16,
  sidestep: 0.09,
  wind: 0.018,
} as const;

export const SWAY_FLOATS = 8;

export interface Knock {
  readonly at: Vec3;
  readonly strength: number;
}

export interface Timbers extends Embodied {
  readonly attend: (walker: WalkerState | null) => void;
  readonly expect: (position: Vec3) => void;
  readonly withDecks: (land: Ground) => Ground;
  readonly withDecksUnder: (land: Ground, standing: () => Vec3) => Ground;
  readonly kept: (walker: WalkerState, land: Ground) => WalkerState;
  readonly holds: (position: Vec3) => boolean;
  readonly step: (being: { readonly walker: WalkerState; readonly body: BodyPose; readonly bodyBefore: BodyPose; readonly steps: number } | null, land: Ground, wind: Vec3, seconds: number) => readonly Knock[];
  readonly follow: (step: RigidStep) => readonly Knock[];
  readonly sways: () => Float32Array<ArrayBuffer>;
  readonly boards: () => BoardsShown;
  readonly awake: () => number;
  readonly heavies: HeavyThings;
  readonly fallen: () => readonly Vec3[];
  readonly record: () => readonly FallenBoard[];
  readonly resume: (fallen: readonly FallenBoard[]) => void;
}

export interface FallenBoard {
  readonly index: number;
  readonly at: Vec3;
  readonly turn: Quaternion;
}

export interface BoardsShown {
  readonly rows: Float32Array<ArrayBuffer>;
  readonly count: number;
  readonly revision: number;
}

type Stage = 'laid' | 'cracking' | 'falling' | 'resting';

interface Board {
  readonly piece: Piece;
  readonly deck: number;
  readonly station: number;
  readonly outward: Vec3;
  stage: Stage;
  waits: number;
  motion: RigidMotion;
  body: BodyId | null;
}

interface Swing {
  readonly at: number[];
  readonly speed: number[];
}

const STILL: Pick<RigidMotion, 'velocity' | 'spin'> = { velocity: [0, 0, 0], spin: [0, 0, 0] };
const NEARBY = Math.cos(TIMBER_PLAY.nearby / PLANET.radius);

const LAST_BOARD = TIMBER.bridge.deep / 2 + TIMBER_PLAY.beforeTheEdge;
const meetsLanding = ({ kind }: Deck, past: number): boolean => kind === 'stair' && past < 0 && past > -TIMBER_PLAY.meetsLanding;
const isOnLastBoard = ({ kind }: Deck, past: number): boolean => (kind === 'bridge' || kind === 'ramp') && Math.abs(past) <= LAST_BOARD;
const isInside = (deck: Deck, { aside, past }: Floor): boolean => (past === 0 || isOnLastBoard(deck, past) || meetsLanding(deck, past)) && Math.abs(aside) <= deck.half;

function isKeptBeyond({ keeps }: Deck, { aside, past, station }: Floor): boolean {
  if (past !== 0) return past < 0 ? keeps.start : keeps.end;
  return (aside > 0 ? keeps.right : keeps.left)[station]!;
}

function outwardOf(deck: Deck | undefined, station: number): Vec3 {
  if (!deck || deck.kind !== 'stair') return [0, 0, 0];
  const middle = scale(deck.at.reduce<Vec3>((sum, at) => add(sum, at), [0, 0, 0]), 1 / deck.at.length);
  const across = deck.across[station]!;
  return dot(across, sub(deck.at[station]!, middle)) > 0 ? across : scale(across, -1);
}

const unitOf = (which: number): number => (Math.sin(which * 12.9898 + 4.1) * 43758.5453) % 1;

export function createTimbers(work: Timberwork): Timbers {
  const { decks } = work;
  const floors = timberFloors(decks);
  const swings = Array.from({ length: work.swaying }, (): Swing => ({ at: [0, 0, 0], speed: [0, 0, 0] }));
  const swayRows = new Float32Array(Math.max(1, work.swaying) * SWAY_FLOATS);
  const bridges = decks.flatMap((deck, index) => (deck.sways >= 0 ? [{ deck, index, middle: deck.at[Math.floor(deck.at.length / 2)]!, metres: distanceBetween(deck.at[0]!, deck.at.at(-1)!), across: deck.across[Math.floor(deck.at.length / 2)]! }] : []));
  bridges.forEach(({ deck, across }) => swayRows.set(across, deck.sways * SWAY_FLOATS + 4));
  const boards = work.loose.map(({ piece, deck, station, hasFallen }): Board => ({ piece, deck, station, outward: outwardOf(decks[deck], station), stage: hasFallen ? 'resting' : 'laid', waits: 0, motion: { at: piece.at, turn: piece.turn, ...STILL }, body: null }));
  const laidOn = new Map(boards.flatMap((board, index) => (board.stage === 'laid' ? [[board.deck * 4096 + board.station, index] as const] : [])));
  const rows = new Float32Array(Math.max(1, boards.length) * PIECE_FLOATS);
  boards.forEach(({ piece }, row) => packPiece(piece, rows, row));
  const moving = new Set<number>();
  let revision = 0;
  let level = -Infinity;
  let here: Vec3 = [0, 0, 0];
  let isGrounded = false;
  let isOnDeck = false;
  let isNear = false;
  let lastSteps = 0;
  let side = 1;
  let elapsed = 0;
  let ashore: Ground | undefined;
  let rigid = createRigidBodies();

  const liftOf = (deck: number, along: number): number => {
    const swing = swings[decks[deck]!.sways];
    return swing ? swing.at[0]! * Math.sin(Math.PI * along) + swing.at[1]! * Math.sin(2 * Math.PI * along) : 0;
  };
  const swayAt = (bridge: number, along: number, at: Vec3): Vec3 => {
    const [whole, halves, sideways] = swings[bridge]!.at;
    const bends = Math.sin(Math.PI * along);
    const first = bridge * SWAY_FLOATS + 4;
    return add(scale(normalize(at), whole! * bends + halves! * Math.sin(2 * Math.PI * along)), scale([swayRows[first]!, swayRows[first + 1]!, swayRows[first + 2]!], sideways! * bends));
  };
  const standing = timberBody(work, swayAt);
  const lying = new WeakMap<RigidMotion, LayeredBody>();
  const bodyOf = ({ motion, piece }: Board): LayeredBody => {
    const body = lying.get(motion) ?? timberPiece({ ...piece, at: motion.at, turn: motion.turn });
    lying.set(motion, body);
    return body;
  };
  let inReach: readonly { readonly body: LayeredBody; readonly swung: Piece | undefined }[] = [];
  const outside = (at: Vec3, within: number): number => {
    let least = standing.outside(at, within);
    for (const { body, swung } of inReach) {
      const clear = distanceBetween(at, body.middle) - body.reach - TIMBER_BODY.swings;
      if (clear < Math.min(least, within)) least = Math.min(least, body.outside(swung ? sub(at, swayAt(swung.sways, swung.share, swung.at)) : at, Math.min(least, within)));
    }
    return least;
  };
  const standingOn = (direction: Vec3, radius: number, within: number): Floor | undefined => floors.at(direction, liftOf).find((floor) => isInside(decks[floor.deck]!, floor) && Math.abs(floor.radius - radius) < within);
  const reachUp = (direction: Vec3): number => {
    if (!isGrounded) return TIMBER_PLAY.aloftReach;
    return dot(direction, here) > NEARBY ? STEP_UP : TIMBER_PLAY.headroom;
  };
  const deckRadius = (direction: Vec3): { readonly radius: number; readonly isRail: boolean; readonly kind: GroundKind } | undefined => {
    let best: number | undefined;
    let kind: GroundKind = 'wood';
    let rail: number | undefined;
    for (const floor of floors.at(direction, liftOf)) {
      const deck = decks[floor.deck]!;
      const over = floor.radius - level;
      if (isInside(deck, floor)) {
        if (over > reachUp(direction) || (best !== undefined && floor.radius <= best)) continue;
        best = floor.radius;
        kind = deck.isMeadow ? 'grass' : 'wood';
      } else if (isOnDeck && Math.abs(over) < TIMBER_PLAY.keptReach && isKeptBeyond(deck, floor)) rail = floor.radius;
    }
    if (best !== undefined) return { radius: best, isRail: false, kind };
    return rail === undefined ? undefined : { radius: rail, isRail: true, kind: 'wood' };
  };
  const settled = (walker: WalkerState): WalkerState => {
    const isDropping = isOnDeck && !walker.grounded && walker.ledge === null && walker.hold === null && walker.feat === 'none' && walker.fallSpeed >= 0 && walker.fallSpeed < TIMBER_PLAY.followsDown.slowerThan;
    if (!isDropping) return walker;
    const [radius, direction] = [length(walker.position), normalize(walker.position)];
    const floor = standingOn(direction, radius, TIMBER_PLAY.followsDown.within);
    return floor ? { ...walker, position: scale(direction, floor.radius), grounded: true, fallSpeed: 0 } : walker;
  };
  const isNearTimber = (at: Vec3): boolean => work.sites.some(({ middle, reach }) => distanceBetween(middle, at) < reach + TIMBER_PLAY.minds);
  const boardsRound = (at: Vec3): typeof inReach => work.sites
    .filter(({ middle, reach }) => distanceBetween(middle, at) < reach + TIMBER_PLAY.strays)
    .flatMap(({ firstBoard, endBoard }) => boards.slice(firstBoard, endBoard).filter(({ stage, motion }) => stage !== 'falling' && distanceBetween(motion.at, at) < TIMBER_PLAY.feltWithin))
    .map((board) => ({ body: bodyOf(board), swung: board.stage === 'resting' || board.piece.sways < 0 ? undefined : board.piece }));
  const attend = (walker: WalkerState | null): void => {
    level = walker ? length(walker.position) : -Infinity;
    here = walker ? normalize(walker.position) : [0, 0, 0];
    isGrounded = walker?.grounded === true && walker.ledge === null && walker.hold === null;
    isNear = walker !== null && isNearTimber(walker.position);
    inReach = isNear ? boardsRound(walker!.position) : [];
    isOnDeck = isNear && isGrounded && standingOn(here, level, TIMBER_PLAY.onIt) !== undefined;
  };

  const floorFor = (board: Board): FloorAt => {
    const homeRadius = length(board.piece.at);
    return (point) => {
      const radius = length(point);
      const direction = scale(point, 1 / radius);
      return floors.at(direction, liftOf).reduce((floor, each) => {
        const isOwn = each.deck === board.deck && each.radius > homeRadius - TIMBER_PLAY.clearsOwnDeck;
        return !isOwn && isInside(decks[each.deck]!, each) && each.radius < radius + 0.25 ? Math.max(floor, each.radius) : floor;
      }, ashore?.under(direction).radius ?? -Infinity);
    };
  };
  const wake = (index: number, motion: RigidMotion): BodyId | null => {
    const board = boards[index]!;
    if (board.body !== null) return board.body;
    if (!moving.has(index) && moving.size >= TIMBER_PLAY.mostAwake) return null;
    moving.add(index);
    [board.stage, board.motion, board.body] = ['falling', motion, rigid.add(boardPlan(motion, board.piece.half, floorFor(board)))];
    return board.body;
  };
  const layDown = (board: Board, body: BodyId): void => {
    rigid.remove(body);
    [board.stage, board.motion, board.body] = ['resting', { ...board.motion, ...STILL }, null];
  };
  const crack = (deck: number, station: number, after: number): void => {
    const index = laidOn.get(deck * 4096 + station);
    if (index === undefined || moving.size >= TIMBER_PLAY.mostAwake) return;
    laidOn.delete(deck * 4096 + station);
    moving.add(index);
    [boards[index]!.stage, boards[index]!.waits] = ['cracking', after];
  };
  const letGo = (index: number): void => {
    const board = boards[index]!;
    const deck = decks[board.deck]!;
    const { slips, drops } = TIMBER_PLAY;
    const up = normalize(board.piece.at);
    const along = deck.along[board.station]!;
    const at = add(board.piece.at, scale(up, liftOf(board.deck, board.station / (deck.at.length - 1))));
    const tips = unitOf(index) > 0 ? 1 : -1;
    const isStair = deck.kind === 'stair';
    const velocity = isStair ? add(scale(board.outward, slips.outward), scale(up, slips.up)) : scale(up, -0.2);
    const outerSide = dot(board.outward, deck.across[board.station]!) > 0 ? 1 : -1;
    wake(index, { ...STILL, at, turn: board.piece.turn, velocity, spin: scale(along, isStair ? outerSide * slips.spin : tips * drops.spin) });
  };
  const show = (index: number): void => {
    const { piece, motion } = boards[index]!;
    packPiece({ ...piece, at: motion.at, turn: motion.turn, sways: -1, share: 0 }, rows, index);
  };
  const swayBridges = (walker: WalkerState | null, hasStepped: boolean, wind: Vec3, seconds: number): void => {
    const floor = walker?.grounded ? standingOn(normalize(walker.position), length(walker.position), TIMBER_PLAY.onIt) : undefined;
    for (const { deck, index, middle, metres, across } of bridges) {
      if (walker && distanceBetween(middle, walker.position) > BRIDGE_SWAY.within + metres / 2) continue;
      const slower = Math.min(1, (BRIDGE_SWAY.slowsFrom / metres) ** BRIDGE_SWAY.slows);
      const swing = swings[deck.sways]!;
      const share = floor?.deck === index ? (floor.station + floor.share) / (deck.at.length - 1) : 0;
      const [whole, halves] = [Math.sin(Math.PI * share), Math.sin(2 * Math.PI * share)];
      const gust = dot(wind, across) * BRIDGE_SWAY.wind * (1 + 0.5 * Math.sin(elapsed * 1.3 + index));
      const rests = [-BRIDGE_SWAY.sinks * whole * whole, -BRIDGE_SWAY.tips * halves, Math.max(-0.12, Math.min(0.12, gust))];
      const kicks = hasStepped ? [-BRIDGE_SWAY.footfall * whole, -BRIDGE_SWAY.footfall * 0.6 * halves, side * BRIDGE_SWAY.sidestep * whole] : [0, 0, 0];
      BRIDGE_SWAY.modes.forEach(({ hertz, damping }, mode) => {
        const stiff = (2 * Math.PI * hertz * slower) ** 2;
        swing.speed[mode] = swing.speed[mode]! + kicks[mode]! + (stiff * (rests[mode]! - swing.at[mode]!) - 2 * damping * Math.sqrt(stiff) * swing.speed[mode]!) * seconds;
        swing.at[mode] = swing.at[mode]! + swing.speed[mode]! * seconds;
      });
      swayRows.set(swing.at, deck.sways * SWAY_FLOATS);
    }
  };
  const treadOn = (walker: WalkerState): void => {
    if (!walker.grounded) return;
    const floor = standingOn(normalize(walker.position), length(walker.position), TIMBER_PLAY.onIt);
    if (!floor) return;
    const station = Math.round(floor.station + floor.share);
    crack(floor.deck, station, TIMBER_PLAY.cracksFor);
    for (let away = 2; away <= TIMBER_PLAY.followsWithin; away++) {
      [station - away, station + away].forEach((other) => {
        if (Math.abs(unitOf(floor.deck * 97 + other)) < TIMBER_PLAY.followsAlong) crack(floor.deck, other, TIMBER_PLAY.cracksFor * (1 + away));
      });
    }
  };
  const shove = (walker: WalkerState, body: BodyPose, before: BodyPose, seconds: number): void => {
    boards.forEach((board, index) => {
      if (board.stage !== 'resting' && board.stage !== 'falling') return;
      if (distanceBetween(board.motion.at, walker.position) > TIMBER_PLAY.shovesWithin) return;
      const shoves = (['toeL', 'toeR', 'ankleL', 'ankleR'] as const).flatMap((joint) => {
        const radius = joint.startsWith('toe') ? TIMBER_PLAY.shoves.toe : TIMBER_PLAY.shoves.ankle;
        const shoved = shoveOn(board.motion, board.piece.half, { from: body[joint], velocity: scale(sub(body[joint], before[joint]), 1 / seconds), radius });
        return shoved ? [shoved] : [];
      });
      const awoken = shoves.length > 0 ? wake(index, board.motion) : null;
      if (awoken !== null) shoves.forEach(({ at, toward, speed }) => rigid.quicken(awoken, at, toward, speed));
    });
  };

  return {
    attend,
    expect: (position) => {
      [level, here, isGrounded, isOnDeck, isNear] = [length(position), normalize(position), true, false, isNearTimber(position)];
    },
    withDecks: (land) => ({
      ...land,
      ...(land.beneathTrees && {
        beneathTrees: (direction) => {
          const bare = land.beneathTrees!(direction);
          const deck = isNear ? deckRadius(normalize(direction)) : undefined;
          return deck && !deck.isRail && deck.radius > bare.radius ? { radius: deck.radius } : bare;
        },
      }),
      wood: { isPost: (direction) => land.wood?.isPost(direction) ?? false, ...(land.wood?.carries && { carries: land.wood.carries }), holds: (point) => (land.wood?.holds(point) ?? false) || (isNear && outside(point, TOUCHED_BODY.asksOnlySide) < 0) },
      freeAt: (point, within) => Math.min(land.freeAt?.(point, within) ?? within, isNear ? outside(point, within) : within),
      under: (direction) => {
        const bare = land.under(direction);
        const deck = isNear ? deckRadius(normalize(direction)) : undefined;
        if (!deck) return bare;
        return { radius: deck.isRail ? deck.radius : Math.max(bare.radius, deck.radius) };
      },
      mixAt: (direction) => {
        const deck = isOnDeck ? deckRadius(normalize(direction)) : undefined;
        return deck && deck.radius >= land.under(direction).radius ? PURE[deck.kind] : land.mixAt?.(direction) ?? PURE.rock;
      },
    }),
    withDecksUnder: (land, standing) => ({
      ...land,
      under: (direction) => {
        const bare = land.under(direction);
        const from = standing();
        if (!isNearTimber(from)) return bare;
        const highest = length(from) + STEP_UP;
        return floors.at(normalize(direction), liftOf).reduce((best, floor) => (isInside(decks[floor.deck]!, floor) && floor.radius <= highest && floor.radius > best.radius ? { radius: floor.radius } : best), bare);
      },
    }),
    kept: (stepped, land) => {
      const walker = settled(stepped);
      if (!isNear || !walker.grounded || walker.ledge !== null || walker.hold !== null) return walker;
      const radius = length(walker.position);
      const direction = scale(walker.position, 1 / radius);
      const around = floors.at(direction, liftOf).filter((floor) => Math.abs(floor.radius - radius) < TIMBER_PLAY.onIt);
      if (around.length === 0) return walker;
      const roomOn = (deck: Deck): number => deck.half - TIMBER_PLAY.keepsIn;
      const isFree = (floor: Floor): boolean => {
        const deck = decks[floor.deck]!;
        return isInside(deck, floor) && (Math.abs(floor.aside) <= roomOn(deck) || !isKeptBeyond(deck, floor));
      };
      if (around.some(isFree) || Math.abs(land.under(direction).radius - radius) < TIMBER_PLAY.onIt) return walker;
      const floor = around.find((each) => isKeptBeyond(decks[each.deck]!, each));
      if (!floor) return walker;
      const deck = decks[floor.deck]!;
      const over = Math.sign(floor.aside) * Math.max(0, Math.abs(floor.aside) - roomOn(deck));
      const moved = add(walker.position, add(scale(deck.across[floor.station]!, -over), scale(deck.along[floor.station]!, -floor.past)));
      return { ...walker, position: scale(normalize(moved), radius) };
    },
    holds: (position) => {
      const radius = length(position);
      return radius > 1 && standingOn(scale(position, 1 / radius), radius, TIMBER_PLAY.onIt) !== undefined;
    },
    step: (being, land, wind, seconds) => {
      elapsed += seconds;
      ashore = land;
      const hasStepped = being !== null && being.steps !== lastSteps;
      if (hasStepped) [lastSteps, side] = [being.steps, -side];
      swayBridges(being?.walker ?? null, hasStepped, wind, seconds);
      if (being && isNear) {
        treadOn(being.walker);
        shove(being.walker, being.body, being.bodyBefore, seconds);
      }
      const knocks: Knock[] = [];
      for (const index of moving) {
        const board = boards[index]!;
        if (board.stage !== 'cracking') continue;
        board.waits -= seconds;
        if (board.waits > 0) continue;
        knocks.push({ at: board.piece.at, strength: 0.45 });
        letGo(index);
      }
      return knocks;
    },
    follow: ({ impacts }) => {
      const knocks: Knock[] = [];
      for (const index of moving) {
        const board = boards[index]!;
        const { body } = board;
        if (body === null) continue;
        board.motion = rigid.motion(body);
        impacts.filter(({ one, other, speed }) => (one === body || other === body) && speed > TIMBER_PLAY.quietest).forEach(({ at, speed }) => knocks.push({ at, strength: speed / TIMBER_PLAY.loudest }));
        if (rigid.isAsleep(body) || (rigid.awakeFor(body) > LOOSE_BOARD.longest && rigid.isTouching(body))) {
          layDown(board, body);
          moving.delete(index);
        }
        show(index);
        revision += 1;
      }
      return knocks;
    },
    enter: (shared) => (rigid = shared),
    sways: () => swayRows,
    boards: () => ({ rows, count: boards.length, revision }),
    awake: () => moving.size,
    heavies: () => [...moving].flatMap((index) => {
      const { stage, motion, piece: { half } } = boards[index]!;
      return stage === 'falling' ? [heavyOf(motion, half, solidKilograms(half, TIMBER_PLAY.perCubicMetre))] : [];
    }),
    fallen: () => boards.filter(({ stage }) => stage === 'resting').map(({ motion }) => motion.at),
    record: () => boards.flatMap(({ stage, piece, motion: { at, turn } }, index) => (stage === 'resting' && at !== piece.at ? [{ index, at, turn }] : [])),
    resume: (fallen) => {
      fallen.filter(({ index }) => index in boards).forEach(({ index, at, turn }) => {
        const board = boards[index]!;
        laidOn.delete(board.deck * 4096 + board.station);
        [board.stage, board.motion] = ['resting', { ...STILL, at, turn }];
        show(index);
      });
      revision += 1;
    },
  };
}
