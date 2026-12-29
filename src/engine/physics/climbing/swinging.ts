/** @central A body that hangs from its hands, as two pendulums on one spring: the trunk swings about the grip, the legs swing about the hips and trail behind, and the arms give a little. It is worked out in the turn of the surface, so a surface that moves evenly does nothing and one that is thrown about throws the body. `loose` runs from 0, muscles hold every limb where it belongs, to 1, the feet are off and the body only hangs. Whoever holds still braces, and is thrown about less. */
import { smoothstep } from '../../math/smoothstep.ts';
import { add, cross, dot, length, normalize, rotateAround, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { CLIMBING } from './plan.ts';

type Leaning = readonly [across: number, out: number];

export interface Swing {
  readonly trunk: Leaning;
  readonly trunkRate: Leaning;
  readonly legs: Leaning;
  readonly legsRate: Leaning;
  readonly stretch: number;
  readonly stretchRate: number;
  readonly loose: number;
}

export interface Facing {
  readonly normal: Vec3;
  readonly ahead: Vec3;
}

export interface Thrown extends Facing {
  readonly up: Vec3;
  readonly gravity: number;
  readonly quickening: Vec3;
  readonly braces: boolean;
  readonly flies: boolean;
  readonly upright: number;
}

const { swing: SWING } = CLIMBING;
export const NO_SWING: Swing = { trunk: [0, 0], trunkRate: [0, 0], legs: [0, 0], legsRate: [0, 0], stretch: 0, stretchRate: 0, loose: 0 };

const mixed = (from: number, to: number, share: number): number => from + (to - from) * share;
const within = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));
const violenceOf = (quickening: Vec3, gravity: number): number => smoothstep(SWING.throwsOff[0], SWING.throwsOff[1], length(quickening) / gravity);

function swungOn(at: number, rate: number, goal: number, push: number, beat: number, damping: number, seconds: number): readonly [at: number, rate: number] {
  const next = (rate + (push + beat * beat * (goal - at)) * seconds) / (1 + 2 * damping * beat * seconds);
  return [at + next * seconds, next];
}

function stopped([at, rate]: readonly [number, number], least: number, most: number): readonly [number, number] {
  const kept = within(at, least, most);
  return [kept, kept === at ? rate : -rate * SWING.bounces];
}

export function caughtSwing(velocity: Vec3, { normal, ahead }: Facing): Swing {
  const aside = cross(normal, ahead);
  const rates: Leaning = [dot(velocity, aside) / SWING.trunkMetres, Math.max(0, dot(velocity, normal)) / SWING.trunkMetres];
  const loose = SWING.catches.loosest * smoothstep(SWING.catches.from, SWING.catches.full, length(velocity));
  const kept = rates.map((rate) => within(rate, -SWING.catches.fastest, SWING.catches.fastest) * loose) as unknown as Leaning;
  return { ...NO_SWING, trunkRate: kept, legsRate: scaledBy(kept, SWING.catches.legsTrail), stretchRate: within(-dot(velocity, ahead), 0, SWING.catches.stretches) * loose, loose };
}

const scaledBy = ([across, out]: Leaning, by: number): Leaning => [across * by, out * by];

export function stepSwing(before: Swing, { normal, ahead, up, gravity, quickening, braces, flies, upright }: Thrown, seconds: number): Swing {
  const wanted = flies ? SWING.flies : violenceOf(quickening, gravity) * (braces ? SWING.braced : 1) * (1 - upright);
  const loose = before.loose + (wanted - before.loose) * (1 - Math.exp(-(wanted > before.loose ? SWING.letsGo : SWING.takesUp) * seconds));
  const aside = cross(normal, ahead);
  const felt = sub(scale(quickening, -Math.min(1, SWING.mostPush / Math.max(length(quickening), 1e-6))), scale(up, gravity * loose));
  const pushes: Leaning = [dot(felt, aside), dot(felt, normal)];
  const beatOf = (metres: number): number => mixed(SWING.held.beat, Math.sqrt(gravity / metres), loose);
  const damping = mixed(SWING.held.damping, SWING.hanging.damping, loose);
  const swingOn = (at: Leaning, rate: Leaning, goal: Leaning, metres: number, most: number): readonly (readonly [number, number])[] =>
    pushes.map((push, way) => stopped(swungOn(at[way]!, rate[way]!, goal[way]!, push / metres, beatOf(metres), damping, seconds), way === 0 ? -most : 0, most));
  const trunk = swingOn(before.trunk, before.trunkRate, [0, 0], SWING.trunkMetres, SWING.farthest.trunk);
  const trunkAt = trunk.map(([at]) => at) as unknown as Leaning;
  const legs = swingOn(before.legs, before.legsRate, trunkAt, SWING.legMetres, SWING.farthest.legs);
  const [stretch, stretchRate] = stopped(swungOn(before.stretch, before.stretchRate, 0, -dot(felt, ahead) * loose, SWING.arms.beat, SWING.arms.damping, seconds), 0, SWING.arms.gives);
  return {
    trunk: trunkAt, trunkRate: trunk.map(([, rate]) => rate) as unknown as Leaning,
    legs: legs.map(([at]) => at) as unknown as Leaning, legsRate: legs.map(([, rate]) => rate) as unknown as Leaning,
    stretch, stretchRate, loose,
  };
}

export function leaned(direction: Vec3, [across, out]: Leaning, { normal, ahead }: Facing): Vec3 {
  return rotateAround(rotateAround(direction, cross(normal, ahead), out), normal, -across);
}

export function swungHips(hips: Vec3, grip: Vec3, swing: Swing, facing: Facing): Vec3 {
  const hanging = sub(hips, grip);
  return add(grip, leaned(add(hanging, scale(normalize(hanging), swing.stretch)), swing.trunk, facing));
}
