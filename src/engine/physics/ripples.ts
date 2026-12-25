import type { Restore } from '../math/restore.ts';
import type { Vec3 } from '../math/vec3.ts';

import { HULL_WAVES, RIPPLE, RIPPLE_SLOTS } from '../world/ripple-params.ts';

export { HULL_WAVES, RIPPLE };

export const RIPPLE_FLOATS = RIPPLE_SLOTS * RIPPLE.floatsEach;

export interface Ripple {
  readonly position: Vec3;
  readonly born: number;
  readonly strength: number;
  readonly size: number;
  readonly kind: RippleKind;
}

export type RippleKind = 'ring' | 'push' | 'swell';
const KINDS: readonly RippleKind[] = ['ring', 'push', 'swell'];

export interface RippleField {
  readonly add: (position: Vec3, seconds: number, strength: number, size?: number) => void;
  readonly addFromHull: (kind: keyof typeof HULL_WAVES, position: Vec3, seconds: number, strength: number) => void;
  readonly at: (seconds: number) => readonly Ripple[];
  readonly pack: (seconds: number, target: Float32Array) => number;
  readonly keep: () => Restore;
}

const lifeOf = ({ kind, size }: Ripple): number => (kind === 'ring' ? RIPPLE.lifeSeconds * Math.sqrt(size) : HULL_WAVES[kind].lifeSeconds);
const isLarge = ({ size }: Ripple): boolean => size >= RIPPLE.largeFrom;

function withinRoom(live: readonly Ripple[]): Ripple[] {
  const rings = live.filter(({ kind }) => kind === 'ring');
  const latest = (kind: keyof typeof HULL_WAVES): Ripple[] => live.filter((ripple) => ripple.kind === kind).slice(-HULL_WAVES[kind].capacity);
  return [...rings.filter((ripple) => !isLarge(ripple)).slice(-RIPPLE.smallCapacity), ...rings.filter(isLarge).slice(-RIPPLE.largeCapacity), ...latest('push'), ...latest('swell')];
}

export function ringRadius(ripple: Ripple, seconds: number): number {
  const pace = ripple.kind === 'swell' ? HULL_WAVES.swell.metresPerSecond : RIPPLE.metresPerSecond * Math.sqrt(ripple.size);
  return pace * (seconds - ripple.born);
}

export function createRippleField(): RippleField {
  let ripples: Ripple[] = [];
  const at = (seconds: number): Ripple[] => ripples.filter((ripple) => seconds - ripple.born < lifeOf(ripple));
  return {
    add: (position, seconds, strength, size = 1) => {
      ripples = withinRoom([...at(seconds), { position, born: seconds, strength, size, kind: 'ring' }]);
    },
    addFromHull: (kind, position, seconds, strength) => {
      ripples = withinRoom([...at(seconds), { position, born: seconds, strength, size: 1, kind }]);
    },
    at,
    keep: () => {
      const kept = ripples;
      return () => (ripples = kept);
    },
    pack: (seconds, target) => {
      const live = at(seconds);
      target.fill(0);
      live.forEach((ripple, index) => target.set([...ripple.position, seconds - ripple.born, ripple.strength, ripple.size, KINDS.indexOf(ripple.kind), 0], index * RIPPLE.floatsEach));
      return live.length;
    },
  };
}
