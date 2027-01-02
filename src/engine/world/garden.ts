/** @central Procedural gardens, laid out like a dungeon on a dial. A lattice over the planet decides from the world seed where gardens stand; each garden is a round dial: a pond at the hub, then concentric rings, each cut by radial spokes into sectors the way a dungeon is cut into rooms, with every ring boundary and spoke left open as a path, so all rooms are reached from the gates. A sector grows one mathematical planting: concentric arcs, radial ticks, dots, a full bed, a lawn or a pond. The whole layout is a pure function of the seed and the position, evaluated the same way here and in GARDEN_WGSL. */
import { dot, normalize, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import { gardenSiteNear, GARDENS, gardenSites, type GardenSite } from './garden-sites.ts';
import { surfaceHeight } from './ground.ts';
import { hash3 } from './noise.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const GARDEN_GROUNDS = ['outside', 'lawn', 'path', 'bed', 'pond'] as const;
export type GardenGround = (typeof GARDEN_GROUNDS)[number];

export const ROOM_PLANTINGS = ['arcs', 'ticks', 'dots', 'bed', 'arcs', 'pond', 'dots', 'ticks'] as const;

export interface GardenSpot {
  readonly ground: GardenGround;
  readonly species: number;
}

const OUTSIDE: GardenSpot = { ground: 'outside', species: 0 };
const SECTOR_SALT = 1;
const TURN_SALT = 2;
const WIDTH_SALT = 3;
const ROOM_SALT = 4;
const FULL_TURN = Math.PI * 2;
const unitOf = (hash: number): number => (hash & 0xffff) / 65535;
const fract = (value: number): number => value - Math.floor(value);
const spot = (ground: GardenGround, species = 0): GardenSpot => ({ ground, species: fract(species) });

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

export interface Sector {
  readonly index: number;
  readonly along: number;
  readonly toSpoke: number;
  readonly halfArc: number;
}

export function sectorAt(turn: number, far: number, ring: number, id: number): Sector {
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

export function gateOf(site: GardenSite): GardenGate {
  const out = GARDENS.radius + GARDENS.gateViewMetres;
  const at = normalize([site.centre[0] + site.north[0] * out, site.centre[1] + site.north[1] * out, site.centre[2] + site.north[2] * out]);
  return { at, facing: [-site.north[0], -site.north[1], -site.north[2]] };
}

export function looksAcrossAt({ at, facing }: GardenGate, landmark: Vec3): boolean {
  const upward = dot(landmark, at);
  const isNear = Math.acos(Math.min(1, upward)) * PLANET.radius < GARDENS.looksAcrossMetres;
  const along = normalize([landmark[0] - at[0] * upward, landmark[1] - at[1] * upward, landmark[2] - at[2] * upward]);
  return isNear && dot(along, facing) > GARDENS.looksAcrossCosine;
}

export function nearestGardenGate(from: Vec3, seed: number, isOpen: (gate: GardenGate) => boolean = () => true): GardenGate | undefined {
  const heightOf = (site: GardenSite): number => surfaceHeight(site.centre[0], site.centre[1], site.centre[2], seed);
  const dry = gardenSites(seed).filter((site) => heightOf(site) > TERRAIN.seaLevel + GARDENS.dryAboveSea);
  if (dry.length === 0) return undefined;
  const green = dry.filter((site) => {
    const up = normalize(site.centre);
    const radius = PLANET.radius + heightOf(site);
    return biomeAt([up[0] * radius, up[1] * radius, up[2] * radius], up, seed).meadow > GARDENS.greenAboveMeadow;
  });
  const open = green.filter((site) => isOpen(gateOf(site)));
  return gateOf([open, green, dry].find((sites) => sites.length > 0)!.reduce((best, site) => (dot(site.centre, from) > dot(best.centre, from) ? site : best)));
}
