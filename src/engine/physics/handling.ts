/** @central Taking small things up and putting them down. What may be taken, and where it may stand, the thing and the table say themselves (mappings/levels): nothing here knows a cup from a book. He walks up to the thing, bows as far as his arm needs, closes his hand round it, comes up with it and carries it level before him; he puts it down the same way, on the nearest free spot of the table he stands at. A thing is where its home is until somebody moves it, and it is drawn from `rows`, one for each thing in the order of its place. `lying`, `moved` and `place` tell and take the same as whole numbers, for the people who share the world. Whoever carries something to drink (`drink` of the thing) takes a sip of it with `sip` (sipping.ts), and it is never used up. If he needs both hands for something else, or carries a thing out of its place, it goes back to where it last stood. */
import { hurried } from '../math/patience.ts';
import type { Restore } from '../math/restore.ts';
import { type BowTo, bowingStance, bowTo } from '../anim/bowing.ts';
import { type ArmHold, armOf, turnedToward, turnsHolding, withArmsHolding } from '../anim/holding.ts';
import { reachedPose, type Reached } from '../anim/reaching.ts';
import type { BodyPose, Side } from '../body/anatomy.ts';
import { type ArmTurns, barInHand, mixedTurns } from '../body/arm-joints.ts';
import { supportingShape } from '../body/book-grip.ts';
import { gripAround } from '../body/grip.ts';
import type { HandShape } from '../body/hands.ts';
import { turnToBasis } from '../math/quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { type Accepting, type Drink, grippedFrom, overPatch, onPatch, refusalOf, SMALL_THING, snapped, type Spot, type Taken } from '../mappings/levels/index.ts';
import { localIn } from '../world/bridges/bridge-ground.ts';
import { THING_LEASH, type LaidPlace, type LaidThing, THING_ROW_FLOATS } from '../world/laid-things.ts';
import { type Berth, inTheWorld } from './boating.ts';
import { brimAtLips, lipsOf, NO_SIP, type Sip, sipAt, SIPPING } from './sipping.ts';
import { withLoose } from './loose-things.ts';
import type { Ground, WalkerState } from './walker.ts';
import { roomToStand, waysOnFoot } from './way-round.ts';

const whole = (value: number): number => Math.round(value * HANDLING.wrap);
const inNumbers = (thing: number, { at, turn }: Lies): MovedThing => ({ thing, at: [whole(at[0]), whole(at[1]), whole(at[2])], turn: whole(turn) });

const DEGREE = Math.PI / 180;
const QUARTER = Math.PI / 2;
const ON_TOP = 0.05;

export const HANDLING = {
  side: 'R',
  reach: 1.25,
  levels: [-0.1, 1.5],
  sees: 0.35,
  seconds: 1.9,
  takes: [0.03, 0.27],
  hovers: { over: 0.2, down: [0.24, 0.45], up: [0.5, 0.78] },
  touches: 0.46,
  comesUp: [0.54, 0.98],
  brings: [0.02, 0.34],
  bows: { down: [0, 0.42], up: [0.54, 0.96] },
  lets: [0.6, 0.92],
  settles: 0.14,
  carried: { at: [0.17, 1.06, 0.36], eases: 7 },
  standsFrom: [0.5, 0.56, 0.44, 0.62, 0.68],
  clear: { metres: 0.23, sides: 8 },
  beside: 0.14,
  ways: 18,
  mostShort: 0.05,
  easy: {
    stem: { ahead: 24 * DEGREE, out: 14 * DEGREE, inward: 4 * DEGREE, bend: 82 * DEGREE, palmDown: -20 * DEGREE, toPalm: 0, toThumb: 0 },
    rim: { ahead: 24 * DEGREE, out: 14 * DEGREE, inward: 4 * DEGREE, bend: 82 * DEGREE, palmDown: 60 * DEGREE, toPalm: 0, toThumb: 0 },
  },
  quickest: 5,
  inward: 0.16,
  fromTheRight: 0.2,
  mostAskew: 0.4,
  shifts: 0.12,
  wrap: 1000,
} as const;

