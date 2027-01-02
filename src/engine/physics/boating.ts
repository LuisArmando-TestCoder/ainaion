/** @central The being and the boats together: which boat is in reach, the climb in and out, the ride itself, and where every boat and oar stands for the picture. Whoever stands beside a boat pushes it with the strength of a person, hands on its edge, and the boat answers by its weight; from land or shallow water one hops in over whatever edge is nearest, and brings along the speed one had. The rower sits facing the stern as in a real rowing boat, so in the pose the right hand holds the starboard oar. Every boat waits on a shore until somebody pushes it off or steps into it. After it has been rowed for a while it may leave the water and sail the air by the same oars, and whoever leaves it there leaves it to come down by itself. From then on it floats: left alone it goes with the current and the wind, and rests again only on still water or where a shore holds it. */
import { boardingAt, BOARD_KEYS, eased, leadOf, paceOfPress } from '../anim/boarding.ts';
import { flightOf, type HopFlight, hoppingAt, HOP, type HopWay, limbsFree } from '../anim/hopping.ts';
import { reachedPose, type HeldBar, type Reached } from '../anim/reaching.ts';
import { balancedRower, SEATED_STILL } from '../anim/rower-balance.ts';
import { rowerLean, ROWER, type RowerReach } from '../anim/row.ts';
import { SWIM } from '../anim/swim.ts';
import { JOINTS, LIMB, type BodyPose, type Side } from '../body/anatomy.ts';
import { bentWithinRange } from '../body/joint-limits.ts';
import { blendedBodily } from '../body/pose-blend.ts';
import type { HandsPose } from '../body/hands.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { blendedTurn, joined, turnAbout, undone } from '../math/quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, distanceBetween, dot, length, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { createAfloat } from './afloat.ts';
import { SAILING, thrustOf } from './air-sailing.ts';
import type { HeavyThings } from './heavy-things.ts';
import type { RigidStep } from './rigid/index.ts';
import { createRigidBodies, type Embodied } from './rigid-bodies.ts';
import { bodiesOf, type Clatter, floated, heaviesOf, isGone, letFall, lightOf, rowsOf, tumbled, TUMBLING, type TumblingBoat } from './tumbling-boat.ts';
import type { HullThrust } from '../world/hull-thrust.ts';
import type { KeptClear, Mooring } from '../world/moorings.ts';
import { halfBeamAt, sheerAt, OAR, ROWBOAT } from '../world/rowboat.ts';
import { besideRim, nearestRim, rimAt, type RimNear } from '../world/rowboat-rim.ts';
import { type FloatWorld, stillWorld } from './floating.ts';
import { heldBeside, NO_DRIFT, pullOf } from './drifting.ts';
import { LEFT_ALONE, OAR_AT_REST, wetShare, type OarCommand } from './oar.ts';
import { acrossSign, airShare, isInFlight, mayLeaveWater, sentAloft, BOAT_SIDES, HULL, bladeAt, bobAt, hullPlaced, isStill, beachedBoat, mooredBoat, NO_LOAD, SEA_AFLOAT, type Load, placedInside, oarPlaced, overHull, landedOn, movedOn, placedPoint, placedWithin, PORT, portOf, type Push, seenFromAbove, STARBOARD, stepBoat, surgeOf, swayOf, TILT, type BoatSide, type BoatState, type Dip, type Placed, wayAt } from './rowboat.ts';
import { createShoving, type RimWithin, type Shoving } from './shoving.ts';
import { gravityOf, type Ground, type WalkerState } from './walker.ts';

export const BOARDING = {
  reach: 2.2,
  oarsOutIn: 1.3,
  besideHull: 0.36,
  footSpread: 0.13,
  goesRound: { within: 1, until: 1, to: 1.3 },
  getsOutFaster: 1.12,
  camera: { from: 0.9, to: 3.6 },
  walkerMass: 72,
  highestShore: 0.9,
  nudges: { within: 0.75, fully: 0.52, faces: 0.35, from: 0.25, strongest: 330, swimming: 130, spentAt: 1.35 },
  stands: { afoot: 0.42, swimming: 0.7, strikes: 0.6, follows: 0.04, letsGoAt: 0.3 },
  hops: { deepest: 0.5, highest: 1.1, within: 0.62, nearest: 0.3, feetApart: 0.12, sinks: 0.4, coiledPerSpeed: 0.16, camera: { from: 0.2, settles: 0.3 } },
  waitsAshore: 4,
  leapsOff: { up: 2.5, aside: 1.9 },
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
  readonly radius: number;
  readonly sway: number;
  readonly isAloft: boolean;
}

export interface HullCapsule {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly fromRadius: number;
  readonly toRadius: number;
}

export type LaidOut = Mooring | (() => Mooring);

