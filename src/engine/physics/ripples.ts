import type { Vec3 } from '../math/vec3.ts';

import { RIPPLE } from '../world/ripple-params.ts';

export { RIPPLE };

export const RIPPLE_FLOATS = RIPPLE.capacity * RIPPLE.floatsEach;

export interface Ripple {
  readonly position: Vec3;
  readonly born: number;
  readonly strength: number;
}

export interface RippleField {
  readonly add: (position: Vec3, seconds: number, strength: number) => void;
  readonly at: (seconds: number) => readonly Ripple[];
  readonly pack: (seconds: number, target: Float32Array) => number;
}

export function ringRadius(ripple: Ripple, seconds: number): number {
  return RIPPLE.metresPerSecond * (seconds - ripple.born);
}

export function createRippleField(): RippleField {
  let ripples: Ripple[] = [];
  const at = (seconds: number): Ripple[] => ripples.filter((ripple) => seconds - ripple.born < RIPPLE.lifeSeconds);
  return {
    add: (position, seconds, strength) => {
      ripples = [...at(seconds), { position, born: seconds, strength }].slice(-RIPPLE.capacity);
    },
    at,
    pack: (seconds, target) => {
      const live = at(seconds);
      target.fill(0);
      live.forEach((ripple, index) => target.set([...ripple.position, seconds - ripple.born, ripple.strength, 0, 0, 0], index * RIPPLE.floatsEach));
      return live.length;
    },
  };
}
