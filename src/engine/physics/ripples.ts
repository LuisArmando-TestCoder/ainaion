import type { Vec3 } from '../math/vec3.ts';

import { RIPPLE, RIPPLE_SLOTS } from '../world/ripple-params.ts';

export { RIPPLE };

export const RIPPLE_FLOATS = RIPPLE_SLOTS * RIPPLE.floatsEach;

export interface Ripple {
  readonly position: Vec3;
  readonly born: number;
  readonly strength: number;
  readonly size: number;
}

export interface RippleField {
  readonly add: (position: Vec3, seconds: number, strength: number, size?: number) => void;
  readonly at: (seconds: number) => readonly Ripple[];
  readonly pack: (seconds: number, target: Float32Array) => number;
}

const lifeOf = ({ size }: Ripple): number => RIPPLE.lifeSeconds * Math.sqrt(size);
const isLarge = ({ size }: Ripple): boolean => size >= RIPPLE.largeFrom;

export function ringRadius(ripple: Ripple, seconds: number): number {
  return RIPPLE.metresPerSecond * Math.sqrt(ripple.size) * (seconds - ripple.born);
}

export function createRippleField(): RippleField {
  let ripples: Ripple[] = [];
  const at = (seconds: number): Ripple[] => ripples.filter((ripple) => seconds - ripple.born < lifeOf(ripple));
  return {
    add: (position, seconds, strength, size = 1) => {
      const live = [...at(seconds), { position, born: seconds, strength, size }];
      ripples = [...live.filter((ripple) => !isLarge(ripple)).slice(-RIPPLE.smallCapacity), ...live.filter(isLarge).slice(-RIPPLE.largeCapacity)];
    },
    at,
    pack: (seconds, target) => {
      const live = at(seconds);
      target.fill(0);
      live.forEach((ripple, index) => target.set([...ripple.position, seconds - ripple.born, ripple.strength, ripple.size, 0, 0], index * RIPPLE.floatsEach));
      return live.length;
    },
  };
}