export interface Berth {
  readonly spot: Vec3;
  readonly facing: Vec3;
  readonly backs?: boolean;
  readonly passes?: boolean;
  readonly leaps?: boolean;
}

export interface BoatsRecord {
  readonly moved: readonly { readonly index: number; readonly up: Vec3; readonly bow: Vec3; readonly radius?: number; readonly isAloft?: boolean }[];
  readonly aboard: number | null;
}

export type Pusher = Pick<WalkerState, 'position' | 'forward' | 'speed'> & Partial<Pick<WalkerState, 'swim'>>;

export interface AtEdge {
  readonly walker: WalkerState;
  readonly rim: RimWithin | null;
}

export interface Boating extends Embodied {
  readonly isAboard: () => boolean;
  readonly boats: () => readonly BoatState[];
  readonly withHulls: (land: Ground) => Ground;
  readonly nearest: (from: Vec3) => BoatState | null;
  readonly sweeps: () => readonly number[];
  readonly inReach: (position: Vec3) => boolean;
  readonly isCrossing: () => boolean;
  readonly berth: (walker: WalkerState) => Berth | null;
  readonly hold: (walker: Pick<WalkerState, 'position' | 'drift'>, seconds: number) => Vec3;
  readonly board: (walker: WalkerState, elapsed: number) => boolean;
  readonly leave: () => boolean;
  readonly isAloft: () => boolean;
  readonly mayRise: () => boolean;
  readonly turnAloft: () => boolean;
  readonly leapOff: (walker: WalkerState) => WalkerState | null;
  readonly abandon: () => void;
  readonly ride: (walker: WalkerState, commands: OarCommands, wind: Vec3, elapsed: number, seconds: number, climbs?: number) => Ride;
  readonly drift: (elapsed: number, seconds: number, windAt?: WindAt, here?: Vec3) => void;
  readonly follow: (step: RigidStep, seconds: number) => readonly Clatter[];
  readonly tumbling: () => readonly TumblingBoat[];
  readonly heavies: HeavyThings;
  readonly hands: Shoving;
  readonly layAgain: () => void;
  readonly nudge: (pusher: Pusher) => void;
  readonly atEdge: (walker: WalkerState, pace: number, seconds: number) => AtEdge;
  readonly thrusts: () => readonly HullThrust[];
  readonly casting: (from: Vec3, elapsed: number, behind?: (row: number) => Vec3) => readonly (readonly HullCapsule[])[];
  readonly pack: (elapsed: number, target: Float32Array) => Float32Array;
  readonly record: () => BoatsRecord;
  readonly resume: (record: BoatsRecord) => void;
}

const SEAT: Vec3 = [0, ROWBOAT.thwartTop + 0.112, ROWBOAT.rowerAt];
const HEELS: Vec3 = [0, ROWBOAT.floorAbove + 0.03, ROWBOAT.stretcherAt];
type WindAt = (position: Vec3) => Vec3;

const STILL_AIR: Vec3 = [0, 0, 0];
const NEARBY_METRES = 6;
const MOST_FADED = 0.996;
const STRIKES_UNTIL_FADED = 0.5;
const isNearby = (boat: BoatState, direction: Vec3): boolean => dot(boat.up, direction) > Math.cos(NEARBY_METRES / boat.radius);
const isOverhead = ({ aloft, radius }: BoatState, position: Vec3): boolean => aloft !== null && radius - length(position) > SAILING.leavesUnder + ROWBOAT.draft;
const isBeside = (boat: BoatState, position: Vec3): boolean => isNearby(boat, normalize(position)) && !isOverhead(boat, position) && Math.abs(length(position) - boat.radius) < NEARBY_METRES;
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

interface Hop {
  readonly way: HopWay;
  readonly flight: HopFlight;
  readonly arrives: Vec3;
}

interface ComesFrom {
  readonly beside: Vec3;
  readonly turns: number;
}

interface Crossing {
  readonly way: 1 | -1;
  readonly side: 1 | -1;
  readonly at: number;
  readonly bottom: Readonly<Record<Side, Vec3>> | null;
  readonly across: number;
  readonly hop?: Hop;
}

const isBeached = ({ heave, pitch }: BoatState): boolean => heave.at > 0.06 || Math.abs(pitch.at) > 0.05;

function bobbing(boat: BoatState, elapsed: number): BoatState {
  if (boat.aloft || isBeached(boat)) return boat;
  const { heave, pitch, roll } = bobAt(boat.up, elapsed);
  return { ...boat, heave: { at: heave + TILT.lightBoatRides, speed: 0 }, pitch: { at: pitch, speed: 0 }, roll: { at: roll, speed: 0 } };
}

function keptFrom(others: readonly BoatState[]): readonly KeptClear[] {
  return others.map(({ up }) => ({ up, metres: 1.6 }));
}

