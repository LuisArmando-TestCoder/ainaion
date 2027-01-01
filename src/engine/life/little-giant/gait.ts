/** @central How the little giant's feet go. A clock of the gait says when a foot may leave the ground; from then on the foot minds itself: it swings to where the hip will be when it lands, and once down it holds its spot until the next step, so it never slides. Standing, only a foot that is out of place steps. A foot the body has left too far behind steps at once, and so does one that has to catch the body: it lands `beside` its own place, and goes home when the weight is held again. A foot that meets a ledge higher than it lifts, at a run, is held up by it, and `stumbled` says so for that one step. */
import type { Restore } from '../../math/restore.ts';
import { type Quaternion } from '../../math/dual-quaternion.ts';
import { joined, turnAbout } from '../../math/quaternion.ts';
import { add, dot, length, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { GIANT_BIRD } from '../../mappings/rigging/index.ts';
import { settled } from '../giant/gait.ts';
import { LEG_NAMES, type LegName } from '../giant/plan.ts';
import type { Carriage } from '../monster.ts';
import type { Surface } from '../surface.ts';
import { LITTLE_GAIT, LITTLE_GIANT } from './plan.ts';

export interface Course {
  readonly at: Vec3;
  readonly up: Vec3;
  readonly ahead: Vec3;
  readonly right: Vec3;
  readonly speed: number;
  readonly turning: number;
}

export interface LittleFoot {
  readonly at: Vec3;
  readonly from: Vec3;
  readonly swing: number;
  readonly pitch: number;
  readonly lasts: number;
  readonly cycle: number;
  readonly beside: Vec3;
}

export interface Catch {
  readonly leg: LegName;
  readonly by: Vec3;
}

export interface Tread {
  readonly leg: LegName;
  readonly at: Vec3;
}

export interface LittleFeet {
  readonly keep: () => Restore;
  readonly foot: (leg: LegName) => LittleFoot;
  readonly phase: () => number;
  readonly treads: () => readonly Tread[];
  readonly settle: (course: Course) => void;
  readonly stumbled: () => boolean;
  readonly step: (course: Course, seconds: number, catches?: Catch | null) => void;
  readonly carry: (passage: Carriage) => void;
}

const ACROSS: Vec3 = [0, 0, 1];
const H = LITTLE_GIANT.height;
const { phases, stride, standing, onGround, lift, toes, track, reach, trotsBetween } = LITTLE_GAIT;
const unit = (value: number): number => Math.max(0, Math.min(1, value));
const smooth = (value: number): number => value * value * (3 - 2 * value);
const STANDS_BELOW = 0.05;
const HOME: Vec3 = [0, 0, 0];
const { trips } = GIANT_BIRD;

export const isStanding = ({ speed }: Pick<Course, 'speed'>): boolean => speed < STANDS_BELOW;
export const runningShare = (speed: number): number => smooth(unit(speed / onGround.runsAt));
export const strideAt = (speed: number): number => Math.min(stride.most, stride.least + stride.perSpeed * speed);
export const cadenceAt = (speed: number): number => (speed < STANDS_BELOW ? standing.cadence : Math.max(standing.cadence * 0.75, speed / strideAt(speed)));
export const onGroundAt = (speed: number): number => (speed < STANDS_BELOW ? standing.onGround : onGround.walking + (onGround.running - onGround.walking) * runningShare(speed));

function offsetOf(leg: LegName, speed: number): number {
  const trots = smooth(unit((speed - trotsBetween[0]) / (trotsBetween[1] - trotsBetween[0])));
  return phases.walk[leg] + (phases.trot[leg] - phases.walk[leg]) * trots;
}

export function placeUnder(leg: LegName, { at, ahead, right }: Pick<Course, 'at' | 'ahead' | 'right'>): Vec3 {
  const end = leg.startsWith('hind') ? 'hind' : 'fore';
  const side = leg.endsWith('left') ? -1 : 1;
  return add(at, add(scale(ahead, reach[end] * H), scale(right, side * track[end] * H)));
}

export function footTurn(base: Quaternion, { pitch }: LittleFoot): Quaternion {
  return pitch === 0 ? base : joined(base, turnAbout(ACROSS, pitch));
}

function pitchOf(swing: number): number {
  const trailing = -toes.trail * smooth(unit(swing / 0.25)) * (1 - smooth(unit((swing - 0.25) / 0.5)));
  return trailing + toes.reach * smooth(unit((swing - 0.5) / 0.3)) * (1 - smooth(unit((swing - 0.8) / 0.2)));
}

export function createLittleFeet(surface: Surface, start: Course): LittleFeet {
  const onGroundUnder = (point: Vec3): Vec3 => {
    const up = normalize(point);
    return scale(up, surface.under(up).radius);
  };
  let phase = 0;
  let treads: readonly Tread[] = [];
  let hasStumbled = false;
  let heedsFor = 0;
  let feet = new Map<LegName, LittleFoot>();

  const settle = (course: Course): void => {
    treads = [];
    feet = new Map(LEG_NAMES.map((leg) => {
      const at = onGroundUnder(placeUnder(leg, course));
      return [leg, { at, from: at, swing: 1, pitch: 0, lasts: 1, cycle: Math.floor(phase - offsetOf(leg, course.speed) - onGroundAt(course.speed)), beside: HOME }];
    }));
  };
  const landingSpot = (leg: LegName, beside: Vec3, course: Course, seconds: number): Vec3 => {
    const turned = (direction: Vec3): Vec3 => rotateAround(direction, course.up, -course.turning * seconds);
    return onGroundUnder(add(beside, placeUnder(leg, { at: add(course.at, scale(course.ahead, course.speed * seconds)), ahead: turned(course.ahead), right: turned(course.right) })));
  };
  const swung = (leg: LegName, foot: LittleFoot, course: Course, rate: number, seconds: number): LittleFoot => {
    const swing = Math.min(1, foot.swing + seconds / foot.lasts);
    const target = landingSpot(leg, foot.beside, course, (1 - swing) * foot.lasts + onGroundAt(course.speed) / rate / 2);
    if (swing === 1) return { ...foot, at: target, swing, pitch: 0 };
    const between = mix(foot.from, target, settled(swing));
    const height = (lift.walking + (lift.running - lift.walking) * runningShare(course.speed)) * H;
    const over = Math.max(0, length(onGroundUnder(between)) - length(between));
    const isStubbed = heedsFor <= 0 && course.speed > trips.from && over > height * trips.above;
    if (isStubbed) [hasStumbled, heedsFor] = [true, trips.heedsFor];
    const raised = (over + height) * Math.sin(Math.PI * swing) ** 1.5;
    return { ...foot, at: add(between, scale(course.up, raised)), swing, pitch: pitchOf(swing), lasts: isStubbed ? foot.lasts * (1 + trips.holdsUp) : foot.lasts };
  };

  settle(start);
  return {
    foot: (leg) => feet.get(leg)!,
    phase: () => phase,
    treads: () => treads,
    stumbled: () => hasStumbled,
    settle,
    step: (course, seconds, catches = null) => {
      hasStumbled = false;
      heedsFor = Math.max(0, heedsFor - seconds);
      const rate = cadenceAt(course.speed);
      const stands = isStanding(course);
      const apart = (leg: LegName): number => {
        const offset = sub(feet.get(leg)!.at, placeUnder(leg, course));
        return length(sub(offset, scale(course.up, dot(offset, course.up))));
      };
      const isOut = LEG_NAMES.some((leg) => feet.get(leg)!.swing < 1 || apart(leg) > LITTLE_GAIT.outOfPlace);
      if (!stands || isOut) phase += rate * seconds;
      const landed: Tread[] = [];
      for (const leg of LEG_NAMES) {
        const foot = feet.get(leg)!;
        if (foot.swing < 1) {
          const next = swung(leg, foot, course, rate, seconds);
          if (next.swing === 1) landed.push({ leg, at: next.at });
          feet.set(leg, next);
          continue;
        }
        const cycle = Math.floor(phase - offsetOf(leg, course.speed) - onGroundAt(course.speed));
        const isCatching = catches?.leg === leg;
        const isStrained = isCatching || apart(leg) > LITTLE_GAIT.strained;
        const isDue = cycle > foot.cycle && (!stands || apart(leg) > LITTLE_GAIT.outOfPlace * 0.6);
        if (!isStrained && !isDue) {
          if (cycle > foot.cycle) feet.set(leg, { ...foot, cycle });
          continue;
        }
        const lasts = isStrained ? LITTLE_GAIT.hurried : (1 - onGroundAt(course.speed)) / rate;
        feet.set(leg, swung(leg, { ...foot, from: foot.at, swing: 0, lasts, beside: isCatching ? catches.by : HOME, cycle: Math.max(cycle, foot.cycle) }, course, rate, seconds));
      }
      treads = landed;
    },
    keep: () => {
      const kept = { phase, heedsFor, feet: new Map(feet) };
      return () => {
        ({ phase, heedsFor, feet } = kept);
        treads = [];
      };
    },
    carry: ({ point, direction }) => {
      feet = new Map([...feet].map(([leg, foot]) => [leg, { ...foot, at: point(foot.at), from: point(foot.from), beside: direction(foot.beside) }]));
    },
  };
}
