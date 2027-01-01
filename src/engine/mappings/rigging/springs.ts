/** @central A joint as a damped spring. It is solved for the end of the step, so it stays calm however stiff it is and however long a step lasts. `rate` is how fast it answers, in radians a second, and `damping` how it comes to rest: below one it swings past its goal and back, from one on it does not. */
import { add, scale, sub, type Vec3 } from '../../math/vec3.ts';

export interface Springiness {
  readonly rate: number;
  readonly damping: number;
}

export interface Sprung<Value> {
  readonly value: Value;
  readonly speed: Value;
}

const easing = ({ rate, damping }: Springiness, seconds: number): number => 1 / (1 + 2 * damping * rate * seconds + rate * rate * seconds * seconds);

export function sprungTo({ value, speed }: Sprung<number>, goal: number, spring: Springiness, seconds: number): Sprung<number> {
  const next = (speed + (goal - value) * (spring.rate * spring.rate * seconds)) * easing(spring, seconds);
  return { value: value + next * seconds, speed: next };
}

export function sprungToward({ value, speed }: Sprung<Vec3>, goal: Vec3, spring: Springiness, seconds: number): Sprung<Vec3> {
  const next = scale(add(speed, scale(sub(goal, value), spring.rate * spring.rate * seconds)), easing(spring, seconds));
  return { value: add(value, scale(next, seconds)), speed: next };
}