function besideAt(boat: BoatState, side: 1 | -1, z: number, off: number): Vec3 {
  return normalize(add(scale(boat.up, boat.radius), add(scale(portOf(boat), side * (halfBeamAt(z) + off)), scale(boat.bow, z))));
}

const ontoWater = (boat: BoatState, [x, , z]: Vec3): Vec3 => normalize(add(scale(boat.up, boat.radius), add(scale(portOf(boat), x), scale(boat.bow, z))));
const alongHull = (boat: BoatState, [x, , z]: Vec3): Vec3 => add(scale(portOf(boat), x), scale(boat.bow, z));

const fromTheSide = (boat: BoatState, side: 1 | -1): ComesFrom => ({ beside: besideAt(boat, side, BOARD_KEYS.standsAt, BOARDING.besideHull), turns: (side * Math.PI) / 2 });
const fromTheEdge = (boat: BoatState, { way: { stands, over } }: Hop): ComesFrom => ({ beside: ontoWater(boat, stands), turns: Math.atan2(over.outward[0], over.outward[2]) });

function carriedWalker(walker: WalkerState, boat: BoatState, { beside, turns }: ComesFrom, share: number, land: Ground): WalkerState {
  const stood = scale(beside, Math.max(land.under(beside).radius, boat.radius - SWIM.depth));
  const sat = scale(normalize(rowerSeat(boat)), boat.radius + BOARDING.followedOverSea);
  const position = mix(stood, sat, share);
  const forward = normalize(tangentPart(rotateAround(boat.bow, boat.up, turns * (1 - share)), normalize(position)));
  const depth = boat.aloft ? 0 : boat.radius - land.under(beside).radius;
  return { ...walker, position, forward, speed: surgeOf(boat) * share, drift: scale(boat.velocity, 1 - share), fallSpeed: 0, phase: 0, blocked: false, grounded: true, slope: 0, sideSlope: 0, slide: 0, swim: depth >= SWIM.depth ? 1 - share : 0, wading: Math.max(0, Math.min(1, depth / SWIM.depth)) * (1 - share), air: 0, airJumps: 0, feat: 'none', featProgress: 0, ledge: null, landing: null };
}

const facingAsHeSat = (walker: WalkerState): WalkerState => ({ ...walker, forward: scale(walker.forward, -1) });

const sideOf = (boat: BoatState, walker: WalkerState): 1 | -1 => (dot(sub(walker.position, scale(boat.up, boat.radius)), portOf(boat)) < 0 ? -1 : 1);

const groundOf = ({ groundAt }: FloatWorld, boat: BoatState): Ground => groundAt(scale(boat.up, boat.radius));