export type Handy = { readonly does: 'take' | 'put'; readonly name: string; readonly metres: number };

export interface MovedThing {
  readonly thing: number;
  readonly at: Spot;
  readonly turn: number;
}

interface Lies {
  readonly at: Spot;
  readonly turn: number;
  readonly tilt?: number;
}

interface Aim {
  readonly place: LaidPlace;
  readonly thing: number;
  readonly does: 'take' | 'put';
  readonly lies: Lies;
  readonly on?: Accepting | undefined;
  readonly way: readonly Vec3[];
  readonly bow: number;
  readonly facing: Vec3;
}

interface Offer {
  readonly lies: Lies;
  readonly on?: Accepting;
  readonly metres: number;
}

type Within = Offer & Pick<Aim, 'place' | 'thing' | 'does'>;

interface Carried {
  readonly place: LaidPlace;
  readonly thing: number;
  readonly yaw: number;
  readonly from: Lies;
}

interface Tending {
  readonly walker: WalkerState;
  readonly hasLeft: boolean;
}

export interface Handling {
  readonly handy: (walker: WalkerState) => Handy | null;
  readonly choose: (walker: WalkerState, ground: Ground) => boolean;
  readonly berth: (walker: WalkerState) => Berth | null;
  readonly begin: () => void;
  readonly isTending: () => boolean;
  readonly isCarrying: () => boolean;
  readonly hasDrink: () => boolean;
  readonly sip: () => boolean;
  readonly hasSwallowed: () => boolean;
  readonly tend: (walker: WalkerState, seconds: number) => Reached & Tending;
  readonly hold: (body: Reached, walker: WalkerState, seconds: number) => Reached;
  readonly letGo: () => void;
  readonly withThings: (land: Ground) => Ground;
  readonly keep: () => Restore;
  readonly rows: () => Float32Array;
  readonly lying: () => readonly MovedThing[];
  readonly moved: () => readonly MovedThing[];
  readonly place: (moved: readonly MovedThing[]) => void;
}

const handedness = ({ frame: { ahead, up, aside } }: LaidPlace): number => Math.sign(dot(cross(ahead, up), aside));

const SIDE: Side = HANDLING.side;
const during = (value: number, [from, to]: readonly [number, number]): number => smoothstep(from, to, value);

const inWorld = ({ frame: { foot, ahead, up, aside } }: LaidPlace, [x, y, z]: Spot): Vec3 => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));
const inPlace = ({ frame: { foot, ahead, up, aside } }: LaidPlace, point: Vec3): Spot => {
  const away = sub(point, foot);
  return [dot(away, ahead), dot(away, up), dot(away, aside)];
};
const wayOf = ({ frame: { ahead, aside } }: LaidPlace, angle: number): Vec3 => add(scale(ahead, Math.cos(angle)), scale(aside, Math.sin(angle)));
const angleOf = ({ frame: { ahead, aside } }: LaidPlace, way: Vec3): number => Math.atan2(dot(way, aside), dot(way, ahead));
const handSide = (place: LaidPlace, forward: Vec3): number => angleOf(place, scale(forward, -1)) + HANDLING.fromTheRight * handedness(place);
const turnedSpot = ([x, y, z]: Spot, turn: number): Spot => [x * Math.cos(turn) - z * Math.sin(turn), y, x * Math.sin(turn) + z * Math.cos(turn)];
const tippedSpot = ([x, y, z]: Spot, tilt: number): Spot => [x * Math.cos(tilt) + y * Math.sin(tilt), y * Math.cos(tilt) - x * Math.sin(tilt), z];
const nearAngle = (angle: number, other: number): number => angle + 2 * Math.PI * Math.round((other - angle) / (2 * Math.PI));
const over = ([ax, , az]: Spot, [bx, , bz]: Spot): number => Math.hypot(ax - bx, az - bz);

interface Bar {
  readonly at: Vec3;
  readonly thumbward: Vec3;
  readonly radius: number;
}

