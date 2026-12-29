/** @central How the being keeps its balance. At every step it asks where the push of the ground would have to come from to carry the weight as it moves: under the centre of mass, shifted by how that centre speeds up and by how the limbs turn about it. Where that point leaves the feet, the body would tip, so the weight is brought back over them. What the legs and trunk would set spinning is taken up by the arms, which swing the other way and then ease back. A stride comes round again, so the being learns how each part of it tips and shifts its hips in time, by as much as a body of its height can. A hand that bears on something (`support`) is one more place to stand on, and the weight goes over to it by as much as it asks. Nothing here is a gesture: a being that is in balance is left as it was. */
import { GRAVITY } from '../gravity/pull.ts';
import { counterpoised, isAtRest, type Counterpoise } from '../anim/counterpoise.ts';
import { phaseRate } from '../anim/gait.ts';
import { settleAt, stepSecondOrder, type Motion, type SecondOrder } from '../anim/second-order.ts';
import { JOINTS, SIDES, type BodyPose, type Side } from '../body/anatomy.ts';
import { angularMomentum, massCentre } from '../body/mass-centre.ts';
import type { Restore } from '../math/restore.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { Support } from './bracing.ts';
import { signedAngle } from './turning.ts';
import { gravityOf, rightOf, upOf, type Ground, type WalkerState } from './walker.ts';

export const BALANCE = {
  sees: { speed: 0.04, push: 0.09, spin: 0.03, turning: 0.09, carried: 0.06, known: 0.12, stray: 0.3, hardest: 4.5 },
  stride: { harmonics: [1, 2], learnsIn: 0.8, from: 0.3, by: 0.9 },
  leans: { frequency: 0.9, damping: 1, response: 0 },
  farthest: { aside: 0.3, ahead: 0.08, backing: 0 },
  arms: { inertia: 0.035, easesIn: 0.35, most: [0.3, 0.5, 0.7] },
  spreadsPerMetre: 1.6,
  spreadsMost: 0.7,
  spreadsWithin: 0.16,
  takesOver: 0.3,
  letsGo: 0.05,
  busy: { from: 0.1, by: 0.3, settles: 0.25 },
  fastestTurn: 4,
  jumped: 1,
} as const satisfies Record<string, number | Motion | object>;

export interface Balancing {
  readonly hold: (pose: BodyPose, walker: WalkerState, footing: { readonly ground: Ground; readonly borne: readonly Side[]; readonly isFooted: boolean; readonly support?: Support | null }, seconds: number) => BodyPose;
  readonly armsAtWork: (tasks: readonly (readonly [free: BodyPose, working: BodyPose])[], seconds: number) => void;
  readonly keep: () => Restore;
}

interface Seen {
  readonly walker: WalkerState;
  readonly pose: BodyPose;
  readonly velocity: Vec3;
  readonly carried: Vec3;
  readonly push: Vec3;
  readonly momentum: Vec3;
  readonly turning: Vec3;
}

interface Wave {
  readonly cosine: Vec3;
  readonly sine: Vec3;
}

const ZERO: Vec3 = [0, 0, 0];
const STILL_WAVES: readonly Wave[] = BALANCE.stride.harmonics.map(() => ({ cosine: ZERO, sine: ZERO }));
const toward = (from: Vec3, to: Vec3, seconds: number, within: number): Vec3 => mix(from, to, 1 - Math.exp(-seconds / within));
const clamp = (value: number, most: number): number => Math.max(-most, Math.min(most, value));

function nearestOn(from: Vec3, to: Vec3, point: Vec3): Vec3 {
  const along = sub(to, from);
  return add(from, scale(along, Math.max(0, Math.min(1, dot(sub(point, from), along) / Math.max(1e-9, dot(along, along))))));
}

const sideOf = (from: Vec3, to: Vec3, point: Vec3): number => cross(sub(to, from), sub(point, from))[1];

export function outsideOf(corners: readonly Vec3[], point: Vec3): Vec3 {
  const flat = corners.map(([x, , z]): Vec3 => [x, 0, z]);
  const at: Vec3 = [point[0], 0, point[2]];
  const isWithin = flat.some((a, i) => flat.slice(i + 1).some((b, j) => flat.slice(i + j + 2).some((c) => {
    const turns = [sideOf(a, b, at), sideOf(b, c, at), sideOf(c, a, at)];
    return turns.every((turn) => turn > 0) || turns.every((turn) => turn < 0);
  })));
  if (isWithin) return ZERO;
  const nearest = flat.flatMap((a, i) => flat.slice(i).map((b) => nearestOn(a, b, at))).reduce((best, next) => (distanceBetween(next, at) < distanceBetween(best, at) ? next : best));
  return sub(at, nearest);
}

