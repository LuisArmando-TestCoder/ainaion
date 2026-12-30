/** @central How the great ship flies. The stick asks for turning, never for an angle: pitch, yaw and roll swell and fade, the wings bank into a turn by themselves, and the ship slides a little before it follows its nose. Near the planet the sky holds it level and carries it round the curve of the world, and the land pushes back gently long before it could be touched; far out its engines no longer carry its weight, and the masses around it bend its way. Lifting off and landing are smooth paths that begin with the speed the ship already has. */
import { rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { gapTo, type Capsule, nearestOn } from '../math/capsule.ts';
import { facingTurn, type Pose } from '../math/pose.ts';
import { blendedTurn, joined, turnAbout, turnBetween, unitTurn } from '../math/quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';

export const SPACEFLIGHT = {
  turnRates: { pitch: 1.05, yaw: 0.72, roll: 2.1 },
  turnEases: 4.2,
  slowerTurnsBoosting: 0.45,
  bank: 0.85,
  bankEases: 3.2,
  levels: 1.1,
  levelsWithin: [90, 260],
  speed: { hover: 0, air: 64, space: 130, airBoost: 155, spaceBoost: 340 },
  spaceFrom: [130, 420],
  speedEases: 1.15,
  throttleRate: 0.65,
  liftedThrottle: 0.42,
  boostEases: 1.6,
  grip: 2.4,
  clearance: 7,
  closest: 2,
  looksAheadSeconds: [0, 0.3, 0.6, 1, 1.5, 2.1],
  floorRises: 5,
  floorSinks: 1.3,
  pullsOut: 95,
  climbsOut: 4,
  fastestClimb: 60,
  holdEases: 9,
  hardestHold: 420,
  feltHold: 12,
  roomLift: 34,
  noseLifts: 1.4,
  nearlyLevel: 0.3,
  settlesLevel: 0.5,
  roomCushion: 20,
  ceiling: 160000,
  ceilingSoft: 24000,
  leap: { from: 420, slowUnder: 1000, chargeSeconds: 1.5, dropSeconds: 0.35, metresPerSecond: 24000, perMetreOut: 0.7, outward: 6000, speedEases: 1.6, slowsBy: 7, grip: 9, turns: 0.3, homesWithin: 0.7, homes: 1.6 },
  spools: 1.15,
  winds: 0.9,
  liftMetres: 17,
  liftSeconds: 3,
  landWithin: 110,
  landing: { metresPerSecond: 24, briefest: 3.4, longest: 8, dropSpeed: 3.2, turnsBy: 0.75 },
} as const;

export interface Helm {
  readonly pitch: number;
  readonly yaw: number;
  readonly roll: number;
  readonly push: number;
  readonly boosts: boolean;
  readonly lifts: boolean;
  readonly leaps: boolean;
}

export const HANDS_OFF: Helm = { pitch: 0, yaw: 0, roll: 0, push: 0, boosts: false, lifts: false, leaps: false };

interface Descent {
  readonly from: Vec3;
  readonly leaving: Vec3;
  readonly to: Vec3;
  readonly fromTurn: Quaternion;
  readonly toTurn: Quaternion;
  readonly seconds: number;
}

export type CraftMode = 'standing' | 'lifting' | 'flying' | 'landing';

export interface Craft {
  readonly mode: CraftMode;
  readonly at: Vec3;
  readonly turn: Quaternion;
  readonly velocity: Vec3;
  readonly rates: Vec3;
  readonly bank: number;
  readonly throttle: number;
  readonly pace: number;
  readonly boost: number;
  readonly leap: number;
  readonly spool: number;
  readonly floor: number;
  readonly since: number;
  readonly descent: Descent | null;
}

export interface FlightSpace {
  readonly surfaceRadius: (direction: Vec3) => number;
  readonly seaRadius: number;
  readonly rooms: readonly Capsule[];
  readonly pullAt?: (at: Vec3) => Vec3;
  readonly goals?: (at: Vec3) => readonly Vec3[];
}

const NOSE: Vec3 = [0, 0, 1];
const TOP: Vec3 = [0, 1, 0];
const SIDE: Vec3 = [1, 0, 0];
const easing = (rate: number, seconds: number): number => 1 - Math.exp(-rate * seconds);
const between = (from: number, to: number, share: number): number => from + (to - from) * share;
const clamped = (value: number, least = 0, most = 1): number => Math.max(least, Math.min(most, value));
const eased = (share: number): number => share * share * (3 - 2 * share);

export const noseOf = ({ turn }: Pick<Craft, 'turn'>): Vec3 => rotateByQuaternion(turn, NOSE);
export const topOf = ({ turn }: Pick<Craft, 'turn'>): Vec3 => rotateByQuaternion(turn, TOP);
export const heightOver = ({ at }: Pick<Craft, 'at'>, { surfaceRadius, seaRadius }: FlightSpace): number => length(at) - Math.max(seaRadius, surfaceRadius(normalize(at)));

export function standingCraft({ at, turn }: Pick<Pose, 'at' | 'turn'>): Craft {
  return { mode: 'standing', at, turn, velocity: [0, 0, 0], rates: [0, 0, 0], bank: 0, throttle: 0, pace: 0, boost: 0, leap: 0, spool: 0, floor: length(at), since: 0, descent: null };
}

export function shownPose({ at, turn, bank }: Craft, size: number): Pose {
  return { at, turn: joined(turn, turnAbout(NOSE, bank)), size };
}

function stand(craft: Craft, helm: Helm, seconds: number): Craft {
  const spool = clamped(craft.spool + (helm.lifts ? SPACEFLIGHT.spools : -SPACEFLIGHT.winds) * seconds);
  return spool >= 1 ? { ...craft, spool, mode: 'lifting', since: 0 } : { ...craft, spool, since: craft.since + seconds };
}

function lift(craft: Craft, seconds: number): Craft {
  const before = clamped(craft.since / SPACEFLIGHT.liftSeconds);
  const after = clamped((craft.since + seconds) / SPACEFLIGHT.liftSeconds);
  const up = normalize(craft.at);
  const pace = SPACEFLIGHT.speed.air * SPACEFLIGHT.liftedThrottle * after ** 3;
  const velocity = add(scale(up, ((eased(after) - eased(before)) * SPACEFLIGHT.liftMetres) / seconds), scale(noseOf(craft), pace));
  const at = add(craft.at, scale(velocity, seconds));
  const lifted: Craft = { ...craft, at, velocity, turn: unitTurn(joined(turnBetween(up, normalize(at)), craft.turn)), throttle: SPACEFLIGHT.liftedThrottle * after, pace, floor: length(at) - SPACEFLIGHT.liftMetres, since: craft.since + seconds };
  return after >= 1 ? { ...lifted, mode: 'flying', since: 0 } : lifted;
}

function curve({ from, leaving, to, seconds }: Descent, share: number): Vec3 {
  const [square, cube] = [share * share, share ** 3];
  const arriving = scale(normalize(to), -SPACEFLIGHT.landing.dropSpeed);
  return add(add(scale(from, 2 * cube - 3 * square + 1), scale(leaving, (cube - 2 * square + share) * seconds)), add(scale(to, 3 * square - 2 * cube), scale(arriving, (cube - square) * seconds)));
}

function land(craft: Craft, space: FlightSpace, seconds: number): Craft {
  const descent = craft.descent!;
  const since = craft.since + seconds;
  const share = clamped(since / descent.seconds);
  const settling = eased(clamped(share / SPACEFLIGHT.landing.turnsBy));
  const wished = curve(descent, share);
  const up = normalize(wished);
  const upcoming = SPACEFLIGHT.looksAheadSeconds.map((later) => normalize(curve(descent, clamped(share + later / descent.seconds))));
  const highest = Math.max(space.seaRadius, ...upcoming.map(space.surfaceRadius)) + SPACEFLIGHT.clearance * (1 - eased(share));
  const floor = craft.floor + (highest - craft.floor) * easing(SPACEFLIGHT.floorRises, seconds);
  const settled = clamped((share - SPACEFLIGHT.landing.turnsBy) / (1 - SPACEFLIGHT.landing.turnsBy));
  const at = share >= 1 ? descent.to : scale(up, Math.max(length(wished), between(floor, length(descent.to), eased(settled))));
  const flying: Craft = { ...craft, at, floor, since, velocity: scale(sub(at, craft.at), 1 / seconds), turn: blendedTurn([descent.fromTurn, descent.toTurn], [1 - settling, settling]), bank: craft.bank * Math.exp(-SPACEFLIGHT.bankEases * seconds), rates: scale(craft.rates, Math.exp(-SPACEFLIGHT.turnEases * seconds)), throttle: craft.throttle * Math.exp(-seconds), boost: craft.boost * Math.exp(-SPACEFLIGHT.boostEases * seconds), spool: 1 - 0.6 * eased(share) };
  return share >= 1 ? { ...standingCraft({ at: descent.to, turn: descent.toTurn }), spool: flying.spool } : flying;
}

export function beginLanding(craft: Craft, to: Vec3, up: Vec3 = normalize(to), briefest: number = SPACEFLIGHT.landing.briefest): Craft {
  const { metresPerSecond, longest } = SPACEFLIGHT.landing;
  const seconds = clamped((distanceBetween(craft.at, to) + length(craft.velocity)) / metresPerSecond, briefest, longest);
  const ahead = tangentPart(noseOf(craft), up);
  const facing = length(ahead) > 0.1 ? ahead : tangentPart(topOf(craft), up);
  return { ...craft, mode: 'landing', since: 0, descent: { from: craft.at, leaving: craft.velocity, to, fromTurn: shownPose(craft, 1).turn, toTurn: facingTurn(facing, up), seconds }, bank: 0 };
}

function turnedBy(craft: Craft, helm: Helm, near: number, seconds: number): Pick<Craft, 'turn' | 'rates' | 'bank'> {
  const { turnRates, turnEases, slowerTurnsBoosting, bank: mostBank, bankEases, levels } = SPACEFLIGHT;
  const nimble = (1 - slowerTurnsBoosting * craft.boost) * (isLeaping(craft) ? SPACEFLIGHT.leap.turns : 1);
  const wanted: Vec3 = [-helm.pitch * turnRates.pitch * nimble, -helm.yaw * turnRates.yaw * nimble, helm.roll * turnRates.roll];
  const rates = craft.rates.map((rate, axis) => rate + (wanted[axis]! - rate) * easing(turnEases, seconds)) as unknown as Vec3;
  const up = normalize(craft.at);
  const [side, top] = [rotateByQuaternion(craft.turn, SIDE), topOf(craft)];
  const upright = Math.sqrt(Math.max(0, 1 - dot(noseOf(craft), up) ** 2));
  const leaning = Math.atan2(dot(up, side), dot(up, top));
  const levelling = -leaning * near * upright * (1 - Math.min(1, Math.abs(helm.roll) * 3)) * easing(levels, seconds);
  const spun = joined(joined(craft.turn, turnAbout(TOP, rates[1] * seconds)), turnAbout(SIDE, rates[0] * seconds));
  const bank = craft.bank + ((-rates[1] / turnRates.yaw) * mostBank - craft.bank) * easing(bankEases, seconds);
  return { turn: joined(spun, turnAbout(NOSE, rates[2] * seconds + levelling)), rates, bank };
}

export const isLeaping = ({ leap }: Pick<Craft, 'leap'>): boolean => leap >= 1;

const tooFar = (height: number): number => clamped((height - SPACEFLIGHT.ceiling + SPACEFLIGHT.ceilingSoft) / SPACEFLIGHT.ceilingSoft);

function leapSpeed(height: number, climbs: number): number {
  const { metresPerSecond, slowUnder, perMetreOut, outward } = SPACEFLIGHT.leap;
  const out = clamped(climbs * 2);
  const pace = Math.min(metresPerSecond, SPACEFLIGHT.speed.spaceBoost + Math.max(0, height - slowUnder) * perMetreOut + outward * out);
  return between(pace, SPACEFLIGHT.speed.spaceBoost, out * tooFar(height));
}

export function turnedToward(craft: Craft, way: Vec3, share: number): Quaternion {
  const nose = noseOf(craft);
  return unitTurn(joined(turnBetween(nose, normalize(add(nose, scale(sub(way, nose), share)))), craft.turn));
}

function drawnToGoal(craft: Craft, helm: Helm, { goals }: FlightSpace, seconds: number): Craft {
  const nose = noseOf(craft);
  const ways = [scale(normalize(craft.at), -1), ...(goals?.(craft.at) ?? [])];
  const goal = ways.reduce((best, way) => (dot(way, nose) > dot(best, nose) ? way : best));
  if (dot(nose, goal) < Math.cos(SPACEFLIGHT.leap.homesWithin)) return craft;
  const free = 1 - clamped(Math.hypot(helm.pitch, helm.yaw));
  return { ...craft, turn: turnedToward(craft, goal, free * easing(SPACEFLIGHT.leap.homes, seconds)) };
}

export function speedWanted({ throttle, boost }: Pick<Craft, 'throttle' | 'boost'>, height: number): number {
  const out = smoothstep(SPACEFLIGHT.spaceFrom[0], SPACEFLIGHT.spaceFrom[1], height);
  const { hover, air, space, airBoost, spaceBoost } = SPACEFLIGHT.speed;
  return between(between(hover, between(air, space, out), throttle), between(airBoost, spaceBoost, out), boost);
}

function fly(craft: Craft, helm: Helm, space: FlightSpace, seconds: number): Craft {
  const height = length(craft.at) - space.seaRadius;
  const near = 1 - smoothstep(SPACEFLIGHT.levelsWithin[0], SPACEFLIGHT.levelsWithin[1], height);
  const boost = craft.boost + ((helm.boosts ? 1 : 0) - craft.boost) * easing(SPACEFLIGHT.boostEases, seconds);
  const throttle = clamped(craft.throttle + helm.push * SPACEFLIGHT.throttleRate * seconds);
  const { leap: leaps } = SPACEFLIGHT;
  const leap = clamped(craft.leap + (helm.leaps && height > leaps.from ? seconds / leaps.chargeSeconds : -seconds / leaps.dropSeconds));
  const isAway = leap >= 1;
  const steered = turnedBy(craft, helm, near, seconds);
  const turned = isAway ? drawnToGoal({ ...craft, ...steered }, helm, space, seconds) : steered;
  const aimedPace = isAway ? leapSpeed(height, dot(noseOf(craft), normalize(craft.at))) : speedWanted({ throttle, boost }, height);
  const isSlowing = craft.pace > SPACEFLIGHT.speed.spaceBoost * 1.2 && aimedPace < craft.pace;
  const pace = craft.pace + (aimedPace - craft.pace) * easing(isSlowing ? leaps.slowsBy : isAway ? leaps.speedEases : SPACEFLIGHT.speedEases, seconds);
  const nose = noseOf(turned);
  const wanted = scale(nose, pace);
  let velocity = add(craft.velocity, scale(sub(wanted, craft.velocity), easing(isAway || isSlowing ? leaps.grip : SPACEFLIGHT.grip, seconds)));
  if (space.pullAt) velocity = add(velocity, scale(space.pullAt(craft.at), (1 - near) * seconds));

  const groundAt = (later: number): number => {
    const direction = normalize(add(craft.at, scale(velocity, later)));
    return Math.max(space.seaRadius, space.surfaceRadius(direction));
  };
  const highest = Math.max(...SPACEFLIGHT.looksAheadSeconds.map(groundAt)) + SPACEFLIGHT.clearance;
  const floor = craft.floor + (highest - craft.floor) * easing(highest > craft.floor ? SPACEFLIGHT.floorRises : SPACEFLIGHT.floorSinks, seconds);
  const up = normalize(craft.at);
  const gap = length(craft.at) - floor;
  const sinking = dot(velocity, up);
  const slowestClimb = gap > 0 ? -Math.sqrt(2 * SPACEFLIGHT.pullsOut * gap) : Math.min(SPACEFLIGHT.fastestClimb, -gap * SPACEFLIGHT.climbsOut);
  const held = isAway || isSlowing ? 0 : Math.max(0, slowestClimb - sinking);
  velocity = add(velocity, scale(up, Math.min(held * easing(SPACEFLIGHT.holdEases, seconds), SPACEFLIGHT.hardestHold * seconds)));
  const low = clamped(held / SPACEFLIGHT.feltHold);
  const over = tooFar(height);
  if (over > 0 && sinking > 0) velocity = sub(velocity, scale(up, sinking * over * easing(SPACEFLIGHT.turnEases, seconds)));
  for (const room of isAway ? [] : space.rooms) {
    const close = clamped(1 - gapTo(room, craft.at) / SPACEFLIGHT.roomCushion);
    if (close <= 0) continue;
    const away = normalize(sub(craft.at, nearestOn(room, craft.at)));
    velocity = add(velocity, scale(away, (Math.max(0, -dot(velocity, away)) + SPACEFLIGHT.roomLift) * close * close * easing(SPACEFLIGHT.turnEases, seconds)));
  }
  const moved = add(craft.at, scale(velocity, seconds));
  const below = normalize(moved);
  const touching = Math.max(space.seaRadius, space.surfaceRadius(below)) + SPACEFLIGHT.closest;
  const at = length(moved) < touching ? scale(below, touching) : moved;
  const carried = turnBetween(up, normalize(add(scale(up, 1 - near), scale(normalize(at), near))));
  const climbing = dot(nose, up);
  const idle = 1 - Math.min(1, Math.abs(helm.pitch) * 3);
  const nearlyLevel = Math.abs(climbing) < SPACEFLIGHT.nearlyLevel ? near * idle * SPACEFLIGHT.settlesLevel : 0;
  const pitchedBack = climbing * easing(nearlyLevel, seconds) + (Math.min(0, climbing) * low + Math.max(0, climbing) * over) * easing(SPACEFLIGHT.noseLifts, seconds);
  return { ...craft, ...turned, turn: unitTurn(joined(joined(carried, turned.turn), turnAbout(SIDE, pitchedBack))), at, velocity: rotateByQuaternion(carried, velocity), boost, leap, throttle, pace, floor, spool: 1, since: craft.since + seconds };
}

export function stepCraft(craft: Craft, helm: Helm, space: FlightSpace, seconds: number): Craft {
  switch (craft.mode) {
    case 'standing':
      return stand(craft, helm, seconds);
    case 'lifting':
      return lift(craft, seconds);
    case 'landing':
      return land(craft, space, seconds);
    case 'flying':
      return fly(craft, helm, space, seconds);
  }
}
