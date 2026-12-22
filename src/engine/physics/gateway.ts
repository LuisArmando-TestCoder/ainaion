import { normalize, type Vec3 } from '../math/vec3.ts';
import { crossingOf, passageThrough, type PortalPair } from '../world/portal.ts';
import type { WalkerState } from './walker.ts';

export interface Arrival {
  readonly direction: Vec3;
  readonly heading: Vec3;
}

export function arrivalBeyond(pair: PortalPair | null, before: Vec3, walker: WalkerState): Arrival | null {
  const crossing = pair && crossingOf(pair, before, walker.position);
  if (!crossing) return null;
  const passage = passageThrough(crossing.entry, crossing.exit);
  return { direction: normalize(passage.point(walker.position)), heading: passage.direction(walker.forward) };
}
