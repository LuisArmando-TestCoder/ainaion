/** @central The hoverboard on its own, after its rider came down on anything but the soles. First it is a loose thing among all others (physics/rigid), thrown off with the speed and the spin it had. Then it rights itself and comes home like a patient car without a driver: physics/board-parking.ts finds a free, level spot close to the rider and a way there round whatever stands between, physics/hover-ride.ts moves the board as ever, and `steeredHome` is its driver, who slows early. The last stretch is a soft spring into the spot, without touching the rider. It follows whoever walks on. Only where no way leads home it flies over in an arc that clears what is under it. */
import type { Quaternion } from '../math/dual-quaternion.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { type Pose, poseBetween } from '../math/pose.ts';
import { blendedTurn } from '../math/quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { sprungToward } from '../mappings/rigging/index.ts';
import { HOVERBOARD } from '../world/hoverboard.ts';
import { parkingSpot, type Rider, wayToPark } from './board-parking.ts';
import { HOVER, NO_RIDER_ASK, type RideLand, type RiderAsk, type RideState, setOff, stepRide } from './hover-ride.ts';
import { box, type BodyId } from './rigid/index.ts';
import { MATTERS, type RigidBodies } from './rigid-bodies.ts';
import { frameTurn } from './trick-flight.ts';

export const BOARD_HOMING = {
  thrown: { kilograms: 4, drag: { through: 0.05, turning: 0.5, touching: 1.4 }, pops: 2.6, whirls: 7, least: 0.7, most: 2.4, calmBelow: 3.5, divesTo: 0.15 },
  drives: { fastest: 5, slowsOver: 6, creeps: 0.8, corners: 0.35, turnsBy: 2.2, cornersAt: 0.7, looksAgain: 1.5, riderMoves: 0.7 },
  parks: { within: 0.8, slowerThan: 1.6, spring: { rate: 2.4, damping: 1 }, turns: 2.6, settledWithin: 0.02 },
  givesUp: { stuckFor: 6, nears: 0.3 },
  arc: { metresPerSecond: 7, least: 1.2, rises: 0.22, steeper: [1, 2, 3.5, 6] },
  leftBehind: 5,
  waitsFor: 40,
} as const;

interface Thrown {
  readonly stage: 'thrown';
  readonly body: BodyId;
  readonly spent: number;
}

interface Driving {
  readonly stage: 'driving';
  readonly state: RideState;
  readonly plan: Plan | null;
  readonly nearest: number;
  readonly since: number;
}

interface Plan {
  readonly spot: Pose;
  readonly way: readonly Vec3[];
  readonly rider: Vec3;
  readonly isDown: boolean;
  readonly age: number;
}

interface Parking {
  readonly stage: 'parking';
  readonly at: Pose;
  readonly speed: Vec3;
  readonly spot: Pose;
}

interface Flying {
  readonly stage: 'flying';
  readonly from: Pose;
  readonly share: number;
  readonly seconds: number;
  readonly rises: number;
}

export type Homing = Thrown | Driving | Parking | Flying | { readonly stage: 'waiting'; readonly at: Pose; readonly spent: number };

const DRIVERLESS: RiderAsk = { ...NO_RIDER_ASK, isDriverless: true };
const AT_REST: Vec3 = [0, 0, 0];
const mixed = (from: number, to: number, share: number): number => from + (to - from) * share;
const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));
const poseOf = ({ at, up, nose }: RideState): Pose => ({ at, turn: frameTurn(up, nose), size: 1 });
const axisOf = (turn: Quaternion, axis: Vec3): Vec3 => normalize(rotateByQuaternion(turn, axis));
const BODY = box([HOVERBOARD.wide / 2, 0.035, HOVERBOARD.long / 2]);

export function thrownOff(rigid: RigidBodies, { at, turn }: Pose, velocity: Vec3, spin: Vec3): Homing {
  const { kilograms, drag, pops, whirls } = BOARD_HOMING.thrown;
  const up = normalize(at);
  const body = rigid.add({
    motion: 'dynamic', layer: 'debris', matter: MATTERS.board, parts: [BODY], kilograms, drag,
    at: add(at, scale(up, 0.1)), turn, velocity: add(velocity, scale(up, pops)), spin: add(spin, scale(cross(up, normalize(tangentPart(add(velocity, cross(up, [1, 0, 0])), up))), whirls)),
  });
  return { stage: 'thrown', body, spent: 0 };
}

