import type { Restore } from '../math/restore.ts';
import type { Vec3 } from '../math/vec3.ts';

import { ringSeconds } from '../techniques/ring-waves.wgsl.ts';
import { FALL_WAVES, HULL_WAVES, RIPPLE, RIPPLE_SLOTS, THRUST_WAKE } from '../world/ripple-params.ts';

export { HULL_WAVES, RIPPLE };

export const RIPPLE_FLOATS = RIPPLE_SLOTS * RIPPLE.floatsEach;

export interface Ripple {
  readonly position: Vec3;
  readonly born: number;
  readonly strength: number;
  readonly size: number;
  readonly kind: RippleKind;
  readonly wide?: number;
}

export type RippleKind = 'ring' | 'push' | 'swell' | 'fall' | 'wake';
const KINDS: readonly RippleKind[] = ['ring', 'push', 'swell', 'fall', 'wake'];

export interface RippleField {
  readonly add: (position: Vec3, seconds: number, strength: number, size?: number) => void;
  readonly addFromHull: (kind: keyof typeof HULL_WAVES, position: Vec3, seconds: number, strength: number) => void;
  readonly pour: (falls: readonly Ripple[]) => void;
  readonly trail: (wakes: readonly Ripple[]) => void;
  readonly at: (seconds: number) => readonly Ripple[];
  readonly pack: (seconds: number, target: Float32Array) => number;
  readonly keep: () => Restore;
}

const lifeOf = ({ kind, size }: Ripple): number => {
  if (kind === 'fall' || kind === 'wake') return Infinity;
  const { middle, metresPerSecond } = kind === 'ring' ? RIPPLE : HULL_WAVES[kind];
  return ringSeconds(middle, metresPerSecond) * Math.sqrt(size);
};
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
  let falls: readonly Ripple[] = [];
  let wakes: readonly Ripple[] = [];
  const at = (seconds: number): Ripple[] => ripples.filter((ripple) => seconds - ripple.born < lifeOf(ripple));
  return {
    add: (position, seconds, strength, size = 1) => {
      ripples = withinRoom([...at(seconds), { position, born: seconds, strength, size, kind: 'ring' }]);
    },
    addFromHull: (kind, position, seconds, strength) => {
      ripples = withinRoom([...at(seconds), { position, born: seconds, strength, size: 1, kind }]);
    },
    pour: (now) => {
      falls = now.slice(0, FALL_WAVES.capacity);
    },
    trail: (now) => {
      wakes = now.slice(0, THRUST_WAKE.capacity);
    },
    at,
    keep: () => {
      const kept = ripples;
      return () => (ripples = kept);
    },
    pack: (seconds, target) => {
      const live = [...at(seconds), ...falls, ...wakes];
      target.fill(0);
      live.forEach((ripple, index) => target.set([...ripple.position, seconds - ripple.born, ripple.strength, ripple.size, KINDS.indexOf(ripple.kind), ripple.wide ?? 0], index * RIPPLE.floatsEach));
      return live.length;
    },
  };
}
