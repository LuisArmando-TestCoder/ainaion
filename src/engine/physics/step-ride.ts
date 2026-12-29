/** @central How the body rides over steps. The ground of a stair jumps from tread to tread, but the hips do not: they follow the line the treads lie on, low enough that both feet reach their own step, and a swinging foot is raised before the next edge instead of at it. On even ground, in water and in the air the pose is left as it is; a height still held when the being leaves the ground fades out over STEP_RIDE.fades. */
import { GAIT, stanceFractionAt, walkingPhase } from '../anim/gait.ts';
import { JOINTS, LIMB, SIDES, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { frameOf } from '../body/frames.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { turnBetween } from '../math/quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Passage } from '../world/portal.ts';
import { metresToLanding, swingProgress } from './turning.ts';
import { aloft, sliding, STEP_DOWN, swimming, upOf, type Ground, type WalkerState } from './walker.ts';

export const STEP_RIDE = {
  kneesAhead: 0.02,
  looks: 0.6,
  samples: 6,
  edge: { from: 0.05, full: 0.1 },
  remembers: 0.7,
  sinks: 1.1,
  rises: 0.6,
  follows: 0.15,
  quickens: 8,
  climbSettles: 0.15,
  footRate: 2.2,
  footRatePerSpeed: 0.25,
  leadSeconds: 0.1,
  leadSamples: 4,
  footTrails: [0.08, 0.2],
  clears: 0.05,
  fades: 0.12,
} as const;

export interface StepRide {
  readonly line: number;
  readonly share: number;
  readonly hips: number;
  readonly speed: number;
  readonly climb: number;
  readonly lift: number;
  readonly feet: Readonly<Record<Side, number>>;
}

export const levelRide: StepRide = { line: 0, share: 0, hips: 0, speed: 0, climb: 0, lift: 0, feet: { L: 0, R: 0 } };

const LEGS: ReadonlySet<Joint> = new Set(['kneeL', 'ankleL', 'toeL', 'kneeR', 'ankleR', 'toeR']);
const mixed = (from: number, to: number, share: number): number => from + (to - from) * share;
const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

export function lineOfSteps(walker: WalkerState, ground: Ground): { readonly height: number; readonly edge: number } {
  const spacing = STEP_RIDE.looks / STEP_RIDE.samples;
  const heightAt = (metres: number): number => ground.under(normalize(add(walker.position, scale(walker.forward, metres)))).radius;
  const middle = heightAt(0);
  const steps: number[] = [];
  let sum = middle;
  for (const way of [-1, 1]) {
    let last = middle;
    let isOpen = true;
    for (let index = 1; index <= STEP_RIDE.samples; index++) {
      const next: number = isOpen ? heightAt(way * index * spacing) : last;
      isOpen &&= Math.abs(next - last) <= STEP_DOWN;
      if (isOpen) {
        steps.push(Math.abs(next - last));
        last = next;
      }
      sum += last;
    }
  }
  const mean = steps.reduce((total, step) => total + step, 0) / Math.max(1, steps.length);
  return { height: sum / (2 * STEP_RIDE.samples + 1), edge: Math.max(0, ...steps) - mean };
}

function relegged(pose: BodyPose, side: Side, hip: Vec3, ankle: Vec3, foot: Vec3): Partial<Record<Joint, Vec3>> {
  const middle = scale(add(pose[`hip${side}`], pose[`ankle${side}`]), 0.5);
  const bends = add(sub(pose[`knee${side}`], middle), scale(frameOf(pose, 'pelvis').forward, STEP_RIDE.kneesAhead));
  const leg = solveTwoBone(hip, ankle, LIMB.thigh, LIMB.shin, bends);
  return { [`knee${side}`]: leg.middle, [`ankle${side}`]: leg.end, [`toe${side}`]: add(leg.end, foot) };
}