export function steeredHome({ at, velocity, nose, up }: RideState, goal: Vec3, isCorner = false): RiderAsk {
  const { fastest, slowsOver, turnsBy, creeps, corners } = BOARD_HOMING.drives;
  const way = tangentPart(sub(goal, at), up);
  const metres = length(way);
  const off = Math.atan2(dot(cross(nose, way), up), dot(nose, way));
  const speed = length(velocity);
  const wanted = Math.max(creeps, fastest * mixed(isCorner ? corners : 0, 1, smoothstep(0, slowsOver, metres)) * Math.max(0, Math.cos(off)) ** 2);
  return { ...DRIVERLESS, steer: clamp(-off * turnsBy, -1, 1), throttle: speed > wanted * 1.2 ? -1 : wanted / HOVER.paces.cruises };
}

const drivingFrom = (state: RideState): Driving => ({ stage: 'driving', state, plan: null, nearest: Infinity, since: 0 });

const comesDown = (rigid: RigidBodies, body: BodyId, home: Vec3): Driving => {
  const { at, turn, velocity } = rigid.motion(body);
  rigid.remove(body);
  const nose = axisOf(turn, [0, 0, 1]);
  const leads = dot(nose, sub(home, at)) < 0 ? scale(nose, -1) : nose;
  return drivingFrom({ ...setOff(at, leads, velocity), up: axisOf(turn, [0, 1, 0]) });
};

const setsOffAgain = ({ at, turn }: Pose): Driving => drivingFrom({ ...setOff(at, axisOf(turn, [0, 0, 1]), AT_REST), up: axisOf(turn, [0, 1, 0]) });

export function fliesFrom(from: Pose, { at }: Rider, { isSolid }: Pick<RideLand, 'isSolid'> = {}): Flying {
  const { least, metresPerSecond, rises, steeper } = BOARD_HOMING.arc;
  const metres = distanceBetween(from.at, at);
  const over = (share: number, high: number): Vec3 => risenBy(mix(from.at, at, share), Math.sin(Math.PI * share) * metres * high);
  const isClear = (high: number): boolean => !isSolid || [0.2, 0.35, 0.5, 0.65, 0.8].every((share) => !isSolid(over(share, high)));
  return { stage: 'flying', from, share: 0, seconds: Math.max(least, metres / metresPerSecond), rises: rises * (steeper.find((times) => isClear(rises * times)) ?? steeper.at(-1)!) };
}

const risenBy = (at: Vec3, metres: number): Vec3 => add(at, scale(normalize(at), metres));
const hovering = (at: Vec3, rider: Rider): Pose => ({ at, turn: frameTurn(normalize(at), normalize(tangentPart(rider.forward, normalize(at)))), size: 1 });
const spotBeside = (from: Vec3, rider: Rider, land: RideLand): Pose => parkingSpot(from, rider, land) ?? hovering(risenBy(rider.at, 1.2), rider);

export function placeOf(homing: Homing, rigid: RigidBodies, rider: Rider, land: RideLand): Pose {
  if (homing.stage === 'thrown') return { ...rigid.motion(homing.body), size: 1 };
  if (homing.stage === 'driving') return poseOf(homing.state);
  if (homing.stage !== 'flying') return homing.at;
  const between = poseBetween(homing.from, spotBeside(homing.from.at, rider, land), smoothstep(0, 1, homing.share));
  return { ...between, at: risenBy(between.at, Math.sin(Math.PI * homing.share) * distanceBetween(homing.from.at, rider.at) * homing.rises) };
}

function planned({ at }: RideState, rider: Rider, land: RideLand): Plan | null {
  const spot = parkingSpot(at, rider, land);
  const way = spot && wayToPark(at, spot.at, rider, land);
  return way && { spot, way, rider: rider.at, isDown: rider.isDown, age: 0 };
}