export function pushedFrom(centre: Vec3, floor: number, push: Vec3, turning: Vec3, gravity = GRAVITY): Vec3 {
  const height = centre[1] - floor;
  return [centre[0] - (height * push[0] - turning[2]) / gravity, floor, centre[2] - (height * push[2] + turning[0]) / gravity];
}

function seenNext(before: Seen, walker: WalkerState, pose: BodyPose, seconds: number): Seen {
  const { sees, fastestTurn } = BALANCE;
  const velocity = toward(before.velocity, scale(sub(massCentre(pose), massCentre(before.pose)), 1 / seconds), seconds, sees.speed);
  const turnRate = clamp(signedAngle(before.walker.forward, walker.forward, upOf(walker)) / seconds, fastestTurn);
  const carried: Vec3 = [turnRate * walker.speed, 0, walker.blocked ? 0 : (walker.speed - before.walker.speed) / seconds];
  const pushed = add(carried, scale(sub(velocity, before.velocity), 1 / seconds));
  const push = toward(before.push, scale(pushed, Math.min(1, sees.hardest / Math.max(1e-6, length(pushed)))), seconds, sees.push);
  const momentum = toward(before.momentum, angularMomentum(before.pose, pose, seconds), seconds, sees.spin);
  return { walker, pose, velocity, carried: toward(before.carried, carried, seconds, sees.carried), push, momentum, turning: toward(before.turning, scale(sub(momentum, before.momentum), 1 / seconds), seconds, sees.turning) };
}

const angleOf = (harmonic: number, phase: number): number => 2 * Math.PI * harmonic * phase;
const waveAt = ({ cosine, sine }: Wave, angle: number): Vec3 => add(scale(cosine, Math.cos(angle)), scale(sine, Math.sin(angle)));

function strideLearnt(waves: readonly Wave[], unexplained: Vec3, phase: number, seconds: number): readonly Wave[] {
  const gain = (2 * seconds) / BALANCE.stride.learnsIn;
  return waves.map(({ cosine, sine }, index) => {
    const angle = angleOf(BALANCE.stride.harmonics[index]!, phase);
    return { cosine: add(cosine, scale(unexplained, gain * Math.cos(angle))), sine: add(sine, scale(unexplained, gain * Math.sin(angle))) };
  });
}

function shiftedInTime(waves: readonly Wave[], phase: number, strides: number, height: number, gravity: number): Vec3 {
  return waves.reduce<Vec3>((sum, wave, index) => {
    const harmonic = BALANCE.stride.harmonics[index]!;
    const swings = 2 * Math.PI * harmonic * strides;
    return sub(sum, scale(waveAt(wave, angleOf(harmonic, phase)), 1 / (1 + (height / gravity) * swings ** 2)));
  }, ZERO);
}

