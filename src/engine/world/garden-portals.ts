/** @central Portals live in gardens and nowhere else. Every dry garden holds one portal standing in its central pond, facing the garden's north gate. Gardens are paired by their ids, so the pairing is a pure function of the world seed: stepping through leads to the partner garden and stepping back returns. With an odd number of gardens, the last one leads to the first. */
import { dot, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { GARDENS, gardenSites, type GardenSite } from './garden.ts';
import { portalOn, type Portal, type PortalPair } from './portal.ts';
import { surfaceHeight } from './terrain.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export interface GardenDoor {
  readonly site: GardenSite;
  readonly portal: Portal;
  readonly leadsTo: number;
}

const GATE_AHEAD_METRES = 1;

function groundAt(direction: Vec3, seed: number): Vec3 {
  const up = normalize(direction);
  return scale(up, PLANET.radius + surfaceHeight(up[0] * PLANET.radius, up[1] * PLANET.radius, up[2] * PLANET.radius, seed));
}

function isDry(site: GardenSite, seed: number): boolean {
  return surfaceHeight(site.centre[0], site.centre[1], site.centre[2], seed) > TERRAIN.seaLevel + GARDENS.dryAboveSea;
}

function portalIn(site: GardenSite, seed: number): Portal {
  const towardGate: Vec3 = [site.centre[0] + site.north[0] * GATE_AHEAD_METRES, site.centre[1] + site.north[1] * GATE_AHEAD_METRES, site.centre[2] + site.north[2] * GATE_AHEAD_METRES];
  return portalOn(groundAt(site.centre, seed), groundAt(towardGate, seed));
}

function partnerOf(index: number, count: number): number {
  const partner = index % 2 === 0 ? index + 1 : index - 1;
  return partner < count ? partner : 0;
}

export function gardenDoors(seed: number): readonly GardenDoor[] {
  const dry = gardenSites(seed).filter((site) => isDry(site, seed)).sort((a, b) => a.id - b.id);
  if (dry.length < 2) return [];
  return dry.map((site, index) => ({ site, portal: portalIn(site, seed), leadsTo: partnerOf(index, dry.length) }));
}

export function gardenPairNear(doors: readonly GardenDoor[], position: Vec3): PortalPair | null {
  if (doors.length === 0) return null;
  const nearest = doors.reduce((best, door) => (dot(door.site.centre, position) > dot(best.site.centre, position) ? door : best));
  return { near: nearest.portal, far: doors[nearest.leadsTo]!.portal };
}