function nextPlan({ state, plan }: Driving, rider: Rider, land: RideLand, seconds: number): Plan | null {
  const { cornersAt, looksAgain, riderMoves } = BOARD_HOMING.drives;
  const isOld = !plan || plan.age > looksAgain || plan.isDown !== rider.isDown || distanceBetween(plan.rider, rider.at) > riderMoves;
  const now = isOld ? (planned(state, rider, land) ?? (plan && { ...plan, age: 0 })) : { ...plan, age: plan.age + seconds };
  if (!now) return null;
  const isPassed = now.way.length > 1 && length(tangentPart(sub(now.way[0]!, state.at), state.up)) < cornersAt;
  return isPassed ? { ...now, way: now.way.slice(1) } : now;
}

function drivenOn(homing: Driving, rider: Rider, land: RideLand, seconds: number): Homing {
  const { parks, givesUp } = BOARD_HOMING;
  const { state } = homing;
  const plan = nextPlan(homing, rider, land, seconds);
  const metres = plan ? plan.way.reduce((sum, at, nth) => sum + distanceBetween(nth === 0 ? state.at : plan.way[nth - 1]!, at), 0) : Infinity;
  const speed = length(state.velocity);
  const isThere = plan !== null && plan.way.length === 1 && distanceBetween(state.at, plan.spot.at) < parks.within;
  if (isThere && speed < parks.slowerThan) return { stage: 'parking', at: poseOf(state), speed: state.velocity, spot: plan.spot };
  const isNearer = metres < homing.nearest - givesUp.nears;
  const since = isNearer ? 0 : homing.since + seconds;
  if (since > givesUp.stuckFor) return fliesFrom(poseOf(state), rider, land);
  const ask = plan && !isThere ? steeredHome(state, plan.way[0]!, plan.way.length > 1) : { ...DRIVERLESS, throttle: speed > 0.4 ? -1 : 0 };
  return { ...homing, plan, state: stepRide(state, ask, land, seconds).state, nearest: isNearer ? metres : homing.nearest, since };
}

export function driven(homing: Homing, rigid: RigidBodies, rider: Rider, land: RideLand, seconds: number): Homing {
  const { thrown, parks, leftBehind } = BOARD_HOMING;
  if (homing.stage === 'thrown') {
    const spent = homing.spent + seconds;
    const { at, velocity } = rigid.motion(homing.body);
    const isUnderWater = length(at) < land.heightAt(normalize(at)) - thrown.divesTo;
    const isCalm = spent > thrown.least && rigid.isTouching(homing.body) && length(velocity) < thrown.calmBelow;
    const isCalled = !rider.isDown && spent > thrown.least;
    return isUnderWater || isCalm || isCalled || spent > thrown.most ? comesDown(rigid, homing.body, rider.at) : { ...homing, spent };
  }
  if (homing.stage === 'driving') return drivenOn(homing, rider, land, seconds);
  if (homing.stage === 'flying') {
    const share = Math.min(1, homing.share + seconds / homing.seconds);
    return share < 1 ? { ...homing, share } : { stage: 'waiting', at: spotBeside(homing.from.at, rider, land), spent: 0 };
  }
  if (distanceBetween(homing.at.at, rider.at) > leftBehind) return setsOffAgain(homing.at);
  if (homing.stage === 'waiting') return { ...homing, spent: homing.spent + seconds };
  const { spot } = homing;
  const drawn = sprungToward({ value: homing.at.at, speed: homing.speed }, spot.at, parks.spring, seconds);
  const turned = 1 - Math.exp(-parks.turns * seconds);
  const at = { at: drawn.value, turn: blendedTurn([homing.at.turn, spot.turn], [1 - turned, turned]), size: 1 };
  const isSettled = distanceBetween(at.at, spot.at) < parks.settledWithin && length(drawn.speed) < parks.settledWithin && dot(axisOf(at.turn, [0, 0, 1]), axisOf(spot.turn, [0, 0, 1])) > 0.9999;
  return isSettled ? { stage: 'waiting', at, spent: 0 } : { ...homing, at, speed: drawn.speed };
}

export const calledHome = (homing: Homing, rigid: RigidBodies, rider: Rider): Homing => {
  if (homing.stage === 'thrown') return comesDown(rigid, homing.body, rider.at);
  return homing.stage === 'waiting' ? setsOffAgain(homing.at) : homing;
};