export function createBoating(moorings: readonly LaidOut[], around: Ground | FloatWorld, kept: readonly KeptClear[]): Boating {
  const world = 'waterAt' in around ? around : stillWorld(around);
  const laid = (waits: LaidOut): BoatState => {
    const mooring = typeof waits === 'function' ? waits() : waits;
    return beachedBoat(mooring, world.groundAt(scale(mooring.up, mooring.radius ?? SEA_AFLOAT)));
  };
  const moored = moorings.map(laid);
  const boats = [...moored];
  const out = boats.map(() => 0);
  const settled = boats.map(() => true);
  const ashore = boats.map(() => 0);
  const rowedFor = boats.map(() => 0);
  const falling: (TumblingBoat | null)[] = boats.map(() => null);
  const comesBack = boats.map(() => 1);
  const afloat = createAfloat();
  let rigid = createRigidBodies();
  let aboard: number | null = null;
  let swing = 0;
  let crossing: Crossing | null = null;
  let load: Load = NO_LOAD;
  let shove = 0;
  let isLeaving = false;
  let balance = SEATED_STILL;
  let wentWith: Vec3 | null = null;
  const pushes: (Push | null)[] = boats.map(() => null);

  const resumed = ({ index, up, bow, radius: kept, isAloft }: BoatsRecord['moved'][number]): BoatState => {
    const known = kept ?? moored[index]!.radius;
    if (isAloft) return sentAloft(mooredBoat({ up, bow, radius: known }), 'free');
    const radius = world.waterAt(scale(up, known))?.radius ?? known;
    const mooring = { up, bow, radius };
    return beachedBoat(mooring, world.groundAt(scale(up, radius)));
  };
  const nearestTo = (position: Vec3): number | null => {
    let best: number | null = null;
    const here = normalize(position);
    boats.forEach((boat, index) => {
      if (falling[index] || !isBeside(boat, position) || overHull(boat, position).beside > BOARDING.reach) return;
      if (best === null || distanceBetween(boat.up, here) < distanceBetween(boats[best]!.up, here)) best = index;
    });
    return best;
  };
  const moveOn = (index: number, commands: OarCommands, wind: Vec3, elapsed: number, seconds: number, climbs = 0): readonly Dip[] => {
    const isManned = index === aboard && !(crossing && load.share < 0.5);
    const others = boats.filter((other, at) => at !== index && !falling[at] && !(afloat.holds(index) && afloat.holds(at)) && isBeside(other, scale(boats[index]!.up, boats[index]!.radius)));
    const step = stepBoat(boats[index]!, { commands, swing: index === aboard ? swing : 0, isManned, climbs, load: index === aboard ? load : NO_LOAD, shove: index === aboard ? shove : 0, push: pushes[index] ?? null, wind, seconds: elapsed }, world, [...(Math.abs(boats[index]!.radius - SEA_AFLOAT) < 1 ? kept : []), ...keptFrom(others)], seconds);
    boats[index] = step.boat;
    pushes[index] = null;
    if (isManned && commands.some(({ pull }) => pull !== 0)) rowedFor[index]! += seconds;
    return step.dips;
  };
  const bladesOf = (boat: BoatState): readonly Blade[] =>
    BOAT_SIDES.map((side) => ({ side, at: bladeAt(boat, side), under: boat.aloft ? 0 : Math.max(0, OAR.bladeHalfWide - boat.oars[side].height), isWet: !boat.aloft && wetShare(boat.oars[side]) > 0 }));
  const surfaceUnder = (at: Vec3): number => {
    const ground = world.groundAt(at);
    return Math.max(ground.under(normalize(at)).radius, ground.sea ?? -Infinity, world.waterAt(at)?.radius ?? -Infinity);
  };
  const berthed = (index: number): void => {
    [boats[index], settled[index], ashore[index], out[index], rowedFor[index]] = [moored[index]!, true, 0, 0, 0];
  };
  const shovedAbout = (): void => boats.forEach((boat, index) => {
    const pushed = afloat.pushed(rigid, index, boat);
    if (pushed) [boats[index], settled[index]] = [pushed, false];
  });
  const follow = (step: RigidStep, seconds: number): readonly Clatter[] => falling.flatMap((boat, index) => {
    comesBack[index] = boat ? 0 : Math.min(1, comesBack[index]! + seconds / TUMBLING.returns);
    if (!boat) return [];
    const now = tumbled(boat, rigid, step, seconds);
    falling[index] = isGone(now.boat) ? null : now.boat;
    if (isGone(now.boat)) bodiesOf(boat).forEach(({ body }) => rigid.remove(body));
    return now.sounds;
  });
  const drift = (elapsed: number, seconds: number, windAt?: WindAt, here?: Vec3): void => {
    boats.forEach((boat, index) => {
      if (index === aboard || settled[index]) return;
      out[index] = Math.max(0, out[index]! - seconds / BOARDING.oarsOutIn);
      const isPushed = pushes[index] !== null;
      moveOn(index, NO_ROWING, windAt?.(scale(boat.up, boat.radius)) ?? STILL_AIR, elapsed, seconds);
      const moved = boats[index]!;
      ashore[index] = moved.touching ? ashore[index]! + seconds : 0;
      if (out[index]! > 0 || isPushed || isInFlight(moved) || !(isStill(boat) || ashore[index]! > BOARDING.waitsAshore)) return;
      [settled[index], ashore[index]] = [true, 0];
      boats[index] = { ...moved, velocity: STILL_AIR, yawRate: 0, oars: [OAR_AT_REST, OAR_AT_REST] };
    });
    falling.forEach((boat, index) => (falling[index] = boat && floated(boat, rigid, world)));
    if (here) afloat.put(rigid, boats.map((boat, index) => (falling[index] ? null : { boat, aboardKilograms: index === aboard ? BOARDING.walkerMass : 0, gravity: gravityOf(groundOf(world, boat), scale(boat.up, boat.radius)) })), here);
  };
  const sideFree = (boat: BoatState): 1 | -1 | null => {
    const depthAt = (side: 1 | -1): number => boat.radius - groundOf(world, boat).under(besideAt(boat, side, BOARD_KEYS.standsAt, BOARDING.besideHull)).radius;
    const free = ([1, -1] as const).filter((side) => depthAt(side) > -BOARDING.highestShore);
    return free.reduce<1 | -1 | null>((best, side) => (best === null || depthAt(side) < depthAt(best) - 0.02 ? side : best), null);
  };
  const bottomBeside = (boat: BoatState, side: 1 | -1): Readonly<Record<Side, Vec3>> => {
    const stood = (foot: Side): Vec3 => {
      const z = BOARD_KEYS.standsAt + (foot === leadOf(side) ? 1 : -1) * BOARDING.footSpread;
      const spot = besideAt(boat, side, z, BOARDING.besideHull);
      const floor = Math.max(groundOf(world, boat).under(spot).radius, boat.radius - SWIM.depth - LIMB.thigh);
      return scale(spot, floor + LIMB.ankleHeight);
    };
    return { L: stood('L'), R: stood('R') };
  };
  const mayRise = (): boolean => aboard !== null && crossing === null && !isLeaving && boats[aboard]!.aloft === null && rowedFor[aboard]! >= SAILING.risesAfter && mayLeaveWater(boats[aboard]!, world);
  const heldWhileStanding = (now: Crossing, seconds: number): Crossing => {
    const boat = boats[aboard!]!;
    if (now.hop || now.at >= BOARD_KEYS.rides || boat.aloft) return now;
    const beside = besideAt(boat, now.side, BOARD_KEYS.standsAt, BOARDING.besideHull);
    const hand = pullOf((boat.radius - groundOf(world, boat).under(beside).radius) / SWIM.depth, scale(beside, boat.radius), world.waterAt);
    boats[aboard!] = heldBeside(boat, hand, seconds);
    const along = (foot: Vec3): Vec3 => add(foot, scale(hand, seconds));
    return now.bottom ? { ...now, bottom: { L: along(now.bottom.L), R: along(now.bottom.R) } } : now;
  };
  const edgeBy = (boat: BoatState, position: Vec3): RimNear => nearestRim(...seenFromAbove(boat, position));
  const mayHop = (boat: BoatState, { position, swim }: Pick<WalkerState, 'position' | 'swim'>): boolean => {
    const under = boat.radius - length(position);
    return swim === 0 && (boat.aloft === null || boat.aloft.isGrounded) && under < BOARDING.hops.deepest && under > -BOARDING.hops.highest;
  };
  const hopFrom = (boat: BoatState, { position, forward, speed }: WalkerState): Pick<Crossing, 'hop' | 'bottom'> => {
    const { nearest, within, feetApart } = BOARDING.hops;
    const hull = hullPlaced(boat);
    const ground = groundOf(world, boat);
    const { place, gap } = edgeBy(boat, position);
    const over = rimAt(place);
    const stands = besideRim(place, Math.max(nearest, Math.min(within, gap)));
    const reach = rowerReach(boat, 0);
    const way: HopWay = {
      over,
      hands: { L: rimAt(place - HOP.hands.apart), R: rimAt(place + HOP.hands.apart) },
      stands,
      floor: placedInside(hull, position)[1],
      reach,
      gravity: gravityOf(ground, position),
    };
    const flight = flightOf(way);
    const flies = scale(sub(reach.hips, stands), 1 / (flight.lands - flight.leaves));
    const inward = alongHull(boat, scale(over.outward, -1));
    const runsUp = Math.max(0, speed * dot(forward, inward) - dot(boat.velocity, inward));
    const stood = (foot: 1 | -1): Vec3 => {
      const spot = ontoWater(boat, add(stands, scale(over.along, foot * feetApart)));
      return scale(spot, ground.under(spot).radius + LIMB.ankleHeight);
    };
    return { hop: { way, flight, arrives: add(flies, scale(over.outward, -runsUp)) }, bottom: { L: stood(-1), R: stood(1) } };
  };
  const hopOn = (now: Crossing, { way, flight, arrives }: Hop, boat: BoatState, seconds: number): Reached => {
    const hull = hullPlaced(boat);
    const at = Math.min(flight.seconds, now.at + seconds);
    const { L, R } = now.bottom!;
    const moment = hoppingAt(at, way, flight, { L: placedInside(hull, L), R: placedInside(hull, R) });
    const landed = (when: number): number => eased((when - flight.lands) / HOP.sits);
    const lands = landed(at) - landed(now.at);
    if (lands > 0) boats[aboard!] = landedOn(boat, scale(alongHull(boat, arrives), lands), lands * flight.falls * BOARDING.hops.sinks, BOARDING.walkerMass);
    const lifted = (stood: Vec3): Vec3 => (at < flight.leaves ? stood : add(stood, scale(boat.velocity, seconds)));
    [load, shove] = [moment.load, 0];
    crossing = at === flight.seconds ? null : { ...now, at, bottom: { L: lifted(L), R: lifted(R) } };
    const reached = reachedPose(moment.stance);
    return inTheWorld({ ...reached, pose: blendedBodily(reached.pose, bentWithinRange(reached.pose), limbsFree(at, flight)) }, hull);
  };
  const keptInBalance = (boat: BoatState, reach: RowerReach, isDrifting: boolean, seconds: number): Reached => {
    const inHull = (way: Vec3): Vec3 => rotateByQuaternion(undone(hullPlaced(boat).turn), way);
    const speedsUp = scale(sub(boat.velocity, wentWith ?? boat.velocity), 1 / seconds);
    const gravity = gravityOf(groundOf(world, boat), scale(boat.up, boat.radius));
    const balanced = balancedRower(balance, reach, { up: inHull(boat.up), speedsUp: inHull(speedsUp), gravity, isDrifting }, seconds);
    [balance, wentWith] = [balanced.balance, boat.velocity];
    [load, shove] = [{ share: 1, across: balanced.shifts[0], along: SEAT[2] + balanced.shifts[2] }, 0];
    return balanced.reached;
  };
  const cross = (now: Crossing, boat: BoatState, seconds: number): Reached => {
    if (now.hop) return hopOn(now, now.hop, boat, seconds);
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
        const floor = scale(direction, hit.radius);
        const boat = boats.find((each, index) => !falling[index] && isBeside(each, floor) && overHull(each, direction).beside <= 0);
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
      if (mayHop(boat, walker)) {
        const { place } = edgeBy(boat, walker.position);
        return { spot: ontoWater(boat, besideRim(place, BOARDING.stands.afoot)), facing: alongHull(boat, scale(rimAt(place).outward, -1)), leaps: true };
      }
      const side = sideOf(boat, walker);
      const [x, , z] = placedInside(hullPlaced(boat), scale(normalize(walker.position), boat.radius));
      const isRoundTheEnd = Math.abs(z - BOARD_KEYS.standsAt) > BOARDING.goesRound.within && side * x < BOARDING.goesRound.until;
      return { spot: isRoundTheEnd ? normalize(add(scale(boat.up, boat.radius), add(scale(portOf(boat), side * BOARDING.goesRound.to), scale(boat.bow, z)))) : besideAt(boat, side, BOARD_KEYS.standsAt, BOARDING.besideHull), facing: scale(portOf(boat), -side) };
    },
    hold: ({ position, drift: hand }, seconds) => {
      const index = nearestTo(position);
      if (aboard !== null || index === null) return hand;
      if (settled[index] || boats[index]!.touching) return NO_DRIFT;
      boats[index] = heldBeside(boats[index]!, hand, seconds);
      return hand;
    },
    board: (walker, elapsed) => {
      const index = nearestTo(walker.position);
      if (aboard !== null || index === null) return false;
      aboard = index;
      const boat = settled[index] ? bobbing(boats[index]!, elapsed) : boats[index]!;
      const side = sideOf(boat, walker);
      boats[index] = boat;
      [load, swing, out[index]] = [NO_LOAD, 0, 0];
      crossing = { way: 1, side, at: mayHop(boat, walker) ? Math.min(HOP.coils.lowest, length(boat.velocity) * BOARDING.hops.coiledPerSpeed) : 0, across: side * halfBeamAt(BOARD_KEYS.standsAt), ...(mayHop(boat, walker) ? hopFrom(boat, walker) : { bottom: bottomBeside(boat, side) }) };
      settled[index] = false;
      return true;
    },
    leave: () => {
      if (aboard === null || crossing !== null || isLeaving) return false;
      const boat = boats[aboard]!;
      if (boat.aloft && boat.aloft.above > SAILING.leavesUnder) return false;
      isLeaving = sideFree(boat) !== null;
      if (isLeaving && boat.aloft) boats[aboard] = sentAloft(boat, 'settle');
      return isLeaving;
    },
    isAloft: () => aboard !== null && boats[aboard]!.aloft !== null,
    mayRise,
    turnAloft: () => {
      if (aboard === null) return false;
      const boat = boats[aboard]!;
      if (boat.aloft && !isLeaving) boats[aboard] = sentAloft(boat, boat.aloft.goal === 'settle' ? 'rise' : 'settle');
      else if (mayRise()) boats[aboard] = sentAloft(boat, 'rise');
      else return false;
      return true;
    },
    leapOff: (walker) => {
      if (aboard === null || crossing !== null) return null;
      const index = aboard;
      const boat = boats[index]!;
      if (!boat.aloft || boat.aloft.above <= SAILING.leavesUnder) return null;
      const port = portOf(boat);
      const side = dot(walker.forward, boat.bow) < 0 ? 1 : -1;
      const { up, aside } = BOARDING.leapsOff;
      const springs = add(scale(boat.up, up), scale(port, side * aside));
      const hull = hullPlaced(boat);
      const velocity = add(boat.velocity, scale(boat.up, boat.aloft.climb));
      falling[index] = letFall({
        hull,
        oars: BOAT_SIDES.map((oar) => placedWithin(hull, oarShown(boat, oar, out[index]!))),
        velocity,
        spin: scale(boat.up, boat.yawRate),
        shove: { at: placedPoint(hull, SEAT), impulse: scale(springs, -BOARDING.walkerMass) },
      }, rigid);
      berthed(index);
      [aboard, crossing, isLeaving, load, shove] = [null, null, false, NO_LOAD, 0];
      const leaves = add(velocity, springs);
      const level = tangentPart(leaves, boat.up);
      return { ...walker, position: scale(boat.up, boat.radius), forward: normalize(scale(port, side)), speed: length(level), fallSpeed: -dot(leaves, boat.up), grounded: false, swim: 0, wading: 0, air: 1, airJumps: 0, jumpHeld: true };
    },
    abandon: () => {
      [aboard, crossing, isLeaving, load, shove] = [null, null, false, NO_LOAD, 0];
    },
    ride: (walker, commands, wind, elapsed, seconds, climbs = 0) => {
      const index = aboard!;
      const wasCrossing = crossing !== null;
      if (crossing) crossing = heldWhileStanding(crossing, seconds);
      if (!wasCrossing) out[index] = Math.max(0, Math.min(1, out[index]! + ((isLeaving ? -1 : 1) * seconds) / BOARDING.oarsOutIn));
      const isRowing = !wasCrossing && !isLeaving && out[index]! >= 1;
      const dips = moveOn(index, isRowing ? commands : NO_ROWING, wasCrossing ? [0, 0, 0] : wind, elapsed, seconds, isRowing ? climbs : 0);
      const boat = boats[index]!;
      if (!wasCrossing && isLeaving && out[index]! <= 0) {
        const side = sideFree(boat) ?? 1;
        isLeaving = false;
        crossing = { way: -1, side, at: BOARD_KEYS.seconds, bottom: null, across: 0 };
      }
      const effort = Math.max(...commands.map(({ pull, hold }) => (hold ? 0.4 : Math.abs(pull)))) * (commands.some(({ hard }) => hard) ? 0.85 : 0.42);
      const shared = { middle: boat.up, radius: boat.radius, sway: swayOf(boat), dips, blades: bladesOf(boat), hasLeft: false, isAloft: airShare(boat) > 0 };
      if (crossing) {
        [balance, wentWith] = [SEATED_STILL, null];
        const now = crossing;
        const reached = cross(now, boat, seconds);
        const at = crossing?.at ?? (now.hop ? now.hop.flight.seconds : now.way > 0 ? BOARD_KEYS.seconds : 0);
        const { from, to } = now.hop ? { from: BOARDING.hops.camera.from, to: now.hop.flight.lands + BOARDING.hops.camera.settles } : BOARDING.camera;
        const share = eased((at - from) / (to - from));
        const hasLeft = crossing === null && now.way < 0;
        const carried = carriedWalker(walker, boat, now.hop ? fromTheEdge(boat, now.hop) : fromTheSide(boat, now.side), share, groundOf(world, boat));
        const ride = { ...shared, ...reached, walker: hasLeft ? facingAsHeSat(carried) : carried, load, effort: 0.3 * load.share, hasLeft };
        if (hasLeft) [aboard, load, shove] = [null, NO_LOAD, 0];
        return ride;
      }
      const reach = rowerReach(boat, out[index]!);
      swing = out[index]! * ((2 * (rowerLean(rowerReach(boat)) - ROWER.leanBack)) / (ROWER.leanForward - ROWER.leanBack) - 1);
      const reached = keptInBalance(boat, reach, isRowing && commands.every(({ pull, hold }) => pull === 0 && !hold), seconds);
      return { ...shared, ...inTheWorld(reached, hullPlaced(boat)), walker: carriedWalker(walker, boat, fromTheSide(boat, 1), 1, groundOf(world, boat)), load, effort: isRowing ? effort : 0.1 };
    },
    drift,
    follow: (step, seconds) => {
      shovedAbout();
      return follow(step, seconds);
    },
    hands: createShoving(),
    enter: (shared) => (rigid = shared),
    tumbling: () => falling.flatMap((boat) => boat ?? []),
    heavies: () => falling.flatMap((boat) => (boat && boat.fading < STRIKES_UNTIL_FADED ? heaviesOf(boat) : [])),
    layAgain: () => moorings.forEach((mooring, index) => {
      if (boats[index] !== moored[index]) return;
      moored[index] = laid(mooring);
      boats[index] = moored[index];
    }),
    nudge: ({ position, forward, speed, swim = 0 }) => {
      const { within, fully, faces, from, strongest, swimming, spentAt } = BOARDING.nudges;
      if (aboard !== null || speed < from) return;
      boats.forEach((boat, index) => {
        if (falling[index] || !isBeside(boat, position)) return;
        const { beside } = overHull(boat, position);
        if (beside > within) return;
        const { at: [across, , along], outward } = rimAt(edgeBy(boat, position).place);
        if (dot(forward, alongHull(boat, outward)) > -faces) return;
        const level = normalize(tangentPart(forward, boat.up));
        const yields = 1 - dot(wayAt(boat, across, along), level) / (speed * spentAt);
        if (yields <= 0) return;
        const newtons = (strongest + (swimming - strongest) * swim) * Math.min(1, yields) * (1 - smoothstep(fully, within, beside));
        settled[index] = false;
        pushes[index] ??= { force: scale(level, newtons), across, along };
      });
    },
    atEdge: (walker, pace, seconds) => {
      const { within, faces, from } = BOARDING.nudges;
      const { afoot, swimming, follows, strikes } = BOARDING.stands;
      const index = aboard === null && (walker.grounded || walker.swim > 0) ? nearestTo(walker.position) : null;
      const beside = index === null ? Infinity : overHull(boats[index]!, walker.position).beside;
      if (index === null || beside > within || beside <= 0) return { walker, rim: null };
      const boat = boats[index]!;
      const { place } = edgeBy(boat, walker.position);
      const { at, outward } = rimAt(place);
      const off = alongHull(boat, outward);
      const comes = -dot(walker.forward, off);
      const goes = -dot(wayAt(boat, at[0], at[2]), off);
      const short = afoot + (swimming - afoot) * walker.swim - beside;
      const isPushing = comes > faces && pace > from;
      const gives = comes * walker.speed - goes;
      const kept: WalkerState = short <= 0 ? walker : { ...walker, position: scale(normalize(add(walker.position, scale(off, short))), length(walker.position)), speed: comes > faces ? Math.min(walker.speed, Math.max(0, goes + follows) / comes) : walker.speed };
      if (short > 0 && isPushing && gives > strikes) {
        const shared = (BOARDING.walkerMass * HULL.mass) / (BOARDING.walkerMass + HULL.mass);
        pushes[index] = { force: scale(off, (-shared * gives) / seconds), across: at[0], along: at[2] };
        settled[index] = false;
      }
      return { walker: kept, rim: comes > faces && walker.swim === 0 && (isPushing || goes < BOARDING.stands.letsGoAt) ? { hull: hullPlaced(movedOn(boat, seconds)), place, pushes: isPushing ? 1 : 0 } : null };
    },
    casting: (from, elapsed, behind = () => [0, 0, 0]) => {
      const { under, lines, ribs } = BOARDING.castsFrom;
      return boats
        .map((boat, index) => ({ boat, index, metres: distanceBetween(scale(boat.up, boat.radius), from) }))
        .filter(({ index, metres }) => !falling[index] && metres < BOARDING.castsWithin)
        .sort((a, b) => a.metres - b.metres)
        .slice(0, BOARDING.mostCasting)
        .map(({ boat, index }) => {
          const placed = hullPlaced(settled[index] ? bobbing(boat, elapsed) : boat);
          const hull = { ...placed, at: add(placed.at, behind(index * ROWS_PER_BOAT)) };
          const shown = ribs.map((rib) => ({ radius: rib.radius, points: lines.map((line) => placedPoint(hull, [line * rib.wide, -under, rib.along])) }));
          return shown.slice(1).flatMap((rib, before) => rib.points.map((to, line) => ({ from: shown[before]!.points[line]!, to, fromRadius: shown[before]!.radius, toRadius: rib.radius })));
        });
    },
    pack: (elapsed, target) => {
      boats.forEach((boat, index) => {
        const shown = settled[index] ? bobbing(boat, elapsed) : boat;
        const hull = hullPlaced(shown);
        const fallen = falling[index];
        const faded = fallen ? fallen.fading : 1 - comesBack[index]!;
        (fallen ? rowsOf(fallen) : [hull, ...BOAT_SIDES.map((side) => placedWithin(hull, oarShown(shown, side, out[index]!)))]).forEach(({ turn, at }, row) => target.set([...turn, ...at, index + MOST_FADED * faded], (index * ROWS_PER_BOAT + row) * BOAT_ROW_FLOATS));
      });
      return target;
    },
    thrusts: () => boats.flatMap(({ aloft, radius }, boat) => {
      const fallen = falling[boat];
      if (fallen) {
        const { at } = fallen.hull.motion;
        return [{ boat, lift: 0, sheds: lightOf(fallen), surface: surfaceUnder(at) }];
      }
      return aloft === null ? [] : [{ boat, lift: thrustOf(aloft), sheds: 0, surface: radius - aloft.above - (aloft.isOverWater ? 0 : ROWBOAT.draft) }];
    }),
    record: () => ({ moved: boats.flatMap(({ up, bow, radius, aloft }, index) => (boats[index] === moored[index] ? [] : [{ index, up, bow, radius, isAloft: aloft !== null }])), aboard }),
    resume: (record) => {
      record.moved.filter(({ index }) => index in boats).forEach(({ index, up, bow, ...rest }) => {
        settled[index] = false;
        boats[index] = resumed({ ...rest, index, up: normalize(up), bow: normalize(tangentPart(bow, up)) });
      });
      if (record.aboard === null || !(record.aboard in boats)) return;
      [aboard, crossing, isLeaving, load, shove] = [record.aboard, null, false, NO_LOAD, 0];
      [balance, wentWith] = [SEATED_STILL, null];
      [settled[aboard], out[aboard]] = [false, 0];
    },
  };
}
