/** @central What holds the camera back. `bodiesBetween` is how far it may go before a great limb stands in the way, where the limb that the being itself holds on to does not count. `keepingOff` is how far the camera may go toward a place before a wall is nearer than `metres`. It looks that much past the place, so a wall that comes closer holds the camera back little by little; asking only up to the place itself would let nothing happen until the wall is touched and then take the whole distance away at once, which is seen as a jump. */
import { type Capsule, gapTo } from '../math/capsule.ts';
import { add, distanceBetween, mix, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { Occluder } from './rig.ts';

export function keepingOff(clearShare: Occluder, metres: number): Occluder {
  return (from, to) => {
    const span = distanceBetween(from, to);
    if (span === 0) return 1;
    const past = (span + metres) / span;
    const clear = clearShare(from, add(from, scale(sub(to, from), past)));
    return clear === 1 ? 1 : Math.max(0, Math.min(1, (clear * (span + metres) - metres) / span));
  };
}

export const BODIES_BETWEEN = { beside: 1.6, nearest: 0.15, looks: 24 } as const;

export function bodiesBetween(bodies: readonly Capsule[], from: Vec3, to: Vec3): number {
  const span = distanceBetween(from, to);
  const others = bodies.filter((body) => gapTo(body, from) > BODIES_BETWEEN.beside);
  if (span === 0 || others.length === 0) return 1;
  let gone = 0;
  for (let look = 0; look < BODIES_BETWEEN.looks && gone < span; look++) {
    const at = mix(from, to, gone / span);
    const gap = Math.min(...others.map((body) => gapTo(body, at)));
    if (gap < BODIES_BETWEEN.nearest) return gone / span;
    gone += gap;
  }
  return 1;
}
