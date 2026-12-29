/** @central The being and the boats together: which boat is in reach, the climb in and out, the ride itself, and where every boat and oar stands for the picture. The rower sits facing the stern as in a real rowing boat, so in the pose the right hand holds the starboard oar. A boat that is left behind keeps its way until the water stops it, and then stays where it is. */
import { boardingAt, BOARD_KEYS, eased, leadOf, paceOfPress } from '../anim/boarding.ts';
import { reachedPose, type HeldBar, type Reached } from '../anim/reaching.ts';
import { rowerLean, rowerStance, ROWER, type RowerReach } from '../anim/row.ts';
import { SWIM } from '../anim/swim.ts';
import { JOINTS, LIMB, type BodyPose, type Side } from '../body/anatomy.ts';
import type { HandsPose } from '../body/hands.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { blendedTurn, joined, turnAbout } from '../math/quaternion.ts';
import { add, distanceBetween, dot, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { KeptClear, Mooring } from '../world/moorings.ts';
import { halfBeamAt, sheerAt, OAR, ROWBOAT } from '../world/rowboat.ts';
import { PLANET, TERRAIN } from '../world/terrain-params.ts';
import { LEFT_ALONE, OAR_AT_REST, wetShare, type OarCommand } from './oar.ts';
import { acrossSign, BOAT_SIDES, HULL, bladeAt, bobAt, hullPlaced, isStill, mooredBoat, NO_LOAD, type Load, placedInside, oarPlaced, overHull, placedPoint, placedWithin, PORT, portOf, STARBOARD, stepBoat, surgeOf, swayOf, TILT, type BoatSide, type BoatState, type Dip, type Placed } from './rowboat.ts';
import type { Ground, WalkerState } from './walker.ts';

export const BOARDING = {
  reach: 1.7,
  oarsOutIn: 1.3,
  besideHull: 0.36,
  footSpread: 0.13,
  goesRound: { within: 1, until: 1, to: 1.3 },
  getsOutFaster: 1.12,
  camera: { from: 0.9, to: 3.6 },
  walkerMass: 72,
  highestShore: 0.9,
  castsWithin: 70,
  mostCasting: 2,
  castsFrom: { under: 0.34, lines: [-1, 0, 1], ribs: [{ along: -1.62, wide: 0.3, radius: 0.29 }, { along: -0.1, wide: 0.38, radius: 0.31 }, { along: 1.1, wide: 0.2, radius: 0.27 }, { along: 1.98, wide: 0.02, radius: 0.07 }] },
  followedOverSea: 0.3,
  shipped: { across: 0.44, height: 0.39, along: 0.16, turnsIn: 0.19, tips: -0.135 },
} as const;

export type OarCommands = readonly [OarCommand, OarCommand];
export const NO_ROWING: OarCommands = [LEFT_ALONE, LEFT_ALONE];
export const BOAT_ROW_FLOATS = 8;
export const ROWS_PER_BOAT = 3;

export interface Blade {
  readonly side: BoatSide;
  readonly at: Vec3;
  readonly under: number;
  readonly isWet: boolean;
}

export interface Ride {
  readonly walker: WalkerState;
  readonly pose: BodyPose;
  readonly hands: HandsPose;
  readonly hasLeft: boolean;
  readonly load: Load;
  readonly dips: readonly Dip[];
  readonly blades: readonly Blade[];
  readonly effort: number;
  readonly middle: Vec3;
  readonly sway: number;
}

export interface HullCapsule {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly fromRadius: number;
  readonly toRadius: number;
}

export interface Berth {
  readonly spot: Vec3;
  readonly facing: Vec3;
  readonly backs?: boolean;
}

export interface BoatsRecord {
  readonly moved: readonly { readonly index: number; readonly up: Vec3; readonly bow: Vec3 }[];
  readonly aboard: number | null;
}

export interface Boating {
  readonly isAboard: () => boolean;
  readonly boats: () => readonly BoatState[];
  readonly withHulls: (land: Ground) => Ground;
  readonly nearest: (from: Vec3) => BoatState | null;
  readonly sweeps: () => readonly number[];
  readonly inReach: (position: Vec3) => boolean;
  readonly isCrossing: () => boolean;
  readonly berth: (walker: WalkerState) => Berth | null;
  readonly board: (walker: WalkerState, elapsed: number) => boolean;
  readonly leave: () => boolean;
  readonly abandon: () => void;
  readonly ride: (walker: WalkerState, commands: OarCommands, wind: Vec3, elapsed: number, seconds: number) => Ride;
  readonly drift: (elapsed: number, seconds: number) => void;
  readonly casting: (from: Vec3, elapsed: number) => readonly (readonly HullCapsule[])[];
  readonly pack: (elapsed: number, target: Float32Array) => Float32Array;
  readonly record: () => BoatsRecord;
  readonly resume: (record: BoatsRecord) => void;
}

const SEA = PLANET.radius + TERRAIN.seaLevel;
const SEAT: Vec3 = [0, ROWBOAT.thwartTop + 0.112, ROWBOAT.rowerAt];
const HEELS: Vec3 = [0, ROWBOAT.floorAbove + 0.03, ROWBOAT.stretcherAt];
const NEARBY = Math.cos(6 / SEA);
const sideOfHand = (hand: Side): BoatSide => (hand === 'R' ? STARBOARD : PORT);

function shippedOar(side: BoatSide): Placed {
  const { across, height, along, turnsIn, tips } = BOARDING.shipped;
  const sign = acrossSign(side);
  return { turn: joined(turnAbout([0, 1, 0], -sign * turnsIn), turnAbout([1, 0, 0], tips)), at: [sign * across, height, along] };
}

function oarShown(boat: BoatState, side: BoatSide, out: number): Placed {
  const held = oarPlaced(boat, side);
  if (out >= 1) return held;
  const shipped = shippedOar(side);
  const share = eased(out);
  return { turn: blendedTurn([shipped.turn, held.turn], [1 - share, share]), at: add(mix(shipped.at, held.at, share), [0, 0.22 * Math.sin(Math.PI * share), 0]) };
}

export function rowerSeat(boat: BoatState): Vec3 {
  return placedPoint(hullPlaced(boat), SEAT);
}

export function rowerReach(boat: BoatState, out = 1): RowerReach {
  const grip = (hand: Side): HeldBar => {
    const oar = oarShown(boat, sideOfHand(hand), out);
    return { at: placedPoint(oar, [0, 0, -OAR.grip]), thumbward: rotateByQuaternion(oar.turn, [0, 0, -1]), radius: OAR.handle };
  };
  return { hips: SEAT, heels: HEELS, grips: { L: grip('L'), R: grip('R') } };
}

export function inTheWorld({ pose, hands }: Reached, hull: Placed): Reached {
  const facing = (palm: Vec3): Vec3 => rotateByQuaternion(hull.turn, palm);
  return {
    pose: Object.fromEntries(JOINTS.map((joint) => [joint, placedPoint(hull, pose[joint])])) as BodyPose,
    hands: { L: { ...hands.L, palm: facing(hands.L.palm) }, R: { ...hands.R, palm: facing(hands.R.palm) } },
  };
}

export const railAt = (along: number): { readonly out: number; readonly high: number } => ({ out: halfBeamAt(along), high: sheerAt(along) });

interface Crossing {
  readonly way: 1 | -1;
  readonly side: 1 | -1;
  readonly at: number;
  readonly bottom: Readonly<Record<Side, Vec3>> | null;
  readonly across: number;
}

function bobbing(boat: BoatState, elapsed: number): BoatState {
  const { heave, pitch, roll } = bobAt(boat.up, elapsed);
  return { ...boat, heave: { at: heave + TILT.lightBoatRides, speed: 0 }, pitch: { at: pitch, speed: 0 }, roll: { at: roll, speed: 0 } };
}

function keptFrom(others: readonly BoatState[]): readonly KeptClear[] {
  return others.map(({ up }) => ({ up, metres: 1.6 }));
}

function besideAt(boat: BoatState, side: 1 | -1, z: number, off: number): Vec3 {
  return normalize(add(scale(boat.up, SEA), add(scale(portOf(boat), side * (halfBeamAt(z) + off)), scale(boat.bow, z))));
}

function carriedWalker(walker: WalkerState, boat: BoatState, side: 1 | -1, share: number, land: Ground): WalkerState {
  const beside = besideAt(boat, side, BOARD_KEYS.standsAt, BOARDING.besideHull);
  const stood = scale(beside, Math.max(land.under(beside).radius, SEA - SWIM.depth));
  const sat = scale(normalize(rowerSeat(boat)), SEA + BOARDING.followedOverSea);
  const position = mix(stood, sat, share);
  const forward = normalize(tangentPart(rotateAround(boat.bow, boat.up, side * (1 - share) * (Math.PI / 2)), normalize(position)));
  const depth = SEA - land.under(beside).radius;
  return { ...walker, position, forward, speed: surgeOf(boat) * share, fallSpeed: 0, phase: 0, blocked: false, grounded: true, slope: 0, sideSlope: 0, slide: 0, swim: depth >= SWIM.depth ? 1 - share : 0, wading: Math.max(0, Math.min(1, depth / SWIM.depth)) * (1 - share), air: 0, airJumps: 0, feat: 'none', featProgress: 0, ledge: null, landing: null };
}

const facingAsHeSat = (walker: WalkerState): WalkerState => ({ ...walker, forward: scale(walker.forward, -1) });

const sideOf = (boat: BoatState, walker: WalkerState): 1 | -1 => (dot(sub(walker.position, scale(boat.up, SEA)), portOf(boat)) < 0 ? -1 : 1);

export function createBoating(moorings: readonly Mooring[], land: Ground, kept: readonly KeptClear[]): Boating {
  const moored = moorings.map(mooredBoat);
  const boats = [...moored];
  const out = boats.map(() => 0);
  const settled = boats.map(() => true);
  let aboard: number | null = null;
  let swing = 0;
  let crossing: Crossing | null = null;
  let load: Load = NO_LOAD;
  let shove = 0;
  let isLeaving = false;

  const nearestTo = (position: Vec3): number | null => {
    let best: number | null = null;
    const here = normalize(position);
    boats.forEach((boat, index) => {
      if (dot(boat.up, here) < NEARBY || overHull(boat, position).beside > BOARDING.reach) return;
      if (best === null || distanceBetween(boat.up, here) < distanceBetween(boats[best]!.up, here)) best = index;
    });
    return best;
  };
  const moveOn = (index: number, commands: OarCommands, wind: Vec3, elapsed: number, seconds: number): readonly Dip[] => {
    const isManned = index === aboard && !(crossing && load.share < 0.5);
    const others = boats.filter((other, at) => at !== index && dot(other.up, boats[index]!.up) > NEARBY);
    const step = stepBoat(boats[index]!, { commands, swing: index === aboard ? swing : 0, isManned, load: index === aboard ? load : NO_LOAD, shove: index === aboard ? shove : 0, wind, seconds: elapsed }, land, [...kept, ...keptFrom(others)], seconds);
    boats[index] = step.boat;
    return step.dips;
  };
  const bladesOf = (boat: BoatState): readonly Blade[] =>
    BOAT_SIDES.map((side) => ({ side, at: bladeAt(boat, side), under: Math.max(0, OAR.bladeHalfWide - boat.oars[side].height), isWet: wetShare(boat.oars[side]) > 0 }));
  const drift = (elapsed: number, seconds: number): void => {
    boats.forEach((boat, index) => {
      if (index === aboard || settled[index]) return;
      out[index] = Math.max(0, out[index]! - seconds / BOARDING.oarsOutIn);
      moveOn(index, NO_ROWING, [0, 0, 0], elapsed, seconds);
      if (!isStill(boat) || out[index]! > 0) return;
      settled[index] = true;
      boats[index] = { ...boats[index]!, velocity: [0, 0, 0], yawRate: 0, oars: [OAR_AT_REST, OAR_AT_REST] };
    });
  };
  const sideFree = (boat: BoatState): 1 | -1 | null => {
    const depthAt = (side: 1 | -1): number => SEA - land.under(besideAt(boat, side, BOARD_KEYS.standsAt, BOARDING.besideHull)).radius;
    const free = ([1, -1] as const).filter((side) => depthAt(side) > -BOARDING.highestShore);
    return free.reduce<1 | -1 | null>((best, side) => (best === null || depthAt(side) < depthAt(best) - 0.02 ? side : best), null);
  };
  const bottomBeside = (boat: BoatState, side: 1 | -1): Readonly<Record<Side, Vec3>> => {
    const stood = (foot: Side): Vec3 => {
      const z = BOARD_KEYS.standsAt + (foot === leadOf(side) ? 1 : -1) * BOARDING.footSpread;
      const spot = besideAt(boat, side, z, BOARDING.besideHull);
      const floor = Math.max(land.under(spot).radius, SEA - SWIM.depth - LIMB.thigh);
      return scale(spot, floor + LIMB.ankleHeight);
    };
    return { L: stood('L'), R: stood('R') };
  };
  const cross = (now: Crossing, boat: BoatState, seconds: number): Reached => {
    const hull = hullPlaced(boat);
    const inHull = (stood: Readonly<Record<Side, Vec3>>): Readonly<Record<Side, Vec3>> => ({ L: placedInside(hull, stood.L), R: placedInside(hull, stood.R) });
    const pace = paceOfPress(now.at, inHull(now.bottom ?? bottomBeside(boat, now.side))) * (now.way < 0 ? BOARDING.getsOutFaster : 1);
    const at = Math.max(0, Math.min(BOARD_KEYS.seconds, now.at + now.way * seconds * pace));
    const bottom = now.bottom && at < BOARD_KEYS.rides ? now.bottom : bottomBeside(boat, now.side);
    const local = inHull(bottom);
    const moment = boardingAt(at, { side: now.side, bottom: local, reach: rowerReach(boat, 0), rail: railAt });
    shove = ((now.across - moment.stance.hips[0]) * moment.load.share * BOARDING.walkerMass) / HULL.swayMass;
    load = moment.load;
    const isDone = at === (now.way > 0 ? BOARD_KEYS.seconds : 0);
    crossing = isDone ? null : { ...now, at, bottom, across: moment.stance.hips[0] };
    return inTheWorld(reachedPose(moment.stance), hull);
  };

  return {
    isAboard: () => aboard !== null,
    boats: () => boats,
    withHulls: (ground) => ({
      ...ground,
      under: (direction) => {
        const hit = ground.under(direction);
        const boat = boats.find((each) => dot(each.up, direction) > NEARBY && overHull(each, direction).beside <= 0);
        return boat ? { radius: Math.max(hit.radius, overHull(boat, direction).height) } : hit;
      },
    }),
    nearest: (from) => boats.reduce<BoatState | null>((best, boat) => (best === null || distanceBetween(boat.up, from) < distanceBetween(best.up, from) ? boat : best), null),
    sweeps: () => (aboard === null ? [] : boats[aboard]!.oars.map(({ sweep }) => sweep)),
    inReach: (position) => aboard === null && nearestTo(position) !== null,
    isCrossing: () => crossing !== null,
    berth: (walker) => {
      const index = nearestTo(walker.position);
      if (aboard !== null || index === null) return null;
      const boat = boats[index]!;
      const side = sideOf(boat, walker);
      const [x, , z] = placedInside(hullPlaced(boat), scale(normalize(walker.position), SEA));
      const isRoundTheEnd = Math.abs(z - BOARD_KEYS.standsAt) > BOARDING.goesRound.within && side * x < BOARDING.goesRound.until;
      return { spot: isRoundTheEnd ? normalize(add(scale(boat.up, SEA), add(scale(portOf(boat), side * BOARDING.goesRound.to), scale(boat.bow, z)))) : besideAt(boat, side, BOARD_KEYS.standsAt, BOARDING.besideHull), facing: scale(portOf(boat), -side) };
    },
    board: (walker, elapsed) => {
      const index = nearestTo(walker.position);
      if (aboard !== null || index === null) return false;
      aboard = index;
      const boat = settled[index] ? bobbing(boats[index]!, elapsed) : boats[index]!;
      const side = sideOf(boat, walker);
      boats[index] = boat;
      [load, swing, out[index]] = [NO_LOAD, 0, 0];
      crossing = { way: 1, side, at: 0, bottom: bottomBeside(boat, side), across: side * halfBeamAt(BOARD_KEYS.standsAt) };
      settled[index] = false;
      return true;
    },
    leave: () => {
      if (aboard === null || crossing !== null || isLeaving) return false;
      isLeaving = sideFree(boats[aboard]!) !== null;
      return isLeaving;
    },
    abandon: () => {
      [aboard, crossing, isLeaving, load, shove] = [null, null, false, NO_LOAD, 0];
    },
    ride: (walker, commands, wind, elapsed, seconds) => {
      const index = aboard!;
      const wasCrossing = crossing !== null;
      if (!wasCrossing) out[index] = Math.max(0, Math.min(1, out[index]! + ((isLeaving ? -1 : 1) * seconds) / BOARDING.oarsOutIn));
      const isRowing = !wasCrossing && !isLeaving && out[index]! >= 1;
      const dips = moveOn(index, isRowing ? commands : NO_ROWING, wasCrossing ? [0, 0, 0] : wind, elapsed, seconds);
      const boat = boats[index]!;
      if (!wasCrossing && isLeaving && out[index]! <= 0) {
        const side = sideFree(boat) ?? 1;
        isLeaving = false;
        crossing = { way: -1, side, at: BOARD_KEYS.seconds, bottom: null, across: 0 };
      }
      const effort = Math.max(...commands.map(({ pull, hold }) => (hold ? 0.4 : Math.abs(pull)))) * (commands.some(({ hard }) => hard) ? 0.85 : 0.42);
      const shared = { middle: boat.up, sway: swayOf(boat), dips, blades: bladesOf(boat), hasLeft: false };
      if (crossing) {
        const now = crossing;
        const reached = cross(now, boat, seconds);
        const at = crossing?.at ?? (now.way > 0 ? BOARD_KEYS.seconds : 0);
        const share = eased((at - BOARDING.camera.from) / (BOARDING.camera.to - BOARDING.camera.from));
        const hasLeft = crossing === null && now.way < 0;
        const carried = carriedWalker(walker, boat, now.side, share, land);
        const ride = { ...shared, ...reached, walker: hasLeft ? facingAsHeSat(carried) : carried, load, effort: 0.3 * load.share, hasLeft };
        if (hasLeft) [aboard, load, shove] = [null, NO_LOAD, 0];
        return ride;
      }
      [load, shove] = [{ share: 1, across: 0, along: SEAT[2] }, 0];
      const reach = rowerReach(boat, out[index]!);
      swing = out[index]! * ((2 * (rowerLean(rowerReach(boat)) - ROWER.leanBack)) / (ROWER.leanForward - ROWER.leanBack) - 1);
      return { ...shared, ...inTheWorld(reachedPose(rowerStance(reach)), hullPlaced(boat)), walker: carriedWalker(walker, boat, 1, 1, land), load, effort: isRowing ? effort : 0.1 };
    },
    drift,
    casting: (from, elapsed) => {
      const { under, lines, ribs } = BOARDING.castsFrom;
      return boats
        .map((boat, index) => ({ boat, index, metres: distanceBetween(scale(boat.up, SEA), from) }))
        .filter(({ metres }) => metres < BOARDING.castsWithin)
        .sort((a, b) => a.metres - b.metres)
        .slice(0, BOARDING.mostCasting)
        .map(({ boat, index }) => {
          const hull = hullPlaced(settled[index] ? bobbing(boat, elapsed) : boat);
          const shown = ribs.map((rib) => ({ radius: rib.radius, points: lines.map((line) => placedPoint(hull, [line * rib.wide, -under, rib.along])) }));
          return shown.slice(1).flatMap((rib, before) => rib.points.map((to, line) => ({ from: shown[before]!.points[line]!, to, fromRadius: shown[before]!.radius, toRadius: rib.radius })));
        });
    },
    pack: (elapsed, target) => {
      boats.forEach((boat, index) => {
        const shown = settled[index] ? bobbing(boat, elapsed) : boat;
        const hull = hullPlaced(shown);
        [hull, ...BOAT_SIDES.map((side) => placedWithin(hull, oarShown(shown, side, out[index]!)))].forEach(({ turn, at }, row) => target.set([...turn, ...at, index], (index * ROWS_PER_BOAT + row) * BOAT_ROW_FLOATS));
      });
      return target;
    },
    record: () => ({ moved: boats.flatMap(({ up, bow }, index) => (boats[index] === moored[index] ? [] : [{ index, up, bow }])), aboard }),
    resume: (record) => {
      record.moved.filter(({ index }) => index in boats).forEach(({ index, up, bow }) => (boats[index] = mooredBoat({ up: normalize(up), bow: normalize(tangentPart(bow, up)) })));
      if (record.aboard === null || !(record.aboard in boats)) return;
      [aboard, crossing, isLeaving, load, shove] = [record.aboard, null, false, NO_LOAD, 0];
      [settled[aboard], out[aboard]] = [false, 0];
    },
  };
}