export function withAnkleMoved(pose: BodyPose, side: Side, by: Vec3): BodyPose {
  const [ankle, foot] = [pose[`ankle${side}`], sub(pose[`toe${side}`], pose[`ankle${side}`])];
  const moved = { ...pose, ...relegged(pose, side, pose[`hip${side}`], add(ankle, by), foot) };
  const shin = (of: BodyPose): Vec3 => normalize(sub(of[`ankle${side}`], of[`knee${side}`]));
  return { ...moved, [`toe${side}`]: add(moved[`ankle${side}`], rotateByQuaternion(turnBetween(shin(pose), shin(moved)), foot)) };
}

const groundAt = (ground: Ground, point: Vec3): number => ground.under(normalize(point)).radius;

interface Footing {
  readonly height: number;
  readonly foot: Vec3;
}

interface Swing {
  readonly through: number;
  readonly way: number;
  readonly speed: number;
  readonly left: number;
}

export function swingOf(walker: WalkerState, side: Side): Swing {
  const phase = walkingPhase(walker.phase + (side === 'R' ? 0.5 : 0), walker.speed);
  const through = swingProgress(phase, walker.speed);
  return { through, way: Math.sign(walker.speed || 1), speed: Math.abs(walker.speed) / (1 - stanceFractionAt(walker.speed)), left: Math.abs(metresToLanding(walker, through)) };
}

function swingingOver(pose: BodyPose, side: Side, ground: Ground, up: Vec3, forward: Vec3, swing: Swing): Footing {
  const [ankle, toe] = [pose[`ankle${side}`], pose[`toe${side}`]];
  const foot = sub(toe, ankle);
  const pointing = normalize(tangentPart(foot, up));
  const along = dot(pointing, forward) < 0 ? scale(pointing, -1) : pointing;
  const own = groundAt(ground, ankle);
  const lead = Math.min(swing.speed * STEP_RIDE.leadSeconds, swing.left);
  const front = swing.way > 0 ? toe : ankle;
  const ahead = Array.from({ length: STEP_RIDE.leadSamples }, (_, index) => groundAt(ground, add(front, scale(along, (swing.way * lead * (index + 1)) / STEP_RIDE.leadSamples))));
  const tops = [own, groundAt(ground, toe), ...STEP_RIDE.footTrails.map((metres) => groundAt(ground, add(ankle, scale(along, -metres)))), ...ahead];
  const tread = Math.max(...tops.filter((top) => Math.abs(top - own) <= STEP_DOWN));
  const clears = STEP_RIDE.clears * Math.sin(Math.PI * swing.through);
  const height = tread + LIMB.ankleHeight + clears;
  const drop = Math.max(dot(foot, up), tread + GAIT.toeClearance - height);
  const reach = Math.sqrt(Math.max(1e-6, length(foot) ** 2 - drop * drop));
  return { height, foot: add(scale(along, reach), scale(up, drop)) };
}

const CLEARING_PASSES = 4;

const JOINTS_CLEAR = { ankle: 0, toe: 0 } as const;
const SOLES_CLEAR = { ankle: LIMB.ankleHeight, toe: GAIT.toeClearance } as const;

function footClearOfSteps(pose: BodyPose, side: Side, ground: Ground, over: Readonly<Record<'ankle' | 'toe', number>>, passes: number): BodyPose {
  const [ankle, toe] = [pose[`ankle${side}`], pose[`toe${side}`]];
  const sunk = Math.max(groundAt(ground, ankle) + over.ankle - length(ankle), groundAt(ground, toe) + over.toe - length(toe));
  if (passes === 0 || sunk <= 1e-3 || sunk > STEP_DOWN) return pose;
  return footClearOfSteps(withAnkleMoved(pose, side, scale(normalize(ankle), sunk)), side, ground, over, passes - 1);
}

const NO_BOARDS = (): boolean => false;

export function feetClearOfSteps(pose: BodyPose, ground: Ground, isOverBoards: (point: Vec3) => boolean = NO_BOARDS): BodyPose {
  return SIDES.reduce((moved, side) => footClearOfSteps(moved, side, ground, isOverBoards(pose[`toe${side}`]) ? SOLES_CLEAR : JOINTS_CLEAR, CLEARING_PASSES), pose);
}

