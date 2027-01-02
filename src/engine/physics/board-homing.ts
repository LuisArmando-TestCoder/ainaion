/** @central The hoverboard on its own, after its rider came down on anything but the soles. First it is a loose thing among all others (physics/rigid), thrown off with the speed and the spin it had. Then it rights itself and comes home like a patient car without a driver: physics/board-parking.ts finds a free, level spot close to the rider and a way there round whatever stands between, physics/hover-ride.ts moves the board as ever, and `steeredHome` is its driver, who slows early. The last stretch is a soft spring into the spot, without touching the rider. It follows whoever walks on. Only where no way leads home it flies over in an arc that clears what is under it. */
import type { Quaternion } from '../math/dual-quaternion.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { type Pose, poseBetween } from '../math/pose.ts';
import { blendedTurn } from '../math/quaternion.ts';
import type { Patient } from '../math/patience.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { sprungToward } from '../mappings/rigging/index.ts';
import { HOVERBOARD } from '../world/hoverboard.ts';
import { parkingSpotPatiently, type Rider, wayToParkPatiently } from './board-parking.ts';
import { HOVER, NO_RIDER_ASK, type RideLand, type RiderAsk, type RideState, setOff, stepRide } from './hover-ride.ts';
import { NO_SEARCH, type Search, soughtOn } from './seeking.ts';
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
  readonly search: Search<Plan>;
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
  readonly lands: Landing;
  readonly search: Search<Landing>;
}

