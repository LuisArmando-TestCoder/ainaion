/** @central The portals of gardens. Every garden on dry land holds one portal standing at its centre, the round mouth of a wormhole, facing the garden's north gate, and leads to another garden on dry land; a garden under the sea has a sanctuary instead, whose portals are in ruin-portals.ts. Only the pair in play shows the world beyond, and the other portals near the viewer are drawn as empty arches until the being comes close. Gardens are paired by their ids, so the pairing is a pure function of the world seed: stepping through leads to the partner garden and stepping back returns. With an odd number of gardens, the last one leads to the first. */
import { distanceBetween, dot, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { gardenSites, type GardenSite, liesInWater } from './garden-sites.ts';
import type { Portal, PortalPair } from './portal.ts';
import { mouthOn } from './wormhole.ts';
import { surfaceHeight } from './ground.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export interface GardenDoor {
  readonly site: GardenSite;
  readonly portal: Portal;
  readonly leadsTo: number;
}

const GATE_AHEAD_METRES = 1;

function groundAt(direction: Vec3, seed: number): Vec3 {
  const up = normalize(direction);
  return scale(up, PLANET.radius + Math.max(surfaceHeight(up[0] * PLANET.radius, up[1] * PLANET.radius, up[2] * PLANET.radius, seed), TERRAIN.seaLevel));
}

function portalIn(site: GardenSite, seed: number): Portal {
  const towardGate: Vec3 = [site.centre[0] + site.north[0] * GATE_AHEAD_METRES, site.centre[1] + site.north[1] * GATE_AHEAD_METRES, site.centre[2] + site.north[2] * GATE_AHEAD_METRES];
  return mouthOn(groundAt(site.centre, seed), groundAt(towardGate, seed));
}

function partnerOf(index: number, count: number): number {
  const partner = index % 2 === 0 ? index + 1 : index - 1;
  return partner < count ? partner : 0;
}

export function gardenDoors(seed: number): readonly GardenDoor[] {
  const sites = gardenSites(seed).filter((site) => !liesInWater(site, seed)).sort((a, b) => a.id - b.id);
  if (sites.length < 2) return [];
  return sites.map((site, index) => ({ site, portal: portalIn(site, seed), leadsTo: partnerOf(index, sites.length) }));
}

export const GARDEN_PORTALS = {
  archesDrawn: 14,
} as const;

export function archesNear(doors: readonly GardenDoor[], position: Vec3, pair: PortalPair | null, ...passages: readonly (PortalPair | null)[]): readonly Portal[] {
  if (!pair) return [];
  const others = passages.flatMap((passage) => (passage && passage.near.origin !== pair.near.origin ? [passage.near, passage.far] : []));
  const gardens = doors.filter((door) => door.portal.origin !== pair.near.origin && door.portal.origin !== pair.far.origin);
  const nearestFirst = gardens.sort((a, b) => dot(b.site.centre, position) - dot(a.site.centre, position));
  return [pair.near, pair.far, ...others.slice(0, GARDEN_PORTALS.archesDrawn), ...nearestFirst.slice(0, Math.max(0, GARDEN_PORTALS.archesDrawn - others.length)).map((door) => door.portal)];
}

export function gardenPairNear(doors: readonly GardenDoor[], position: Vec3): PortalPair | null {
  if (doors.length === 0) return null;
  const nearest = doors.reduce((best, door) => (dot(door.site.centre, position) > dot(best.site.centre, position) ? door : best));
  return { near: nearest.portal, far: doors[nearest.leadsTo]!.portal };
}

export function nearestPair(position: Vec3, pairs: readonly (PortalPair | null)[]): PortalPair | null {
  const away = ({ near, far }: PortalPair): number => Math.min(distanceBetween(near.origin, position), distanceBetween(far.origin, position));
  return pairs.reduce((nearest, pair) => (pair && (!nearest || away(pair) < away(nearest)) ? pair : nearest), null);
}