export function rideOverSteps(ride: StepRide, pose: BodyPose, walker: WalkerState, ground: Ground, planted: readonly Side[], seconds: number): { readonly ride: StepRide; readonly pose: BodyPose } {
  const up = upOf(walker);
  const isOff = aloft(walker) || walker.feat !== 'none' || walker.landing !== null || walker.leap.stage !== 'none' || swimming(walker) || sliding(walker);
  if (isOff) {
    const lift = Math.abs(ride.lift) < 1e-4 ? 0 : ride.lift * Math.exp(-seconds / STEP_RIDE.fades);
    return { ride: { ...levelRide, lift }, pose: lift === 0 ? pose : (Object.fromEntries(JOINTS.map((joint) => [joint, add(pose[joint], scale(up, lift))])) as unknown as BodyPose) };
  }
  const { height: line, edge } = lineOfSteps(walker, ground);
  const share = Math.max(smoothstep(STEP_RIDE.edge.from, STEP_RIDE.edge.full, edge), ride.share - seconds / STEP_RIDE.remembers);
  const wanted = dot(pose.pelvis, up) - line;
  const feetAt = (side: Side): number => dot(pose[`ankle${side}`], up) - line;
  if (share <= 0 || ride.line === 0) return { ride: { line, share: Math.max(0, share), hips: wanted, speed: 0, climb: 0, lift: 0, feet: { L: feetAt('L'), R: feetAt('R') } }, pose };

  const weight = Math.min(1, share * 2);
  const moved = line - ride.line;
  const climb = ride.climb + (moved / seconds - ride.climb) * (1 - Math.exp(-seconds / STEP_RIDE.climbSettles));
  const before = ride.hips - moved;
  const aim = clamp((wanted - before) / STEP_RIDE.follows, -STEP_RIDE.sinks, STEP_RIDE.rises);
  const speed = ride.speed + clamp(aim - ride.speed, -STEP_RIDE.quickens * seconds, STEP_RIDE.quickens * seconds);
  const hips = mixed(wanted, before + (climb + speed) * seconds, weight);
  const lift = hips - wanted;
  const raised = scale(up, lift);
  const posed: Record<Joint, Vec3> = { ...pose };
  JOINTS.forEach((joint) => !LEGS.has(joint) && (posed[joint] = add(pose[joint], raised)));
  const feet = Object.fromEntries(SIDES.map((side) => {
    const ankle = pose[`ankle${side}`];
    const swing = swingOf(walker, side);
    const stands = planted.includes(side) ? { height: dot(ankle, up), foot: sub(pose[`toe${side}`], ankle) } : swingingOver(pose, side, ground, up, walker.forward, swing);
    const goal = stands.height - line;
    const farthest = (STEP_RIDE.footRate + STEP_RIDE.footRatePerSpeed * swing.speed) * seconds;
    const eased = clamp(goal, ride.feet[side] - moved - farthest, ride.feet[side] - moved + farthest);
    const height = mixed(feetAt(side), eased, weight);
    const foot = mix(sub(pose[`toe${side}`], ankle), stands.foot, weight);
    Object.assign(posed, relegged(pose, side, posed[`hip${side}`], add(ankle, scale(up, height - feetAt(side))), foot));
    return [side, height];
  })) as Record<Side, number>;
  return { ride: { line, share, hips, speed, climb, lift, feet }, pose: posed };
}

export const aboveTheStep = (ride: StepRide, walker: WalkerState): number => (ride.share <= 0 ? 0 : (ride.line - length(walker.position)) * Math.min(1, ride.share * 2));

export const carriedRide = (ride: StepRide, walker: WalkerState, { point }: Passage): StepRide => (ride.line === 0 ? ride : { ...ride, line: length(point(scale(upOf(walker), ride.line))) });
