/** @central The hoverboard on its own, after its rider came down on anything but the soles. First it is a loose thing among all others (physics/rigid), thrown off with the speed and the spin it had. Then it rights itself and drives home like a car without a driver: physics/hover-ride.ts moves it as ever, and `steeredHome` is its driver, who looks where the rider lies, slows early and goes round whatever a board goes round. While the rider is down it keeps a little away, and as they get up it draws alongside their left foot and waits, facing their way. Where no way leads home it flies over in an arc. */
import type { Quaternion } from '../math/dual-quaternion.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { type Pose, poseBetween } from '../math/pose.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { HOVERBOARD } from '../world/hoverboard.ts';
import { HOVER, NO_RIDER_ASK, type RideLand, type RiderAsk, type RideState, setOff, stepRide } from './hover-ride.ts';
import { box, type BodyId } from './rigid/index.ts';
import { MATTERS, type RigidBodies } from './rigid-bodies.ts';
import { frameTurn } from './trick-flight.ts';

export const BOARD_HOMING = {
  thrown: { kilograms: 4, drag: { through: 0.05, turning: 0.5, touching: 1.4 }, pops: 2.6, whirls: 7, least: 0.7, most: 2.4, calmBelow: 3.5, divesTo: 0.15 },
  drives: { fastest: 11, slowsOver: 5, turnsBy: 2.2, startsAt: 0.5, waitsOff: 2.6, near: 2.3 },
  parks: { beside: 0.62, seconds: 0.9 },
  givesUp: { after: 7, stuckFor: 1.6, nears: 0.6 },
  arc: { metresPerSecond: 11, least: 0.9, rises: 0.22 },
  leftBehind: 5,
} as const;

interface Thrown {
  readonly stage: 'thrown';
  readonly body: BodyId;
  readonly spent: number;
}

interface Driving {
  readonly stage: 'driving';
  readonly state: RideState;
  readonly spent: number;
  readonly nearest: number;
  readonly since: number;
}

interface Gliding {
  readonly stage: 'parking' | 'flying';
  readonly from: Pose;
  readonly share: number;
  readonly seconds: number;
}

export type Homing = Thrown | Driving | Gliding | { readonly stage: 'waiting'; readonly at: Pose };

export interface Rider {
  readonly at: Vec3;
  readonly forward: Vec3;
  readonly isDown: boolean;
}

const DRIVERLESS: RiderAsk = { ...NO_RIDER_ASK, isDriverless: true };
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

export function steeredHome({ at, velocity, nose, up }: RideState, goal: Vec3): RiderAsk {
  const { fastest, slowsOver, turnsBy, startsAt } = BOARD_HOMING.drives;
  const way = tangentPart(sub(goal, at), up);
  const metres = length(way);
  const off = Math.atan2(dot(cross(nose, way), up), dot(nose, way));
  const speed = length(velocity);
  const wanted = Math.max(startsAt, fastest * smoothstep(0, slowsOver, metres) * Math.max(0.15, Math.cos(off)));
  return { ...DRIVERLESS, steer: clamp(-off * turnsBy, -1, 1), throttle: speed < wanted ? 1 : speed > wanted * 1.25 ? -0.6 : 0 };
}

const besideThe = ({ at, forward }: Rider, land: RideLand): Pose => {
  const up = normalize(at);
  const toward = normalize(add(at, scale(cross(up, forward), BOARD_HOMING.parks.beside)));
  const ahead = normalize(tangentPart(forward, toward));
  const floor = Math.max(land.heightAt(toward), length(at) - 0.6);
  return { at: scale(toward, Math.min(floor, length(at) + 0.6) + HOVER.hangs.still), turn: frameTurn(toward, ahead), size: 1 };
};

const comesDown = (rigid: RigidBodies, body: BodyId, home: Vec3): Driving => {
  const { at, turn, velocity } = rigid.motion(body);
  rigid.remove(body);
  const nose = axisOf(turn, [0, 0, 1]);
  const leads = dot(nose, sub(home, at)) < 0 ? scale(nose, -1) : nose;
  const state = { ...setOff(at, leads, velocity), up: axisOf(turn, [0, 1, 0]) };
  return { stage: 'driving', state, spent: 0, nearest: Infinity, since: 0 };
};

export const fliesFrom = (from: Pose, { at }: Rider): Gliding => ({ stage: 'flying', from, share: 0, seconds: Math.max(BOARD_HOMING.arc.least, distanceBetween(from.at, at) / BOARD_HOMING.arc.metresPerSecond) });

export function placeOf(homing: Homing, rigid: RigidBodies, rider: Rider, land: RideLand): Pose {
  if (homing.stage === 'thrown') return { ...rigid.motion(homing.body), size: 1 };
  if (homing.stage === 'driving') return poseOf(homing.state);
  if (homing.stage === 'waiting') return homing.at;
  const between = poseBetween(homing.from, besideThe(rider, land), smoothstep(0, 1, homing.share));
  const rises = homing.stage === 'flying' ? Math.sin(Math.PI * homing.share) * distanceBetween(homing.from.at, rider.at) * BOARD_HOMING.arc.rises : 0;
  return { ...between, at: add(between.at, scale(normalize(between.at), rises)) };
}

export function driven(homing: Homing, rigid: RigidBodies, rider: Rider, land: RideLand, seconds: number): Homing {
  const { thrown, drives, parks, givesUp } = BOARD_HOMING;
  if (homing.stage === 'thrown') {
    const spent = homing.spent + seconds;
    const { at, velocity } = rigid.motion(homing.body);
    const isUnderWater = length(at) < land.heightAt(normalize(at)) - thrown.divesTo;
    const isCalm = spent > thrown.least && rigid.isTouching(homing.body) && length(velocity) < thrown.calmBelow;
    const isCalled = !rider.isDown && spent > thrown.least;
    return isUnderWater || isCalm || isCalled || spent > thrown.most ? comesDown(rigid, homing.body, rider.at) : { ...homing, spent };
  }
  if (homing.stage === 'driving') {
    const metres = distanceBetween(homing.state.at, rider.at);
    const speed = length(homing.state.velocity);
    if (!rider.isDown && metres < drives.near + speed * 0.3) return { stage: 'parking', from: poseOf(homing.state), share: 0, seconds: parks.seconds };
    const isNearer = metres < homing.nearest - givesUp.nears || metres < drives.waitsOff + 1;
    const since = isNearer ? 0 : homing.since + seconds;
    if (since > givesUp.stuckFor + 1 || homing.spent > givesUp.after) return fliesFrom(poseOf(homing.state), rider);
    const waits = rider.isDown && metres < drives.waitsOff;
    const ask = waits ? { ...DRIVERLESS, throttle: speed > 0.4 ? -1 : 0 } : steeredHome(homing.state, rider.at);
    return { ...homing, state: stepRide(homing.state, ask, land, seconds).state, spent: homing.spent + seconds, nearest: isNearer ? Math.min(metres, homing.nearest) : homing.nearest, since };
  }
  if (homing.stage === 'waiting') return homing;
  const share = Math.min(1, homing.share + seconds / homing.seconds);
  return share < 1 ? { ...homing, share } : { stage: 'waiting', at: besideThe(rider, land) };
}

export const hurriedHome = (homing: Homing, rigid: RigidBodies, rider: Rider, land: RideLand): Homing => {
  if (homing.stage === 'waiting' || homing.stage === 'flying' || homing.stage === 'parking') return homing;
  const from = placeOf(homing, rigid, rider, land);
  if (homing.stage === 'thrown') rigid.remove(homing.body);
  return fliesFrom(from, rider);
};
