/** @central The portals of sanctuaries: as tall and as wide as the tree they replace, standing where it stood and facing the north gate. A sanctuary opens only to the sanctuary farthest from it on the planet, never to a garden. Farthest is not always mutual, so the one that opens decides where the passage leads. */
import { dot, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { portalOn, type Portal, type PortalSize } from './portal.ts';
import { SEA_RADIUS, thresholdHeight, type Sanctuary } from './sanctuary-site.ts';

export const RUIN_PORTAL = { width: 8.6, height: 12 } as const satisfies PortalSize;

export function ruinPortal(sanctuary: Sanctuary): Portal {
  const { up, site } = sanctuary;
  const floorTowards = (direction: Vec3): Vec3 => scale(normalize(direction), SEA_RADIUS + thresholdHeight(sanctuary));
  const ahead: Vec3 = [up[0] * SEA_RADIUS + site.north[0], up[1] * SEA_RADIUS + site.north[1], up[2] * SEA_RADIUS + site.north[2]];
  return portalOn(floorTowards(up), floorTowards(ahead), RUIN_PORTAL);
}

export function farthestRuins(sanctuaries: readonly Pick<Sanctuary, 'up'>[]): readonly number[] {
  return sanctuaries.map(({ up }) => {
    const nearness = sanctuaries.map((other) => dot(other.up, up));
    return nearness.indexOf(Math.min(...nearness));
  });
}
