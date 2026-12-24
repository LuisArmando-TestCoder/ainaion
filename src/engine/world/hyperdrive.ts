/** @central How far into the hyperdrive the ship is, in numbers a picture can use. `beta` is the share of the speed of light the light is bent for: the ship's own speed, eased up to `lightShare`, because the true light would need three hundred thousand kilometres a second. `stretch` draws everything out along the way of travel, and `travelled` is how far the ship has gone past the lights and gas beside its path. `over` is a direction square to the travel that never spins, so a turn of the ship does not turn the stars. */
import { add, cross, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';

export const HYPERDRIVE = {
  lightShare: 0.8,
  speeds: [340, 9000],
  passes: [260, 1150],
  chargePulls: 0.16,
  shipWithin: 260,
} as const;

export interface Rush {
  readonly toward: Vec3;
  readonly over: Vec3;
  readonly beta: number;
  readonly stretch: number;
  readonly shown: number;
  readonly travelled: number;
}

export const AT_REST: Rush = { toward: [0, 0, 1], over: [0, 1, 0], beta: 0, stretch: 0, shown: 0, travelled: 0 };

const eased = (share: number): number => share * share * (3 - 2 * share);
const clamped = (value: number): number => Math.max(0, Math.min(1, value));

export const isRushing = ({ beta, stretch }: Rush): boolean => beta > 1e-3 || stretch > 1e-3;

function squareTo(over: Vec3, toward: Vec3): Vec3 {
  const flat = add(over, scale(toward, -dot(over, toward)));
  return length(flat) > 0.05 ? normalize(flat) : normalize(cross(toward, Math.abs(toward[0]) > 0.7 ? [0, 1, 0] : [1, 0, 0]));
}

export function rushOn(before: Rush, velocity: Vec3, charge: number, seconds: number): Rush {
  const speed = length(velocity);
  const share = clamped((speed - HYPERDRIVE.speeds[0]) / (HYPERDRIVE.speeds[1] - HYPERDRIVE.speeds[0]));
  if (share <= 0 && charge <= 0) return AT_REST;
  const toward = speed > 1 ? scale(velocity, 1 / speed) : before.toward;
  const shown = eased(share);
  const pulled = HYPERDRIVE.chargePulls * eased(clamped(charge));
  const [slow, fast] = HYPERDRIVE.passes;
  return { toward, over: squareTo(before.over, toward), beta: HYPERDRIVE.lightShare * Math.sqrt(shown), stretch: Math.max(pulled, shown), shown, travelled: before.travelled + (slow * clamped(charge) + (fast - slow) * shown) * seconds };
}

export function rushBetween(from: Rush, to: Rush, share: number): Rush {
  if (!isRushing(from) || !isRushing(to)) return to;
  const between = (one: number, other: number): number => one + (other - one) * share;
  const toward = normalize(add(scale(from.toward, 1 - share), scale(to.toward, share)));
  return { toward, over: squareTo(to.over, toward), beta: between(from.beta, to.beta), stretch: between(from.stretch, to.stretch), shown: between(from.shown, to.shown), travelled: between(from.travelled, to.travelled) };
}