export function createBalancing(): Balancing {
  let seen: Seen | undefined;
  let stray: Vec3 = ZERO;
  let known: Vec3 = ZERO;
  let waves = STILL_WAVES;
  let lean: SecondOrder = settleAt(ZERO);
  let spin: Vec3 = ZERO;
  let spread = 0;
  let share = 0;
  let busy: Readonly<Record<Side, number>> = { L: 0, R: 0 };
  const axesOf = (walker: WalkerState): readonly [Vec3, Vec3, Vec3] => [scale(rightOf(walker), -1), upOf(walker), walker.forward];
  return {
    hold: (world, walker, { ground, borne, isFooted, support = null }, seconds) => {
      const axes = axesOf(walker);
      const gravity = gravityOf(ground, walker.position);
      const local = (point: Vec3): Vec3 => axes.map((axis) => dot(sub(point, walker.position), axis)) as unknown as Vec3;
      const toWorld = (point: Vec3): Vec3 => axes.reduce((sum, axis, index) => add(sum, scale(axis, point[index]!)), walker.position);
      const pose = Object.fromEntries(JOINTS.map((joint) => [joint, local(world[joint])])) as BodyPose;
      const isElsewhere = seen === undefined || distanceBetween(seen.walker.position, walker.position) > BALANCE.jumped;
      seen = isElsewhere ? { walker, pose, velocity: ZERO, carried: ZERO, push: ZERO, momentum: ZERO, turning: ZERO } : seenNext(seen!, walker, pose, seconds);
      share += ((isFooted ? 1 : 0) - share) * (1 - Math.exp(-seconds / (isFooted ? BALANCE.takesOver : BALANCE.letsGo)));
      if (walker.hold !== null) share = 0;
      const centre = massCentre(pose);
      const feet = borne.flatMap((side) => [pose[`ankle${side}`], pose[`toe${side}`]]);
      const corners = support && feet.length > 0 ? [...feet, ...support.bears.map(local)] : feet;
      const floorAt = (point: Vec3): number => ground.under(normalize(toWorld(point))).radius - length(walker.position);
      const strides = Math.abs(phaseRate(walker.speed, walker.slope));
      const isStriding = smoothstep(BALANCE.stride.from, BALANCE.stride.by, Math.abs(walker.speed));
      const found = corners.length > 0 ? outsideOf(corners, pushedFrom(centre, 0, seen.push, seen.turning, gravity)) : ZERO;
      const foretold = scale(seen.carried, -centre[1] / gravity);
      if (!isFooted) [stray, known] = [stray, known].map((each) => toward(each, ZERO, seconds, BALANCE.sees.stray)) as [Vec3, Vec3];
      else if (corners.length > 0) {
        const expected = waves.reduce((sum, wave, index) => add(sum, waveAt(wave, angleOf(BALANCE.stride.harmonics[index]!, walker.phase))), add(stray, known));
        waves = strideLearnt(waves, scale(sub(found, expected), isStriding), walker.phase, seconds);
        known = toward(known, foretold, seconds, BALANCE.sees.known);
        stray = toward(stray, sub(found, foretold), seconds, BALANCE.sees.stray);
      }
      const { farthest, arms } = BALANCE;
      const freedom = walker.speed < 0 ? farthest.backing : 1;
      const aim: Vec3 = [clamp(-stray[0] - known[0], farthest.aside * freedom), 0, clamp(-stray[2] - known[2], farthest.ahead * freedom)];
      lean = stepSecondOrder(lean, BALANCE.leans, support ? add(aim, support.lean) : aim, seconds);
      spin = spin.map((turned, axis) => clamp(turned - (seconds * seen!.momentum[axis]!) / arms.inertia - (turned * seconds) / arms.easesIn, arms.most[axis]!)) as unknown as Vec3;
      const unheld = Math.hypot(stray[0] + known[0] + lean.value[0], stray[2] + known[2] + lean.value[2]);
      spread += (Math.min(BALANCE.spreadsMost, BALANCE.spreadsPerMetre * unheld) - spread) * (1 - Math.exp(-seconds / BALANCE.spreadsWithin));
      const counterpoise: Counterpoise = { lean: scale(add(lean.value, scale(shiftedInTime(waves, walker.phase, strides, centre[1], gravity), isStriding * freedom)), share), spin: scale(spin, share), spread: spread * share, busy };
      if (share < 1e-3 || isAtRest(counterpoise)) return world;
      const held = counterpoised(pose, centre, counterpoise, floorAt);
      return Object.fromEntries(JOINTS.map((joint) => [joint, toWorld(held[joint])])) as BodyPose;
    },
    armsAtWork: (tasks, seconds) => {
const reach = (pose: BodyPose, side: Side): Vec3 => sub(pose[`wrist${side}`], pose[`shoulder${side}`]);
      const strays = (side: Side): number => Math.max(...tasks.map(([free, working]) => distanceBetween(reach(free, side), reach(working, side))));
      const settled = 1 - Math.exp(-seconds / BALANCE.busy.settles);
      busy = Object.fromEntries(SIDES.map((side) => [side, busy[side] + (smoothstep(BALANCE.busy.from, BALANCE.busy.by, strays(side)) - busy[side]) * settled])) as Record<Side, number>;
    },
    keep: () => {
      const kept = { seen, stray, known, waves, lean, spin, spread, share, busy };
      return () => void ({ seen, stray, known, waves, lean, spin, spread, share, busy } = kept);
    },
  };
}