interface Landing {
  readonly spot: Pose;
  readonly rider: Vec3;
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

const drivingFrom = (state: RideState): Driving => ({ stage: 'driving', state, plan: null, search: NO_SEARCH, nearest: Infinity, since: 0 });

const comesDown = (rigid: RigidBodies, body: BodyId, home: Vec3): Driving => {
  const { at, turn, velocity } = rigid.motion(body);
  rigid.remove(body);
  const nose = axisOf(turn, [0, 0, 1]);
  const leads = dot(nose, sub(home, at)) < 0 ? scale(nose, -1) : nose;
  return drivingFrom({ ...setOff(at, leads, velocity), up: axisOf(turn, [0, 1, 0]) });
};

const setsOffAgain = ({ at, turn }: Pose): Driving => drivingFrom({ ...setOff(at, axisOf(turn, [0, 0, 1]), AT_REST), up: axisOf(turn, [0, 1, 0]) });

export function fliesFrom(from: Pose, rider: Rider, { isSolid }: Pick<RideLand, 'isSolid'> = {}): Flying {
  const { least, metresPerSecond, rises, steeper } = BOARD_HOMING.arc;
  const { at } = rider;
  const metres = distanceBetween(from.at, at);
  const over = (share: number, high: number): Vec3 => risenBy(mix(from.at, at, share), Math.sin(Math.PI * share) * metres * high);
  const isClear = (high: number): boolean => !isSolid || [0.2, 0.35, 0.5, 0.65, 0.8].every((share) => !isSolid(over(share, high)));
  return { stage: 'flying', from, share: 0, seconds: Math.max(least, metres / metresPerSecond), rises: rises * (steeper.find((times) => isClear(rises * times)) ?? steeper.at(-1)!), lands: { spot: hovering(risenBy(at, 1.2), rider), rider: at }, search: NO_SEARCH };
}

const risenBy = (at: Vec3, metres: number): Vec3 => add(at, scale(normalize(at), metres));
const hovering = (at: Vec3, rider: Rider): Pose => ({ at, turn: frameTurn(normalize(at), normalize(tangentPart(rider.forward, normalize(at)))), size: 1 });
const landsNow = ({ spot, rider }: Landing, { at }: Rider): Pose => ({ ...spot, at: add(spot.at, sub(at, rider)) });
const hasMoved = ({ rider }: Pick<Plan, 'rider'>, { at }: Rider): boolean => distanceBetween(rider, at) > BOARD_HOMING.drives.riderMoves;

function* landingPatiently(from: Vec3, rider: Rider, land: RideLand): Patient<Landing | null> {
  const spot = yield* parkingSpotPatiently(from, rider, land);
  return spot && { spot, rider: rider.at };
}

function flownOn(homing: Flying, rider: Rider, land: RideLand, seconds: number): Homing {
  const isWanted = homing.share === 0 || hasMoved(homing.lands, rider);
  const { search, found } = soughtOn(homing.search, isWanted, () => landingPatiently(homing.from.at, rider, land), seconds);
  const on = { ...homing, search, lands: found ?? homing.lands, share: Math.min(1, homing.share + seconds / homing.seconds) };
  return on.share < 1 ? on : { stage: 'parking', at: flyingAt(on, rider), speed: AT_REST, spot: on.lands.spot };
}

function flyingAt({ from, share, rises, lands }: Flying, rider: Rider): Pose {
  const between = poseBetween(from, landsNow(lands, rider), smoothstep(0, 1, share));
  return { ...between, at: risenBy(between.at, Math.sin(Math.PI * share) * distanceBetween(from.at, rider.at) * rises) };
}

export function placeOf(homing: Homing, rigid: RigidBodies, rider: Rider): Pose {
  if (homing.stage === 'thrown') return { ...rigid.motion(homing.body), size: 1 };
  if (homing.stage === 'driving') return poseOf(homing.state);
  return homing.stage === 'flying' ? flyingAt(homing, rider) : homing.at;
}

function* plannedPatiently({ at }: RideState, rider: Rider, land: RideLand): Patient<Plan | null> {
  const spot = yield* parkingSpotPatiently(at, rider, land);
  const way = spot && (yield* wayToParkPatiently(at, spot.at, rider, land));
  return way && { spot, way, rider: rider.at, isDown: rider.isDown, age: 0 };
}

function nextPlan({ state, plan, search }: Driving, rider: Rider, land: RideLand, seconds: number): Pick<Driving, 'plan' | 'search'> {
  const { cornersAt, looksAgain } = BOARD_HOMING.drives;
  const isOld = !plan || plan.age > looksAgain || plan.isDown !== rider.isDown || hasMoved(plan, rider);
  const sought = soughtOn(search, isOld, () => plannedPatiently(state, rider, land), seconds);
  const now = sought.found ?? (plan && { ...plan, age: plan.age + seconds });
  if (!now) return { plan: null, search: sought.search };
  const isPassed = now.way.length > 1 && length(tangentPart(sub(now.way[0]!, state.at), state.up)) < cornersAt;
  return { plan: isPassed ? { ...now, way: now.way.slice(1) } : now, search: sought.search };
}

function drivenOn(homing: Driving, rider: Rider, land: RideLand, seconds: number): Homing {
  const { parks, givesUp } = BOARD_HOMING;
  const { state } = homing;
  const { plan, search } = nextPlan(homing, rider, land, seconds);
  const metres = plan ? plan.way.reduce((sum, at, nth) => sum + distanceBetween(nth === 0 ? state.at : plan.way[nth - 1]!, at), 0) : Infinity;
  const speed = length(state.velocity);
  const isThere = plan !== null && plan.way.length === 1 && distanceBetween(state.at, plan.spot.at) < parks.within;
  if (isThere && speed < parks.slowerThan) return { stage: 'parking', at: poseOf(state), speed: state.velocity, spot: plan.spot };
  const isNearer = metres < homing.nearest - givesUp.nears;
  const since = isNearer ? 0 : homing.since + seconds;
  if (since > givesUp.stuckFor) return fliesFrom(poseOf(state), rider, land);
  const ask = plan && !isThere ? steeredHome(state, plan.way[0]!, plan.way.length > 1) : { ...DRIVERLESS, throttle: speed > 0.4 ? -1 : 0 };
  return { ...homing, plan, search, state: stepRide(state, ask, land, seconds).state, nearest: isNearer ? metres : homing.nearest, since };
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
  if (homing.stage === 'flying') return flownOn(homing, rider, land, seconds);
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
