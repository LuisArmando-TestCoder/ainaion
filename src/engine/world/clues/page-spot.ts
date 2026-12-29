/** @central Where a loose page may hover before the outlook of a place: over level, dry ground that nothing stands on, and apart from every other page. The spots nearest the line of sight are asked first. Where none is free there is no page, rather than one inside a trunk or a wall. PAGE_LAYING holds the rings that are searched, and how level the ground must be. */
import { dot, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import type { Footing } from '../made-portals.ts';
import { ringAround } from '../rings.ts';

export const PAGE_LAYING = { rings: [5, 8, 3, 12, 18, 26], bearings: 16, level: 1.4, planted: 30, laidWithin: 220 } as const;

export interface SpotRules {
  readonly isFree: (direction: Vec3) => boolean;
  readonly isClear: (ground: Vec3) => boolean;
}

export function pageSpot({ at, toward }: { readonly at: Vec3; readonly toward: Vec3 }, { under, waterRadius }: Footing, { isFree, isClear }: SpotRules): Vec3 | undefined {
  const here = normalize(at);
  const level = under(here).radius;
  const ahead = normalize(toward);
  const spots = PAGE_LAYING.rings.flatMap((metres) => ringAround(here, metres, PAGE_LAYING.bearings, level).sort((a, b) => dot(b, ahead) - dot(a, ahead)));
  for (const spot of spots) {
    const { radius } = under(spot);
    const ground = scale(spot, radius);
    if (Math.abs(radius - level) < PAGE_LAYING.level && radius > waterRadius && isFree(spot) && isClear(ground)) return ground;
  }
  return undefined;
}
