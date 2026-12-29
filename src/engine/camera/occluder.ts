/** @central How far the camera may go toward a place before a wall is nearer than `metres`. It looks that much past the place, so a wall that comes closer holds the camera back little by little; asking only up to the place itself would let nothing happen until the wall is touched and then take the whole distance away at once, which is seen as a jump. */
import { add, distanceBetween, scale, sub } from '../math/vec3.ts';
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
