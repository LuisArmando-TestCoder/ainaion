/** @central Procedural gardens, laid out like a dungeon on a dial. A lattice over the planet decides from the world seed where gardens stand; each garden is a round dial: a pond at the hub, then concentric rings, each cut by radial spokes into sectors the way a dungeon is cut into rooms, with every ring boundary and spoke left open as a path, so all rooms are reached from the gates. A sector grows one mathematical planting: concentric arcs, radial ticks, dots, a full bed, a lawn or a pond. The whole layout is a pure function of the seed and the position, evaluated the same way here and in GARDEN_WGSL. */
import { cross, dot, normalize, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import { hash3 } from './noise.ts';
import { surfaceHeight } from './terrain.ts';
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

export const GARDEN_GROUNDS = ['outside', 'lawn', 'path', 'bed', 'pond'] as const;
export type GardenGround = (typeof GARDEN_GROUNDS)[number];

export const ROOM_PLANTINGS = ['arcs', 'ticks', 'dots', 'bed', 'arcs', 'pond', 'dots', 'ticks'] as const;

export interface GardenSite {
  readonly centre: Vec3;
  readonly east: Vec3;
  readonly north: Vec3;
  readonly id: number;
}

export interface GardenSpot {
  readonly ground: GardenGround;
  readonly species: number;
}

const OUTSIDE: GardenSpot = { ground: 'outside', species: 0 };
const SITE_SALT = 70;
const SECTOR_SALT = 1;
const TURN_SALT = 2;
const WIDTH_SALT = 3;
const ROOM_SALT = 4;
const FULL_TURN = Math.PI * 2;
const WALL_MARGIN = GARDENS.radius / GARDENS.latticeMetres;
const unitOf = (hash: number): number => (hash & 0xffff) / 65535;
const fract = (value: number): number => value - Math.floor(value);
const spot = (ground: GardenGround, species = 0): GardenSpot => ({ ground, species: fract(species) });

function tangentBasis(up: Vec3): readonly [Vec3, Vec3] {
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

export function gardenIsAligned(id: number): boolean {
  return (id & 1) === 1;
}

export function gardenFolds(id: number): number {
  return GARDENS.foldsFewest + ((id >>> 4) % (GARDENS.foldsMost - GARDENS.foldsFewest + 1));
}

export function gardenRings(id: number): number {
  return GARDENS.ringsFewest + ((id >>> 1) % (GARDENS.ringsMost - GARDENS.ringsFewest + 1));
}

function sectorsOf(ring: number, id: number): number {
  if (gardenIsAligned(id)) return gardenFolds(id) * (ring + 1);
  return GARDENS.sectorsFewest + ring * GARDENS.sectorsPerRing + (hash3(ring, SECTOR_SALT, 0, id) % 3);
}

function turnOf(ring: number, id: number): number {
  return gardenIsAligned(id) ? 0 : unitOf(hash3(ring, TURN_SALT, 0, id));
}

function ringWeight(ring: number, id: number): number {
  return GARDENS.ringNarrowest + GARDENS.ringWidens * unitOf(hash3(ring, WIDTH_SALT, 0, id));
}

interface Sector {
  readonly index: number;
  readonly along: number;
  readonly toSpoke: number;
  readonly halfArc: number;
}

function sectorAt(turn: number, far: number, ring: number, id: number): Sector {
  const sectors = sectorsOf(ring, id);
  const across = fract(turn - turnOf(ring, id)) * sectors;
  const index = Math.min(Math.floor(across), sectors - 1);
  const within = across - index;
  const arc = (FULL_TURN / sectors) * far;
  return { index, along: (within - 0.5) * arc, toSpoke: Math.min(within, 1 - within) * arc, halfArc: arc / 2 };
}

function planted(planting: (typeof ROOM_PLANTINGS)[number], outward: number, along: number, room: number): GardenSpot {
  const G = GARDENS;
  const species = unitOf(room >>> 16);
  const odd = (value: number): boolean => Math.abs(value - 2 * Math.floor(value / 2)) > 0.5;
  if (planting === 'pond') return spot('pond');
  if (planting === 'bed') return spot('bed', species);
  if (planting === 'arcs') {
    const row = Math.floor(outward / G.arcRowWidth);
    return odd(row) ? spot('lawn') : spot('bed', species + row * 0.37);
  }
  if (planting === 'ticks') return odd(Math.floor(along / G.tickMetres)) ? spot('lawn') : spot('bed', species);
  if (planting === 'dots') {
    const u = outward / G.dotMetres;
    const v = along / G.dotMetres;
    const inDot = Math.hypot(fract(u) - 0.5, fract(v) - 0.5) < G.dotFill;
    return inDot ? spot('bed', species + (odd(Math.floor(u) + Math.floor(v)) ? 0.5 : 0)) : spot('lawn');
  }
  return spot('lawn');
}

export function gardenGround(x: number, y: number, id: number): GardenSpot {
  const G = GARDENS;
  const far = Math.hypot(x, y);
  if (far > G.radius) return OUTSIDE;
  const turn = Math.atan2(y, x) / FULL_TURN;
  const rings = gardenRings(id);
  const rim = G.radius - G.hedgeWidth;
  if (far > rim) {
    if (sectorAt(turn, far, rings - 1, id).toSpoke < G.gateHalfWidth) return spot('path');
    return fract(turn * G.hedgeDashes) < G.hedgeDashFill ? spot('bed', unitOf(id >>> 16)) : spot('lawn');
  }
  const inner = rim - G.rimWalk;
  if (far > inner) return spot('path');
  if (far < G.pondRadius) return spot('pond');
  if (far < G.plazaRadius) return spot('path');
  let whole = 0;
  for (let ring = 0; ring < rings; ring++) whole += ringWeight(ring, id);
  let from: number = G.plazaRadius;
  for (let ring = 0; ring < rings; ring++) {
    const to = from + ((inner - G.plazaRadius) * ringWeight(ring, id)) / whole;
    if (far < to || ring === rings - 1) {
      const lo = from + (ring > 0 ? G.ringPathHalfWidth : 0);
      const hi = to - (ring < rings - 1 ? G.ringPathHalfWidth : 0);
      if (far < lo || far > hi) return spot('path');
      const sector = sectorAt(turn, far, ring, id);
      if (sector.toSpoke < G.spokeHalfWidth) return spot('path');
      const outward = far - lo;
      if (outward < G.roomMargin || hi - far < G.roomMargin || Math.abs(sector.along) > sector.halfArc - G.spokeHalfWidth - G.roomMargin) return spot('lawn');
      const repeated = gardenIsAligned(id) ? sector.index % (ring + 1) : sector.index;
      const room = hash3(ring, ROOM_SALT, repeated, id);
      return planted(ROOM_PLANTINGS[room & 7]!, outward, sector.along, room);
    }
    from = to;
  }
  return spot('lawn');
}

export function gardenAt(flat: Vec3, seed: number): GardenSpot {
  const site = gardenSiteNear(flat, seed);
  if (!site) return OUTSIDE;
  const from: Vec3 = [flat[0] - site.centre[0], flat[1] - site.centre[1], flat[2] - site.centre[2]];
  return gardenGround(dot(from, site.east), dot(from, site.north), site.id);
}

export interface GardenGate {
  readonly at: Vec3;
  readonly facing: Vec3;
}

export function nearestGardenGate(from: Vec3, seed: number): GardenGate | undefined {
  const heightOf = (site: GardenSite): number => surfaceHeight(site.centre[0], site.centre[1], site.centre[2], seed);
  const dry = gardenSites(seed).filter((site) => heightOf(site) > TERRAIN.seaLevel + GARDENS.dryAboveSea);
  if (dry.length === 0) return undefined;
  const green = dry.filter((site) => {
    const up = normalize(site.centre);
    const radius = PLANET.radius + heightOf(site);
    return biomeAt([up[0] * radius, up[1] * radius, up[2] * radius], up, seed).meadow > GARDENS.greenAboveMeadow;
  });
  const nearest = (green.length > 0 ? green : dry).reduce((best, site) => (dot(site.centre, from) > dot(best.centre, from) ? site : best));
  const out = GARDENS.radius + GARDENS.gateViewMetres;
  const at = normalize([nearest.centre[0] + nearest.north[0] * out, nearest.centre[1] + nearest.north[1] * out, nearest.centre[2] + nearest.north[2] * out]);
  return { at, facing: [-nearest.north[0], -nearest.north[1], -nearest.north[2]] };
}
