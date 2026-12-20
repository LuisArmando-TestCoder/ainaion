import { add, scale, sub, type Vec3 } from '../math/vec3.ts';

export interface Motion {
  readonly frequency: number;
  readonly damping: number;
  readonly response: number;
}

export interface SecondOrder {
  readonly value: Vec3;
  readonly velocity: Vec3;
  readonly input: Vec3;
}

interface Gains {
  readonly k1: number;
  readonly k2: number;
  readonly k3: number;
}

export function gainsOf(motion: Motion): Gains {
  const omega = 2 * Math.PI * motion.frequency;
  return {
    k1: motion.damping / (Math.PI * motion.frequency),
    k2: 1 / (omega * omega),
    k3: (motion.response * motion.damping) / omega,
  };
}

export function settleAt(value: Vec3): SecondOrder {
  return { value, velocity: [0, 0, 0], input: value };
}

export function stepSecondOrder(state: SecondOrder, motion: Motion, input: Vec3, seconds: number): SecondOrder {
  if (seconds <= 0) return state;
  const { k1, k2, k3 } = gainsOf(motion);
  const inputVelocity = scale(sub(input, state.input), 1 / seconds);
  const stableK2 = Math.max(k2, (seconds * seconds) / 2 + (seconds * k1) / 2, seconds * k1);
  const value = add(state.value, scale(state.velocity, seconds));
  const acceleration = scale(sub(add(input, scale(inputVelocity, k3)), add(value, scale(state.velocity, k1))), 1 / stableK2);
  return { value, velocity: add(state.velocity, scale(acceleration, seconds)), input };
}
