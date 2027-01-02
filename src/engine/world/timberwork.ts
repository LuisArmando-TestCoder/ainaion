/** @central Turns the planned stairs and bridges into timber: every plank, beam, post and rope as one box, and the decks one can walk on. The wood is old, so no two pieces lie quite straight, some rails hang and some boards are already gone. Boards that will give way are kept apart in `loose`, because they move. Each piece also carries how damp and how old its place is, asked a few times along the way and eased between, so nothing changes at a border. TIMBER holds how thick everything is and how worn. */
import { rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { joined, turnAbout, turnToBasis } from '../math/quaternion.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { LAID_ROPE, turnedShare } from '../mappings/geometry/index.ts';
import { easedToward, type Place, PLACELESS } from '../mappings/places/index.ts';
import type { RockModel } from './rock-shapes.ts';
import type { Rock } from './rocks.ts';
import { alongOf, bridgeEnds, type BridgePlan, chanceOf, levelAcross, onSpan, outwardOf, type RadiusAt, rockShapes, sagOver, stairAt, type StairPlan, TIMBER_PLAN, type TimberPlan } from './stair-plan.ts';

export const TIMBER = {
  board: { thick: 0.056, deep: 0.33, longer: 0.16, skews: 0.035, tilts: 0.022 },
  stringer: { wide: 0.08, tall: 0.17, inset: 0.14, under: 0.2, treads: 4 },
  post: { wide: 0.1, above: 1.02, below: 0.42, every: 4, leans: 0.035, reachesGround: 6.5 },
  rail: { wide: 0.055, tall: 0.09, height: 0.94, midHeight: 0.5, midThere: 0.62, broken: 0.13 },
  joist: { wide: 0.11, tall: 0.13, into: 0.45, strutDrop: 1.35, strut: 0.085 },
  bridge: { pitch: 0.31, deep: 0.265, thick: 0.045, gone: 0.06, handHeight: 1.02, handSag: 0.35, handOut: 0.1, handRope: 0.03, footRope: 0.026, tie: 0.011, tieEvery: 4, knot: { wide: 0.07, long: 0.064 }, ropeEvery: 2, postTall: 1.32, post: 0.15, peg: { back: 0.7, out: 0.4, drop: 0.7 } },
  way: { half: 0.62, before: 2.6, after: 1.2 },
  ramp: { from: 0.06, slope: 0.3, longest: 3, step: 0.1, edge: 0.35, keepsOff: 0.4, into: 0.03, pitch: 0.29 },
  loose: { stair: 0.13, bridge: 0.16, firstTread: 6 },
  fallen: { perStair: 7, from: 0.8, to: 4.2 },
  fineWithin: 95,
  siteMetres: 32,
  farFrom: 120,
  farEvery: 8,
} as const;

export const MATTER_OF = { board: 0, beam: 1, rope: 2, lashing: 3, coil: 4 } as const;
export type TimberMatter = keyof typeof MATTER_OF;

export type PieceWeather = Pick<Place, 'damp' | 'aged'>;
export type PlaceAt = (up: Vec3) => Place;

export interface Piece {
  readonly at: Vec3;
  readonly turn: Quaternion;
  readonly half: Vec3;
  readonly matter: TimberMatter;
  readonly tone: number;
  readonly sways: number;
  readonly share: number;
  readonly isFine: boolean;
  readonly isFar: boolean;
  readonly place: PieceWeather;
}

export type DeckKind = 'stair' | 'landing' | 'bridge' | 'ramp';

export interface Deck {
  readonly kind: DeckKind;
  readonly at: readonly Vec3[];
  readonly along: readonly Vec3[];
  readonly across: readonly Vec3[];
  readonly half: number;
  readonly isStepped: boolean;
  readonly isMeadow?: boolean;
  readonly keeps: { readonly right: readonly boolean[]; readonly left: readonly boolean[]; readonly start: boolean; readonly end: boolean };
  readonly sways: number;
}

export interface LooseBoard {
  readonly piece: Piece;
  readonly deck: number;
  readonly station: number;
  readonly hasFallen: boolean;
}

export interface StairFoot {
  readonly at: Vec3;
  readonly toward: Vec3;
  readonly rock: Vec3;
  readonly turns: number;
}

export interface TimberSite {
  readonly middle: Vec3;
  readonly reach: number;
  readonly first: number;
  readonly firstFine: number;
  readonly end: number;
  readonly endFar: number;
  readonly firstBoard: number;
  readonly endBoard: number;
}

export interface Timberwork {
  readonly decks: readonly Deck[];
  readonly pieces: readonly Piece[];
  readonly sites: readonly TimberSite[];
  readonly loose: readonly LooseBoard[];
  readonly feet: readonly StairFoot[];
  readonly swaying: number;
}

const { stair: STAIR, landing: LANDING } = TIMBER_PLAN;
const AT_REST = -1;

interface Yard {
  readonly pieces: Piece[];
  readonly put: (piece: Partial<Piece> & Pick<Piece, 'at' | 'turn' | 'half' | 'matter'>) => Piece;
  readonly chance: () => number;
}

function openYard(which: number): Yard {
  const pieces: Piece[] = [];
  let drawn = 0;
  const chance = (): number => chanceOf(which, drawn++, 3);
  return {
    pieces,
    chance,
    put: (piece) => {
      const whole = { tone: chance(), sways: AT_REST, share: 0, isFine: false, isFar: false, place: PLACELESS, ...piece };
      pieces.push(whole);
      return whole;
    },
  };
}

const basis = (x: Vec3, y: Vec3): Quaternion => turnToBasis(x, y, cross(x, y));

function levelled(along: Vec3, up: Vec3): Quaternion {
  const z = normalize(along);
  const x = normalize(cross(up, z));
  return basis(x, cross(z, x));
}

type Beam = Pick<Piece, 'at' | 'turn' | 'half'>;

export function beamBetween(from: Vec3, to: Vec3, wide: number, tall: number, up: Vec3): Beam {
  const along = sub(to, from);
  return { at: mix(from, to, 0.5), turn: levelled(along, up), half: [wide / 2, tall / 2, length(along) / 2] };
}

const jitter = (yard: Yard, most: number): number => (yard.chance() * 2 - 1) * most;

function boardAt(yard: Yard, on: Vec3, along: Vec3, half: readonly [wide: number, thick: number, deep: number]): Beam {
  const up = normalize(on);
  const { skews, tilts } = TIMBER.board;
  const flat = levelled(tangentPart(along, up), up);
  const turn = joined(joined(flat, turnAbout([0, 1, 0], jitter(yard, skews))), turnAbout([0, 0, 1], jitter(yard, tilts)));
  return { at: add(on, scale(up, -half[1] - yard.chance() * 0.008)), turn, half };
}

interface Built {
  readonly decks: readonly Omit<Deck, 'sways'>[];
  readonly yard: Yard;
  readonly loose: readonly Omit<LooseBoard, 'hasFallen'>[];
  readonly parts: number;
}

function runsOf(count: number, chance: () => number, share: number, longest: number): readonly boolean[] {
  const kept = new Array<boolean>(count).fill(true);
  for (let index = 0; index < count; index += longest) {
    if (chance() >= share) continue;
    for (let beside = index; beside < Math.min(count, index + longest); beside++) kept[beside] = false;
  }
  return kept;
}

function looseAmong(count: number, chance: () => number, share: number, from: number): ReadonlySet<number> {
  const chosen = new Set<number>();
  for (let index = from; index < count - 2; index++) if (!chosen.has(index - 1) && chance() < share) chosen.add(index);
  return chosen;
}

function stairTimber(plan: StairPlan, which: number, radiusAt: RadiusAt): Built {
  const yard = openYard(which);
  const { shape, hand, treads } = plan;
  const { board, stringer, post, rail, joist } = TIMBER;
  const at = treads.map(({ bearing, out, height }) => shape.pointOn(bearing, out, height));
  const ups = at.map(normalize);
  const along = treads.map(({ bearing }, index) => normalize(tangentPart(index > 0 && index < at.length - 1 ? sub(at[index + 1]!, at[index - 1]!) : alongOf(shape, bearing, hand), ups[index]!)));
  const across = along.map((toward, index) => levelAcross(toward, ups[index]!));
  const outward = across.map((aside, index) => scale(aside, dot(aside, outwardOf(shape, treads[index]!.bearing)) > 0 ? 1 : -1));
  const half = STAIR.wide / 2;
  const count = at.length;
  const beside = (index: number, side: number, over: number): Vec3 => add(at[index]!, add(scale(outward[index]!, side), scale(ups[index]!, over)));
  const landUnder = (point: Vec3): number => length(point) - radiusAt(normalize(point));
  const loose = looseAmong(count, yard.chance, TIMBER.loose.stair, TIMBER.loose.firstTread);
  const looseBoards: Omit<LooseBoard, 'hasFallen'>[] = [];

  at.forEach((on, index) => {
    const laid = boardAt(yard, add(on, scale(outward[index]!, jitter(yard, 0.05))), along[index]!, [half + board.longer * (0.2 + 0.5 * yard.chance()), board.thick / 2, board.deep / 2]);
    if (!loose.has(index)) yard.put({ ...laid, matter: 'board' });
    else looseBoards.push({ deck: 0, station: index, piece: { ...laid, matter: 'board', tone: yard.chance(), sways: AT_REST, share: 0, isFine: false, isFar: false, place: PLACELESS } });
  });
  for (let index = 0; index < count - 1; index += stringer.treads) {
    const next = Math.min(count - 1, index + stringer.treads);
    [-1, 0, 1].forEach((side) => {
      const reach = side * (half - stringer.inset);
      const [from, to] = [beside(index, reach, -stringer.under), beside(next, reach, -stringer.under)];
      yard.put({ ...beamBetween(from, add(to, scale(normalize(sub(to, from)), 0.12)), stringer.wide, stringer.tall, ups[index]!), matter: 'beam', isFine: side === 0 });
    });
  }

  const railed = runsOf(Math.ceil(count / post.every) + 1, yard.chance, rail.broken, 1);
  const posts: { readonly index: number; readonly top: Vec3; readonly foot: Vec3 }[] = [];
  const postIndices = Array.from({ length: Math.ceil(count / post.every) }, (_, step) => step * post.every).filter((index) => index < count - 2);
  postIndices.forEach((index) => {
    const outer = half + post.wide * 0.6;
    const over = landUnder(beside(index, outer, 0));
    const isGrounded = over < post.reachesGround;
    const lean = add(scale(along[index]!, jitter(yard, post.leans)), scale(outward[index]!, jitter(yard, post.leans)));
    const top = add(beside(index, outer, post.above + jitter(yard, 0.05)), scale(lean, post.above));
    const foot = beside(index, outer, isGrounded ? -over - 0.35 : -post.below);
    posts.push({ index, top, foot });
    yard.put({ ...beamBetween(foot, top, post.wide, post.wide * (0.9 + 0.2 * yard.chance()), along[index]!), matter: 'beam' });
    yard.put({ ...beamBetween(beside(index, outer, rail.height - 0.09), beside(index, outer, rail.height + 0.05), post.wide * 1.22, post.wide * 1.22, along[index]!), matter: 'lashing', isFine: true });
    const { height, bearing, out } = treads[index]!;
    const stoneAt = shape.outFrom(Math.max(0, height - 0.3), bearing);
    const under = -stringer.under - stringer.tall / 2 - joist.tall / 2;
    const reachIn = Math.min(half + 1.2, out - stoneAt + joist.into);
    yard.put({ ...beamBetween(beside(index, outer + 0.12, under), beside(index, -reachIn, under + jitter(yard, 0.04)), joist.wide, joist.tall, ups[index]!), matter: 'beam' });
    const lower = shape.outFrom(Math.max(0, height - joist.strutDrop - 0.5), bearing);
    if (!isGrounded) yard.put({ ...beamBetween(beside(index, half - 0.2, under - 0.05), beside(index, -Math.min(half + 1, out - lower + 0.3), under - joist.strutDrop), joist.strut, joist.strut, ups[index]!), matter: 'beam', isFine: false });
    else if (landUnder(beside(index, -half, 0)) > 0.6) yard.put({ ...beamBetween(beside(index, -half + 0.05, -landUnder(beside(index, -half, 0)) - 0.3), beside(index, -half + 0.05, under), post.wide, post.wide, along[index]!), matter: 'beam' });
  });
  posts.slice(1).forEach((lower, step) => {
    const upper = posts[step]!;
    const onPost = ({ index, top }: (typeof posts)[number], height: number): Vec3 => add(beside(index, half + post.wide * 0.6 - post.wide * 0.55, height), scale(sub(top, beside(index, half + post.wide * 0.6, post.above)), height / post.above));
    const whole = railed[step]!;
    const drop = whole ? jitter(yard, 0.03) : -0.5 - 0.25 * yard.chance();
    const [from, to] = [onPost(upper, rail.height + 0.02), add(onPost(lower, rail.height + drop), scale(along[lower.index]!, 0.08))];
    yard.put({ ...beamBetween(from, whole ? to : mix(from, to, 0.72), rail.wide, rail.tall, ups[lower.index]!), matter: 'beam' });
    if (whole && yard.chance() < rail.midThere) yard.put({ ...beamBetween(onPost(upper, rail.midHeight + jitter(yard, 0.05)), onPost(lower, rail.midHeight + jitter(yard, 0.05)), rail.wide * 0.8, rail.tall * 0.8, ups[lower.index]!), matter: 'beam', isFine: true });
  });

  const outerIsRight = dot(outward[0]!, across[0]!) > 0;
  const lowTreads = count - 5;
  const guarded = at.map((_, index) => index < lowTreads && (railed[Math.min(posts.length - 2, Math.floor(index / post.every))] ?? true));
  const walled = at.map((_, index) => index < lowTreads);
  const stairs: Omit<Deck, 'sways'> = { kind: 'stair', at, along, across, half, isStepped: true, keeps: { right: outerIsRight ? guarded : walled, left: outerIsRight ? walled : guarded, start: false, end: false } };
  return { decks: [stairs, landingTimber(plan, yard)], yard, loose: looseBoards, parts: 1 };
}

function landingTimber({ shape, hand, landing: { outer, ...rest }, treads }: StairPlan, yard: Yard): Omit<Deck, 'sways'> {
  const landing = { ...rest, outer: Math.max(outer, treads[0]!.out + STAIR.wide / 2) };
  const { board, post, rail, joist } = TIMBER;
  const middle = (landing.outer + landing.inner) / 2;
  const half = (landing.outer - landing.inner) / 2;
  const centre = shape.pointOn(landing.bearing, middle, landing.height);
  const up = normalize(centre);
  const along = normalize(tangentPart(alongOf(shape, landing.bearing, hand), up));
  const outward = normalize(tangentPart(outwardOf(shape, landing.bearing), up));
  const spot = (onward: number, out: number, over: number): Vec3 => add(centre, add(add(scale(along, onward), scale(outward, out)), scale(up, over)));
  const reach = LANDING.along / 2;
  const boards = Math.round(LANDING.along / 0.29);
  for (let index = 0; index < boards; index++) {
    const onward = -reach + ((index + 0.5) * LANDING.along) / boards;
    yard.put({ ...boardAt(yard, spot(onward, jitter(yard, 0.06), 0), along, [half + 0.05 * yard.chance(), board.thick / 2, 0.128]), matter: 'board' });
  }
  [-0.8, 0, 0.8].forEach((share) => {
    const under = -board.thick - joist.tall / 2;
    yard.put({ ...beamBetween(spot(share * reach, -half + 0.3, under), spot(share * reach, half + 0.12, under), joist.wide, joist.tall, up), matter: 'beam' });
    yard.put({ ...beamBetween(spot(share * reach, half - 0.25, under - 0.05), spot(share * reach, half - STAIR.wide - 0.75, under - joist.strutDrop * 1.2), joist.strut, joist.strut, up), matter: 'beam' });
  });
  const corners = [spot(-reach + 0.05, landing.inner + 1.1 - middle, 0), spot(-reach + 0.05, half - 0.05, 0), spot(reach - 0.05, half - 0.05, 0)];
  const tops = corners.map((corner) => add(corner, add(scale(up, post.above + 0.08), add(scale(along, jitter(yard, 0.04)), scale(outward, jitter(yard, 0.04))))));
  corners.forEach((corner, index) => {
    yard.put({ ...beamBetween(add(corner, scale(up, -0.45)), tops[index]!, post.wide * 1.1, post.wide * 1.1, along), matter: 'beam' });
    yard.put({ ...beamBetween(add(corner, scale(up, rail.height - 0.08)), add(corner, scale(up, rail.height + 0.05)), post.wide * 1.35, post.wide * 1.35, along), matter: 'lashing', isFine: true });
  });
  [0, 1].forEach((from) => [rail.height, rail.midHeight].forEach((height) => yard.put({ ...beamBetween(add(corners[from]!, scale(up, height)), add(corners[from + 1]!, scale(up, height + jitter(yard, 0.04))), rail.wide, rail.tall, up), matter: 'beam', isFine: height === rail.midHeight })));
  const across = levelAcross(along, up);
  const isOuterRight = dot(across, outward) > 0;
  const stations = [-1, 0, 1].map((side) => spot(side * reach, 0, 0));
  const all = stations.map(() => true);
  const none = stations.map(() => false);
  return { kind: 'landing', at: stations, along: stations.map(() => along), across: stations.map(() => across), half, isStepped: false, keeps: { right: isOuterRight ? all : none, left: isOuterRight ? none : all, start: true, end: true } };
}

interface Way {
  readonly at: Vec3;
  readonly back: Vec3;
}

const isInWay = (point: Vec3, { at, back }: Way): boolean => {
  const { half, before, after } = TIMBER.way;
  const from = sub(point, at);
  const metres = dot(from, back);
  return metres > -after && metres < before && Math.abs(dot(from, levelAcross(back, normalize(at)))) < half && Math.abs(dot(from, normalize(at))) < before;
};

function pegBeside(root: Vec3, back: Vec3, outward: Vec3, radiusAt: RadiusAt, ways: readonly Way[]): Vec3 | undefined {
  const { back: behind, out, drop } = TIMBER.bridge.peg;
  return [out, 0].map((aside) => {
    const direction = normalize(add(root, add(scale(back, behind), scale(outward, aside))));
    return scale(direction, radiusAt(direction) + 0.1);
  }).find((peg) => length(peg) > length(root) - drop && !ways.some((way) => [0, 0.35, 0.7, 1].some((share) => isInWay(mix(peg, root, share), way))));
}

function rampTimber(end: Vec3, back: Vec3, half: number, yard: Yard, radiusAt: RadiusAt, share: number): Omit<Deck, 'sways'> | undefined {
  const { ramp, bridge } = TIMBER;
  const landAt = (metres: number): number => radiusAt(normalize(add(end, scale(back, metres))));
  if (length(end) - landAt(ramp.step) < ramp.from) return undefined;
  let metres: number = ramp.step;
  while (metres < ramp.longest && length(end) - metres * ramp.slope > landAt(metres) && landAt(metres + ramp.keepsOff) > landAt(metres) - ramp.edge) metres += ramp.step;
  const low = scale(normalize(add(end, scale(back, metres))), landAt(metres) + ramp.into);
  const count = Math.max(2, Math.round(metres / ramp.pitch));
  const at = Array.from({ length: count + 1 }, (_, index) => scale(normalize(mix(low, end, index / count)), length(low) + ((length(end) - length(low)) * index) / count));
  const ups = at.map(normalize);
  const along = ups.map((up) => normalize(tangentPart(scale(back, -1), up)));
  const slope = normalize(sub(end, low));
  const across = along.map((toward, index) => levelAcross(toward, ups[index]!));
  at.slice(1).forEach((on, index) => {
    const x = scale(across[index]!, -1);
    const turn = joined(basis(x, cross(slope, x)), turnAbout([0, 1, 0], jitter(yard, 0.03)));
    yard.put({ at: add(mix(at[index]!, on, 0.5), scale(ups[index]!, -bridge.thick / 2)), turn, half: [half + 0.06 * yard.chance(), bridge.thick / 2, bridge.deep / 2], matter: 'board', share });
  });
  const none = at.map(() => false);
  return { kind: 'ramp', at, along, across, half, isStepped: false, keeps: { right: none, left: none, start: false, end: false } };
}

function bridgeTimber({ from, to }: BridgePlan, which: number, sways: number, radiusAt: RadiusAt, ways: readonly Way[]): Built {
  const yard = openYard(which);
  const { bridge } = TIMBER;
  const ends = bridgeEnds({ from, to }, radiusAt);
  const metres = distanceBetween(...ends);
  const count = Math.max(8, Math.round(metres / bridge.pitch));
  const half = TIMBER_PLAN.bridge.wide / 2;
  const deep = sagOver(metres);
  const at = Array.from({ length: count + 1 }, (_, index) => onSpan({ from: ends[0], to: ends[1] }, deep, index / count));
  const ups = at.map(normalize);
  const along = at.map((_, index) => normalize(tangentPart(sub(at[Math.min(count, index + 1)]!, at[Math.max(0, index - 1)]!), ups[index]!)));
  const slope = at.map((_, index) => normalize(sub(at[Math.min(count, index + 1)]!, at[Math.max(0, index - 1)]!)));
  const across = along.map((toward, index) => levelAcross(toward, ups[index]!));
  const loose = looseAmong(count, yard.chance, TIMBER.loose.bridge, 3);
  const looseBoards: Omit<LooseBoard, 'hasFallen'>[] = [];
  at.forEach((on, index) => {
    const isGone = index > 2 && index < count - 2 && !loose.has(index) && !loose.has(index - 1) && yard.chance() < bridge.gone;
    if (isGone) return;
    const wide = half + 0.08 * yard.chance();
    const x = across[index]!;
    const turn = joined(joined(basis(scale(x, -1), cross(slope[index]!, scale(x, -1))), turnAbout([0, 1, 0], jitter(yard, 0.05))), turnAbout([0, 0, 1], jitter(yard, 0.02)));
    const laid = { at: add(on, add(scale(ups[index]!, -bridge.thick / 2), scale(x, jitter(yard, 0.05)))), turn, half: [wide, bridge.thick / 2, bridge.deep / 2] as Vec3, matter: 'board' as const, sways, share: index / count };
    if (loose.has(index)) looseBoards.push({ deck: 0, station: index, piece: { ...laid, tone: yard.chance(), isFine: false, isFar: false, place: PLACELESS } });
    else yard.put(laid);
  });
  const hand = (side: number, index: number): Vec3 => {
    const share = index / count;
    const over = bridge.handHeight + bridge.handSag * 0.35 * (1 - 4 * share * (1 - share));
    return add(at[index]!, add(scale(across[index]!, side * (half + bridge.handOut)), scale(ups[index]!, over)));
  };
  const foot = (side: number, index: number): Vec3 => add(at[index]!, add(scale(across[index]!, side * (half - 0.1)), scale(ups[index]!, -bridge.thick - bridge.footRope * 0.4)));
  const rope = (a: Vec3, b: Vec3, thick: number, share: number, up: Vec3, isFine = false): void => {
    const laid = beamBetween(a, b, thick * 2, thick * 2, up);
    const runs = distanceBetween(a, b) * ((share * count) / bridge.ropeEvery);
    yard.put({ ...laid, matter: 'rope', sways, share, isFine, ...(isFine ? {} : { tone: turnedShare(LAID_ROPE, thick, runs) }) });
  };
  const knot = (on: Vec3, along: Vec3, share: number, up: Vec3): void => {
    const reach = scale(along, bridge.knot.long / 2);
    yard.put({ ...beamBetween(sub(on, reach), add(on, reach), bridge.knot.wide, bridge.knot.wide, up), matter: 'coil', sways, share, isFine: true });
  };
  [-1, 1].forEach((side) => {
    for (let index = 0; index < count; index += bridge.ropeEvery) {
      const next = Math.min(count, index + bridge.ropeEvery);
      const share = (index + next) / 2 / count;
      rope(hand(side, index), hand(side, next), bridge.handRope, share, ups[index]!);
      rope(foot(side, index), foot(side, next), bridge.footRope, share, ups[index]!);
    }
    for (let index = bridge.tieEvery; index < count - 1; index += bridge.tieEvery) {
      rope(foot(side, index), hand(side, index), bridge.tie, index / count, along[index]!, true);
      knot(hand(side, index), slope[index]!, index / count, ups[index]!);
      if (yard.chance() < 0.55) rope(foot(side, index), hand(side, Math.min(count, index + bridge.tieEvery)), bridge.tie, (index + bridge.tieEvery / 2) / count, along[index]!, true);
    }
    [0, count].forEach((index) => {
      const back = scale(along[index]!, index === 0 ? -1 : 1);
      const root = add(at[index]!, scale(across[index]!, side * (half + bridge.handOut)));
      const top = add(root, add(scale(ups[index]!, bridge.postTall), scale(back, 0.16)));
      yard.put({ ...beamBetween(add(root, scale(ups[index]!, -0.7)), top, bridge.post, bridge.post, back), matter: 'beam', share: index / count });
      [bridge.handHeight + bridge.handSag * 0.35, 0.02].forEach((height) => yard.put({ ...beamBetween(add(root, scale(ups[index]!, height - 0.08)), add(root, add(scale(ups[index]!, height + 0.09), scale(back, 0.02))), bridge.post * 1.25, bridge.post * 1.25, back), matter: 'lashing', share: index / count }));
      const peg = pegBeside(root, back, scale(across[index]!, side), radiusAt, ways);
      if (!peg) return;
      yard.put({ ...beamBetween(add(root, scale(ups[index]!, bridge.handHeight + 0.14)), peg, bridge.footRope * 2, bridge.footRope * 2, ups[index]!), matter: 'rope', share: index / count });
      yard.put({ ...beamBetween(add(peg, scale(ups[index]!, -0.6)), add(peg, add(scale(ups[index]!, 0.22), scale(back, 0.12))), 0.08, 0.08, back), matter: 'beam', share: index / count });
    });
  });
  for (let index = 0; index < count; index += TIMBER.farEvery) {
    const next = Math.min(count, index + TIMBER.farEvery);
    const far = { sways, share: (index + next) / 2 / count, tone: 0.5, isFar: true };
    const under = (station: number): Vec3 => add(at[station]!, scale(ups[station]!, -bridge.thick / 2));
    yard.put({ ...beamBetween(under(index), under(next), half * 2, bridge.thick, ups[index]!), matter: 'board', ...far });
    [-1, 1].forEach((side) => yard.put({ ...beamBetween(hand(side, index), hand(side, next), bridge.handRope * 2, bridge.handRope * 2, ups[index]!), matter: 'rope', ...far }));
  }
  const kept = at.map(() => true);
  const ramps = [0, count].flatMap((index) => rampTimber(at[index]!, scale(along[index]!, index === 0 ? -1 : 1), half, yard, radiusAt, index / count) ?? []);
  return { decks: [{ kind: 'bridge', at, along, across, half, isStepped: false, keeps: { right: kept, left: kept, start: false, end: false } }, ...ramps], yard, loose: looseBoards, parts: Math.ceil(metres / TIMBER.siteMetres) };
}

const roundTurns = (treads: StairPlan['treads']): number => treads.slice(1).reduce((sum, { bearing }, index) => sum + Math.abs(Math.atan2(Math.sin(bearing - treads[index]!.bearing), Math.cos(bearing - treads[index]!.bearing))), 0) / (2 * Math.PI);

function footOf({ shape, treads, hand }: StairPlan): StairFoot {
  const last = treads.at(-1)!;
  const at = shape.pointOn(last.bearing, last.out, last.height);
  const away = alongOf(shape, last.bearing, hand);
  return { at: normalize(add(at, scale(away, STAIR.footRoom * 1.6))), toward: scale(away, -1), rock: shape.rock.up, turns: roundTurns(treads) };
}

function fallenBoards(plan: StairPlan, which: number, radiusAt: RadiusAt): readonly LooseBoard[] {
  const yard = openYard(which + 5000);
  const { shape, treads, hand } = plan;
  return Array.from({ length: TIMBER.fallen.perStair }, (): LooseBoard => {
    const tread = treads[treads.length - 1 - Math.floor(yard.chance() * 34)]!;
    const out = tread.out + STAIR.wide / 2 + TIMBER.fallen.from + (TIMBER.fallen.to - TIMBER.fallen.from) * yard.chance();
    const direction = normalize(shape.pointOn(tread.bearing + hand * 0.25 * yard.chance(), out, 0));
    const heading = alongOf(shape, tread.bearing + 6 * yard.chance(), 1);
    const ahead = normalize(tangentPart(heading, direction));
    const aside = cross(ahead, direction);
    const onGround = (onward: number, side: number): Vec3 => {
      const spot = normalize(add(scale(direction, radiusAt(direction)), add(scale(ahead, onward), scale(aside, side))));
      return scale(spot, radiusAt(spot));
    };
    const [z, x] = [sub(onGround(0.12, 0), onGround(-0.12, 0)), sub(onGround(0, 0.6), onGround(0, -0.6))];
    const y = normalize(cross(z, x));
    const up = dot(y, direction) < 0 ? scale(y, -1) : y;
    const half: Vec3 = [STAIR.wide / 2, TIMBER.board.thick / 2, TIMBER.board.deep / 2];
    return { deck: AT_REST, station: 0, hasFallen: true, piece: { at: add(mix(onGround(0, 0.6), onGround(0, -0.6), 0.5), scale(up, half[1])), turn: levelled(z, up), half, matter: 'board', tone: yard.chance(), sways: AT_REST, share: 0, isFine: false, isFar: false, place: PLACELESS } };
  });
}

function siteOf(pieces: readonly Piece[], first: number, boards: readonly [first: number, end: number]): TimberSite {
  const middle = scale(pieces.reduce<Vec3>((sum, { at }) => add(sum, at), [0, 0, 0]), 1 / pieces.length);
  const reach = pieces.reduce((farthest, { at, half }) => Math.max(farthest, length(sub(at, middle)) + length(half)), 0);
  return { middle, reach, first, firstFine: first + pieces.filter(({ isFine, isFar }) => !isFine && !isFar).length, end: first + pieces.filter(({ isFar }) => !isFar).length, endFar: first + pieces.length, firstBoard: boards[0], endBoard: boards[1] };
}

function placeAlong({ decks, parts }: Built, placeAt: PlaceAt): (share: number) => Place {
  const { at } = decks[0]!;
  const told = Array.from({ length: parts + 1 }, (_, stop) => placeAt(normalize(at[Math.round((stop / parts) * (at.length - 1))]!)));
  return (share) => {
    const stop = Math.min(parts - 1, Math.floor(share * parts));
    return easedToward(told[stop]!, told[stop + 1]!, share * parts - stop);
  };
}

export function buildTimber(plan: TimberPlan, rocks: readonly Rock[], models: readonly RockModel[], radiusAt: RadiusAt, placeAt: PlaceAt = () => PLACELESS): Timberwork {
  const shapeOf = rockShapes(models);
  const stairs = plan.stairs.map((seat) => stairAt(shapeOf(rocks[seat.rock]!), seat));
  const bridgeWays = plan.bridges.flatMap((bridge): readonly Way[] => {
    const [start, end] = bridgeEnds(bridge, radiusAt);
    const back = (at: Vec3, from: Vec3): Way => ({ at, back: normalize(tangentPart(sub(at, from), normalize(at))) });
    return [back(start, end), back(end, start)];
  });
  const landingWays = stairs.map(({ shape, landing }): Way => ({ at: shape.pointOn(landing.bearing, landing.inner, landing.height), back: scale(outwardOf(shape, landing.bearing), -1) }));
  const built = [...stairs.map((stair, index) => stairTimber(stair, index, radiusAt)), ...plan.bridges.map((bridge, index) => bridgeTimber(bridge, 1000 + index, index, radiusAt, bridgeWays.filter((_, way) => way >> 1 !== index).concat(landingWays)))];
  const decks: Deck[] = [];
  const pieces: Piece[] = [];
  const sites: TimberSite[] = [];
  const loose: LooseBoard[] = [];
  built.forEach((work, index) => {
    const stair = stairs[index];
    const placeOn = placeAlong(work, placeAt);
    const settled = (piece: Piece): Piece => ({ ...piece, place: placeOn(piece.share) });
    const partOf = ({ share }: Piece): number => Math.min(work.parts - 1, Math.floor(share * work.parts));
    for (let part = 0; part < work.parts; part++) {
      const here = work.yard.pieces.filter((piece) => partOf(piece) === part).map(settled);
      const firstBoard = loose.length;
      loose.push(...work.loose.filter(({ piece }) => partOf(piece) === part).map((board) => ({ ...board, piece: settled(board.piece), deck: board.deck + decks.length, hasFallen: false })));
      if (stair) loose.push(...fallenBoards(stair, index, radiusAt).map((board) => ({ ...board, piece: settled(board.piece) })));
      const sorted = [...here.filter(({ isFine, isFar }) => !isFine && !isFar), ...here.filter(({ isFine }) => isFine), ...here.filter(({ isFar }) => isFar)];
      sites.push(siteOf(sorted, pieces.length, [firstBoard, loose.length]));
      pieces.push(...sorted);
    }
    decks.push(...work.decks.map((deck) => ({ ...deck, sways: deck.kind === 'bridge' ? index - stairs.length : AT_REST })));
  });
  return { decks, pieces, sites, loose, feet: stairs.map(footOf), swaying: plan.bridges.length };
}

export const PIECE_FLOATS = 16;

export function packPiece({ at, turn, half, matter, tone, sways, share, place }: Piece, target: Float32Array, row: number): void {
  target.set([...at, tone, ...turn, ...half, MATTER_OF[matter], sways, share, place.damp, place.aged], row * PIECE_FLOATS);
}

export function packPieces(pieces: readonly Piece[]): Float32Array<ArrayBuffer> {
  const packed = new Float32Array(pieces.length * PIECE_FLOATS);
  pieces.forEach((piece, row) => packPiece(piece, packed, row));
  return packed;
}

export const cornerOf = ({ at, turn, half }: Beam, x: number, y: number, z: number): Vec3 => add(at, rotateByQuaternion(turn, [half[0] * x, half[1] * y, half[2] * z]));
