/** @central Where gardens stand. A lattice over the planet decides from the world seed which cells hold one, and each site carries its own turned frame. This is only the places: what grows in them is garden.ts, and the ground beneath them is ground.ts, which both build on it. */
import { cross, normalize, type Vec3 } from '../math/vec3.ts';
import { hash3 } from './noise.ts';
import { wildHeight } from './terrain.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const GARDENS = {
  latticeMetres: 120,
  share: 0.6,
  centreJitter: 0.22,
  radius: 22,
  hedgeWidth: 1.0,
  hedgeDashes: 36,
  hedgeDashFill: 0.72,
  gateHalfWidth: 1.2,
  rimWalk: 1.3,
  pondRadius: 3,
  plazaRadius: 4.8,
  ringsFewest: 3,
  ringsMost: 4,
  ringNarrowest: 0.7,
  ringWidens: 0.6,
  ringPathHalfWidth: 0.55,
  spokeHalfWidth: 0.55,
  foldsFewest: 3,
  foldsMost: 5,
  sectorsFewest: 3,
  sectorsPerRing: 2,
  roomMargin: 0.4,
  arcRowWidth: 0.9,
  tickMetres: 1.0,
  dotMetres: 1.4,
  dotFill: 0.36,
  bedDensity: 0.9,
  gateViewMetres: 5,
  gateGladeMetres: 7,
  looksAcrossMetres: 300,
  looksAcrossCosine: 0.5,
  dryAboveSea: 1,
  greenAboveMeadow: 0.7,
  pathTint: [0.62, 0.55, 0.44],
  pathCovers: 0.85,
  bedSoil: [0.2, 0.14, 0.1],
  soilCovers: 0.6,
  pondTint: [0.04, 0.15, 0.2],
  pondCovers: 0.95,
  pondRippleMetres: 0.7,
  pondRippleSlope: 0.1,
  pondRippleSpeed: 0.3,
  pondMirrors: 1.5,
  pondGlint: 5,
  pondGlintTightness: 260,
} as const;

export interface GardenSite {
  readonly centre: Vec3;
  readonly east: Vec3;
  readonly north: Vec3;
  readonly id: number;
}

const SITE_SALT = 70;
const WALL_MARGIN = GARDENS.radius / GARDENS.latticeMetres;
const unitOf = (hash: number): number => (hash & 0xffff) / 65535;

export function tangentBasis(up: Vec3): readonly [Vec3, Vec3] {
  const helper: Vec3 = Math.abs(up[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const east = normalize(cross(helper, up));
  return [east, cross(up, east)];
}

export function gardenSiteInCell(cell: Vec3, seed: number): GardenSite | null {
  const place = hash3(cell[0], cell[1], cell[2], seed + SITE_SALT);
  const more = hash3(cell[0], cell[1], cell[2], seed + SITE_SALT + 1);
  const id = hash3(cell[2], 0, 0, hash3(cell[1], 0, 0, hash3(cell[0], 0, 0, seed + SITE_SALT + 2)));
  if (unitOf(more >>> 16) > GARDENS.share) return null;
  const jitter = (unit: number): number => 0.5 + (unit - 0.5) * 2 * GARDENS.centreJitter;
  const inCell: Vec3 = [(cell[0] + jitter(unitOf(place))) * GARDENS.latticeMetres, (cell[1] + jitter(unitOf(place >>> 16))) * GARDENS.latticeMetres, (cell[2] + jitter(unitOf(more))) * GARDENS.latticeMetres];
  const up = normalize(inCell);
  const centre: Vec3 = [up[0] * PLANET.radius, up[1] * PLANET.radius, up[2] * PLANET.radius];
  const clearOfWalls = centre.every((value, axis) => {
    const within = value / GARDENS.latticeMetres - cell[axis]!;
    return within > WALL_MARGIN && within < 1 - WALL_MARGIN;
  });
  if (!clearOfWalls) return null;
  const [east, north] = tangentBasis(up);
  const turn = unitOf(id) * Math.PI * 2;
  const turned = (a: Vec3, b: Vec3, c: number, s: number): Vec3 => [a[0] * c + b[0] * s, a[1] * c + b[1] * s, a[2] * c + b[2] * s];
  return { centre, east: turned(east, north, Math.cos(turn), Math.sin(turn)), north: turned(north, east, Math.cos(turn), -Math.sin(turn)), id };
}

export function gardenSiteNear(flat: Vec3, seed: number): GardenSite | null {
  return gardenSiteInCell([Math.floor(flat[0] / GARDENS.latticeMetres), Math.floor(flat[1] / GARDENS.latticeMetres), Math.floor(flat[2] / GARDENS.latticeMetres)], seed);
}

export function gardenSites(seed: number): readonly GardenSite[] {
  const reach = Math.ceil(PLANET.radius / GARDENS.latticeMetres);
  const sites: GardenSite[] = [];
  for (let x = -reach; x < reach; x++) {
    for (let y = -reach; y < reach; y++) {
      for (let z = -reach; z < reach; z++) {
        const site = gardenSiteInCell([x, y, z], seed);
        if (site) sites.push(site);
      }
    }
  }
  return sites;
}

export function liesInWater(site: GardenSite, seed: number): boolean {
  return wildHeight(site.centre[0], site.centre[1], site.centre[2], seed) < TERRAIN.seaLevel;
}