function barOn(place: LaidPlace, { hold, turn: home }: LaidThing, { at, turn, tilt = 0 }: Lies, from: number): Bar {
  const grip = grippedFrom(hold, from - turn);
  const carriedRound = (spot: Spot): Spot => turnedSpot(tippedSpot(turnedSpot(spot, home), tilt), turn - home);
  const [x, y, z] = carriedRound(grip.at);
  const along = carriedRound(grip.along);
  const { ahead, up, aside } = place.frame;
  const thumbward = add(scale(ahead, along[0]), add(scale(up, along[1]), scale(aside, along[2])));
  return { at: inWorld(place, [at[0] + x, at[1] + y, at[2] + z]), thumbward: hold.by === 'rim' ? scale(thumbward, -handedness(place)) : thumbward, radius: hold.radius };
}

const shapeFor = ({ hold }: LaidThing): HandShape => (hold.by === 'stem' ? gripAround(hold.radius).shape : supportingShape(hold.radius));

const turnedBack = ([x, y, z]: Vec3, turn: number): Vec3 => [x * Math.cos(turn) + z * Math.sin(turn), y, z * Math.cos(turn) - x * Math.sin(turn)];

export function createHandling(places: readonly LaidPlace[]): Handling {
  const lies = new Map(places.map((place) => [place, place.things.map(({ at, turn }): Lies => ({ at, turn }))]));
  const from = new Map(places.map((place, nth) => [place, places.slice(0, nth).reduce((sum, { things }) => sum + things.length, 0)]));
  const numbered = places.flatMap((place) => place.things.map((_, thing) => ({ place, thing })));
  const rows = new Float32Array(Math.max(1, numbered.length) * THING_ROW_FLOATS);
  let aim: Aim | null = null;
  let carried: Carried | null = null;
  let tending: number | null = null;
  let arm: ArmTurns | null = null;
  let share = 0;
  let slip: Vec3 = [0, 0, 0];
  let bar: Bar | null = null;
  let sipped: number | null = null;
  let hasSwallowed = false;

  const sipNow = (): Sip => (sipped === null ? NO_SIP : sipAt(sipped));
  const drinkOf = (held: Carried | null): Drink | undefined => held?.place.things[held.thing]!.drink;
  const write = (place: LaidPlace, thing: number, { at, turn, tilt = 0 }: Lies): void => {
    const home = place.things[thing]!;
    rows.set([...home.at, turn - home.turn, ...at, tilt], (from.get(place)! + thing) * THING_ROW_FLOATS);
  };
  let noted: ReadonlyMap<LaidPlace, readonly Lies[]> | null = null;
  const lay = (place: LaidPlace, thing: number, lie: Lies): void => {
    noted = null;
    lies.get(place)![thing] = lie;
    write(place, thing, lie);
  };
  places.forEach((place) => place.things.forEach(({ at, turn }, thing) => write(place, thing, { at, turn })));

  const inNumbersOf = ({ place, thing }: (typeof numbered)[number], nth: number): MovedThing => inNumbers(nth, lies.get(place)![thing]!);
  const standing = numbered.filter(({ place, thing }) => place.things[thing]!.body);
  const isInHand = ({ place, thing }: (typeof numbered)[number]): boolean => [carried, tending === null ? null : aim].some((held) => held?.place === place && held.thing === thing);
  const standingNow = standing.length === 0 ? undefined : (point: Vec3, within: number): number => standing.reduce((least, each) => {
    if (isInHand(each)) return least;
    const { at, turn } = lies.get(each.place)![each.thing]!;
    return Math.min(least, each.place.things[each.thing]!.body!.outside(turnedBack(sub(localIn(each.place.frame, point), at), turn), least));
  }, within);
  const placeAround = (at: Vec3): LaidPlace | undefined => places.find(({ frame, reach }) => distanceBetween(frame.foot, at) < reach);
  const isCovered = (place: LaidPlace, thing: number): boolean => {
    const [own, all] = [place.things[thing]!, lies.get(place)!];
    const top = all[thing]!.at[1] + own.tall;
    return all.some(({ at }, other) => other !== thing && other !== carried?.thing && Math.abs(at[1] - top) < 0.03 && over(at, all[thing]!.at) < Math.min(...own.footing.out) + Math.min(...place.things[other]!.footing.out));
  };
  const isAtHand = (place: LaidPlace, walker: WalkerState, at: Spot): number => {
    const point = inWorld(place, at);
    const up = normalize(walker.position);
    const away = sub(point, walker.position);
    const height = dot(away, up);
    const flat = tangentPart(away, up);
    const metres = length(flat);
    if (metres > HANDLING.reach || height < HANDLING.levels[0] || height > HANDLING.levels[1]) return Infinity;
    const facing = metres < 1e-6 ? 1 : dot(flat, walker.forward) / metres;
    return facing < HANDLING.sees ? Infinity : metres + 0.7 * (1 - facing);
  };

  const thingBefore = (place: LaidPlace, walker: WalkerState): { readonly thing: number; readonly metres: number } | null =>
    lies.get(place)!.reduce<{ readonly thing: number; readonly metres: number } | null>((best, { at }, thing) => {
      const metres = isAtHand(place, walker, at);
      return metres < (best?.metres ?? Infinity) && !isCovered(place, thing) ? { thing, metres } : best;
    }, null);

  const standingOn = (place: LaidPlace, { where }: Accepting, except: number): readonly Taken[] => {
    const level = where.at[1] + where.tall;
    const isOnIt = ({ at }: Pick<Taken, 'at'>): boolean => Math.abs(at[1] - level) < ON_TOP;
    return [...place.fast.filter(isOnIt), ...lies.get(place)!.map((lie, thing) => ({ ...lie, footing: place.things[thing]!.footing })).filter((lie, thing) => thing !== except && isOnIt(lie))];
  };

  const layings = (place: LaidPlace, thing: number, wished: Spot, on: Accepting, turn: number): readonly Lies[] => {
    const taken = standingOn(place, on, thing);
    const square = on.where.turn + Math.round((turn - on.where.turn) / QUARTER) * QUARTER;
    return [turn, square].flatMap((tried) => {
      const at = snapped(on, place.things[thing]!, wished, tried, taken);
      return at ? [{ at, turn: tried }] : [];
    });
  };

  const spotsBefore = (place: LaidPlace, walker: WalkerState, thing: number): readonly Offer[] => {
    const own = place.things[thing]!;
    const me = inPlace(place, walker.position);
    const yaw = nearAngle(angleOf(place, walker.forward) + carried!.yaw, own.turn);
    const offers = place.accepts.flatMap((accepting) => {
      const { where } = accepting;
      if (refusalOf(accepting, { types: [SMALL_THING, own.name], footing: own.footing, tall: own.tall, kilograms: own.hold.kilograms }) !== null) return [];
      const [ahead, across] = onPatch(where, me);
      const inward = HANDLING.inward + Math.min(...own.footing.out);
      const wished = overPatch(where, [Math.max(inward - where.deep, Math.min(where.deep - inward, ahead)), Math.max(inward - where.half, Math.min(where.half - inward, across))]);
      const [homeAhead, homeAcross] = onPatch(where, carried!.from.at);
      const isFromHere = Math.abs(carried!.from.at[1] - where.at[1] - where.tall) < ON_TOP && Math.abs(homeAhead) <= where.deep && Math.abs(homeAcross) <= where.half;
      return [wished, ...(isFromHere ? [carried!.from.at] : [])]
        .filter((spot) => isAtHand(place, walker, spot) < Infinity)
        .flatMap((spot) => layings(place, thing, spot, accepting, yaw))
        .map((lie) => ({ lies: lie, on: accepting, metres: isAtHand(place, walker, lie.at) }))
        .filter(({ metres }) => metres < Infinity);
    });
    return offers.sort((one, other) => one.metres - other.metres);
  };

  const handyFor = (walker: WalkerState): readonly Within[] => {
    if (tending !== null) return [];
    const place = carried?.place ?? placeAround(walker.position);
    if (!place) return [];
    if (carried) {
      const { thing } = carried;
      return spotsBefore(place, walker, thing).map((spot) => ({ place, thing, does: 'put', ...spot }));
    }
    const found = thingBefore(place, walker);
    return found ? [{ place, thing: found.thing, does: 'take', lies: lies.get(place)![found.thing]!, metres: found.metres }] : [];
  };

  const reachFor = (place: LaidPlace, thing: number, lie: Lies, stands: Vec3, facing: Vec3): BowTo | null => {
    const own = place.things[thing]!;
    const up = normalize(stands);
    const grip = barOn(place, own, lie, handSide(place, facing));
    const right = cross(up, facing);
    if (!carried && own.hold.by === 'rim' && Math.acos(Math.min(1, -dot(grip.thumbward, right))) > HANDLING.mostAskew) return null;
    const away = sub(grip.at, stands);
    const bow = bowTo([dot(away, right), dot(away, up), dot(away, facing)], SIDE);
    return bow.short > HANDLING.mostShort ? null : bow;
  };

  const laidFacing = (place: LaidPlace, thing: number, lie: Lies, on: Accepting | undefined, facing: Vec3): Lies | null => {
    if (!on || !carried) return lie;
    return layings(place, thing, lie.at, on, nearAngle(angleOf(place, facing) + carried.yaw, lie.turn)).find(({ at }) => over(at, lie.at) < HANDLING.shifts) ?? null;
  };

  const wayUpTo = ({ place, thing, lies: lie, on }: Pick<Aim, 'place' | 'thing' | 'lies' | 'on'>, walker: WalkerState, ground: Ground): Pick<Aim, 'way' | 'bow' | 'lies' | 'facing'> | null => {
    const from = angleOf(place, sub(walker.position, inWorld(place, lie.at)));
    const metres = length(walker.position);
    const hasFloor = roomToStand(ground, metres);
    const wayTo = waysOnFoot(walker.position, metres, ground);
    const fits = (stands: Vec3): boolean => Array.from({ length: HANDLING.clear.sides }, (_, side) => scale(wayOf(place, (2 * Math.PI * side) / HANDLING.clear.sides), HANDLING.clear.metres)).every((out) => hasFloor(add(stands, out)));
    for (let nth = 0; nth < HANDLING.ways; nth++) {
      const angle = from + (nth % 2 === 0 ? 1 : -1) * Math.ceil(nth / 2) * ((2 * Math.PI) / HANDLING.ways);
      const facing = scale(wayOf(place, angle), -1);
      const lies = laidFacing(place, thing, lie, on, facing);
      if (!lies) continue;
      const at = inWorld(place, lies.at);
      for (const out of HANDLING.standsFrom) {
        const stands = scale(normalize(add(at, add(scale(facing, -out), scale(cross(normalize(at), facing), -HANDLING.beside)))), metres);
        const bow = reachFor(place, thing, lies, stands, facing);
        const way = bow && fits(stands) ? hurried(wayTo(stands)) : null;
        if (bow && way) return { way, bow: bow.share, lies, facing };
      }
    }
    return null;
  };

  const goHome = (): void => {
    if (carried) lay(carried.place, carried.thing, carried.from);
    [carried, aim, tending, arm, share, bar, sipped] = [null, null, null, null, 0, null, null];
  };

  const carryingBar = (walker: WalkerState, body: BodyPose, { place, thing, yaw }: Carried): Bar => {
    const up = normalize(walker.position);
    const [x, y, z] = HANDLING.carried.at;
    const between = scale(add(body.shoulderL, body.shoulderR), 0.5);
    const grip = add(between, add(scale(cross(up, walker.forward), x), add(scale(up, y - 1.354), scale(walker.forward, z))));
    const turn = angleOf(place, walker.forward) + yaw;
    const held = barOn(place, place.things[thing]!, { at: [0, 0, 0], turn }, handSide(place, walker.forward));
    return { ...held, at: grip };
  };

  const atTheLips = (walker: WalkerState, body: BodyPose, { place, thing }: Carried, drink: Drink): Bar => {
    const own = place.things[thing]!;
    const { foot, axis } = brimAtLips(lipsOf(body), drink, { up: normalize(walker.position), toward: scale(walker.forward, -1) }, SIPPING.tilt);
    return { at: add(foot, scale(axis, own.hold.up)), thumbward: axis, radius: own.hold.radius };
  };

  const takeSip = (seconds: number): void => {
    const before = sipped;
    if (before === null || !carried) return;
    const now = before + seconds / SIPPING.seconds;
    hasSwallowed = before < SIPPING.swallows && now >= SIPPING.swallows;
    sipped = now < 1 ? now : null;
    const towardTheLips = nearAngle(Math.PI + carried.place.things[carried.thing]!.turn, carried.yaw);
    carried = { ...carried, yaw: towardTheLips + (carried.yaw - towardTheLips) * Math.exp(-seconds / HANDLING.settles) };
  };

  const followHand = (pose: BodyPose, turns: ArmTurns, walker: WalkerState, seconds: number): void => {
    const { place, thing, yaw } = carried!;
    const own = place.things[thing]!;
    const before = lies.get(place)![thing]!;
    const turn = nearAngle(angleOf(place, walker.forward) + yaw, before.turn);
    const { tilt } = sipNow();
    const { at } = barInHand(armOf(pose, SIDE, turns), SIDE, own.hold.radius);
    const grip = barOn(place, own, { at: [0, 0, 0], turn, tilt }, handSide(place, walker.forward));
    const hangs = sub(at, sub(grip.at, place.frame.foot));
    slip = scale(slip, Math.exp(-seconds / HANDLING.settles));
    lay(place, thing, { at: inPlace(place, add(hangs, slip)), turn, tilt });
  };

  return {
    handy: (walker) => {
      const [found] = handyFor(walker);
      return found ? { does: found.does, name: found.place.things[found.thing]!.name, metres: found.metres } : null;
    },
    choose: (walker, ground) => {
      for (const found of handyFor(walker)) {
        const way = wayUpTo(found, walker, ground);
        if (!way) continue;
        aim = { ...found, ...way };
        return true;
      }
      return false;
    },
    berth: (walker) => {
      if (!aim || tending !== null) return null;
      const { way, facing } = aim;
      if (way.length > 1 && distanceBetween(way[0]!, walker.position) < 0.24) aim = { ...aim, way: way.slice(1) };
      return { spot: normalize(aim.way[0]!), facing, ...(aim.way.length > 1 && { passes: true }) };
    },
    begin: () => {
      if (aim) tending = 0;
    },
    isTending: () => tending !== null,
    isCarrying: () => carried !== null,
    hasDrink: () => tending === null && drinkOf(carried) !== undefined,
    sip: () => {
      if (tending !== null || !drinkOf(carried)) return false;
      sipped ??= 0;
      return true;
    },
    hasSwallowed: () => hasSwallowed,
    tend: (walker, seconds) => {
      const { bow, place, thing, lies: lie, does } = aim!;
      const before = tending!;
      tending = Math.min(1, before + seconds / HANDLING.seconds);
      const hasTouched = before < HANDLING.touches && tending >= HANDLING.touches;
      const up = normalize(walker.position);
      const bows = bow * during(tending, HANDLING.bows.down) * (1 - during(tending, HANDLING.bows.up));
      const body = inTheWorld(reachedPose(bowingStance(bows)), { turn: turnToBasis(cross(up, walker.forward), up, walker.forward), at: walker.position });
      if (hasTouched && does === 'take') {
        carried = { place, thing, yaw: lie.turn - angleOf(place, walker.forward), from: lie };
        const own = place.things[thing]!;
        const grip = barOn(place, own, { at: [0, 0, 0], turn: lie.turn }, handSide(place, walker.forward));
        const turns = arm ?? HANDLING.easy[own.hold.by];
        slip = sub(inWorld(place, lie.at), sub(barInHand(armOf(body.pose, SIDE, turns), SIDE, own.hold.radius).at, sub(grip.at, place.frame.foot)));
      }
      if (hasTouched && does === 'put') {
        lay(place, thing, lie);
        carried = null;
      }
      const hasLeft = tending >= 1;
      if (hasLeft) tending = null;
      return { ...body, walker: { ...walker, speed: 0, fallSpeed: 0, phase: 0, blocked: false, grounded: true, slope: 0, sideSlope: 0, slide: 0, landing: null }, hasLeft };
    },
    hold: (body, walker, seconds) => {
      hasSwallowed = false;
      if (tending !== null) sipped = null;
      takeSip(seconds);
      if (carried && distanceBetween(walker.position, carried.place.frame.foot) > carried.place.reach + THING_LEASH.out) goHome();
      const isReaching = tending !== null && aim !== null;
      if (!isReaching && !carried) {
        [arm, share, bar] = [null, 0, null];
        return body;
      }
      const { place, thing } = carried ?? aim!;
      const own = place.things[thing]!;
      const now = tending ?? 1;
      const before = carried ? carryingBar(walker, body.pose, carried) : null;
      const at = aim && barOn(place, own, aim.lies, handSide(place, walker.forward));
      const isPutting = isReaching && aim!.does === 'put';
      if (isPutting && carried) {
        const wantedYaw = nearAngle(aim!.lies.turn - angleOf(place, walker.forward), carried.yaw);
        carried = { ...carried, yaw: wantedYaw + (carried.yaw - wantedYaw) * Math.exp(-seconds / HANDLING.settles) };
      }
      const { over: hovers, down, up: risesAgain } = HANDLING.hovers;
      const overhead = (height: number): Bar => ({ ...at!, at: add(at!.at, scale(normalize(walker.position), height)) });
      const between = (from: Bar, to: Bar, part: number): Bar => ({ ...to, at: mix(from.at, to.at, part) });
      const lowered = hovers * (1 - during(now, down));
      const raised = hovers * during(now, risesAgain);
      if (!isReaching) bar = before!;
      else if (isPutting) bar = before ? between(before, overhead(lowered), during(now, HANDLING.brings)) : overhead(raised);
      else bar = before ? between(overhead(raised), before, during(now, HANDLING.comesUp)) : overhead(lowered);
      const carries = turnsHolding(body.pose, SIDE, bar, HANDLING.easy[own.hold.by]);
      const drink = sipped === null ? undefined : drinkOf(carried);
      const wanted = drink ? mixedTurns(carries, turnsHolding(body.pose, SIDE, atTheLips(walker, body.pose, carried!, drink), SIPPING.easy), sipNow().raised) : carries;
      arm = arm ? turnedToward(arm, wanted, seconds, HANDLING.quickest) : wanted;
      share = !isReaching ? 1 : isPutting ? 1 - during(now, HANDLING.lets) : Math.max(share, during(now, HANDLING.takes));
      const hold: ArmHold = { turns: arm, share, shape: shapeFor(own), opens: isReaching && !carried && !isPutting ? 1 - during(now, [HANDLING.touches - 0.08, HANDLING.touches]) : 0 };
      const held = withArmsHolding(body, { L: null, R: hold });
      if (carried) followHand(body.pose, arm, walker, seconds);
      return held;
    },
    letGo: goHome,
    withThings: (land) => withLoose(land, standingNow),
    keep: () => {
      noted ??= new Map([...lies].map(([place, things]) => [place, [...things]]));
      const kept = { noted, aim, carried, tending, arm, share, slip, bar, sipped };
      return () => {
        if (noted !== kept.noted) kept.noted.forEach((things, place) => things.forEach((lie, thing) => lay(place, thing, lie)));
        ({ noted, aim, carried, tending, arm, share, slip, bar, sipped } = kept);
      };
    },
    rows: () => rows,
    lying: () => numbered.map(inNumbersOf),
    moved: () => numbered.flatMap((each, nth): readonly MovedThing[] => {
      const home = each.place.things[each.thing]!;
      const { at } = lies.get(each.place)![each.thing]!;
      return over(home.at, at) < 1e-3 && Math.abs(home.at[1] - at[1]) < 1e-3 ? [] : [inNumbersOf(each, nth)];
    }),
    place: (moved) => moved.forEach(({ thing: nth, at, turn }) => {
      const known = numbered[nth];
      if (!known || (carried?.place === known.place && carried.thing === known.thing)) return;
      lay(known.place, known.thing, { at: [at[0] / HANDLING.wrap, at[1] / HANDLING.wrap, at[2] / HANDLING.wrap], turn: turn / HANDLING.wrap });
    }),
  };
}
