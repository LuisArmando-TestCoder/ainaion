/** @central Procedural gardens, laid out like a dungeon. A lattice over the planet decides from the world seed where gardens stand; each garden is a hedged square whose quadrants are cut by binary space partition into rooms, with every cut left open as a path, so all rooms are reached from the gates. A room grows one mathematical planting: rings, a rose curve, rows, spiral arms, a lawn or a pond. The whole layout is a pure function of the seed and the position, evaluated the same way here and in GARDEN_WGSL. */
import { cross, dot, normalize, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import { hash3 } from './noise.ts';
import { surfaceHeight } from './terrain.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const GARDENS = {
  latticeMetres: 120,
  share: 0.6,
  centreJitter: 0.22,
  halfSide: 20,
  hedgeWidth: 1.1,
  walkWidth: 1.5,
  axisHalfWidth: 1.2,
  plazaRadius: 6.5,
  pondRadius: 3.2,
  plazaBedFrom: 4.4,
  plazaBedTo: 5.6,
  cuts: 3,
  cutFrom: 0.36,
  cutTo: 0.64,
  pathHalfWidth: 0.55,
  smallestRoom: 3.2,
  roomMargin: 0.45,
  ringWidth: 0.9,
  rowWidth: 0.8,
  roseFill: 0.95,
  roseHeart: 0.16,
  spiralTurns: 1.6,
  pondFill: 0.7,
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

export const ROOM_PLANTINGS = ['lawn', 'pond', 'rings', 'rose', 'rows', 'spiral', 'rose', 'rings'] as const;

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
const ROOM_LEVEL = 99;
const REACH = GARDENS.halfSide * Math.SQRT2;
const WALL_MARGIN = REACH / GARDENS.latticeMetres;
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

function planted(planting: (typeof ROOM_PLANTINGS)[number], qx: number, qy: number, halfX: number, halfY: number, room: number): GardenSpot {
  const species = unitOf(room >>> 16);
  const far = Math.hypot(qx, qy);
  const reach = far / Math.min(halfX, halfY);
  const angle = Math.atan2(qy, qx);
  const petals = 2 + ((room >>> 8) & 3);
  if (planting === 'pond') return (qx / halfX) ** 4 + (qy / halfY) ** 4 < GARDENS.pondFill ? spot('pond') : spot('lawn');
  if (planting === 'rings') {
    const ring = Math.floor(far / GARDENS.ringWidth);
    return ring % 3 === 2 ? spot('lawn') : spot('bed', species + ring * 0.37);
  }
  if (planting === 'rose') {
    if (reach < GARDENS.roseHeart) return spot('bed', species + 0.5);
    return reach < Math.abs(Math.cos(petals * angle)) * GARDENS.roseFill ? spot('bed', species) : spot('lawn');
  }
  if (planting === 'rows') {
    const row = Math.floor((qx + qy * 0.5) / GARDENS.rowWidth);
    return (((row % 2) + 2) % 2) === 1 ? spot('lawn') : spot('bed', species + row * 0.21);
  }
  if (planting === 'spiral') return Math.sin(petals * angle + reach * GARDENS.spiralTurns * Math.PI * 2) > 0 ? spot('bed', species + Math.floor(reach * 2) * 0.5) : spot('lawn');
  return spot('lawn');
}

export function gardenGround(x: number, y: number, id: number): GardenSpot {
  const G = GARDENS;
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const outer = Math.max(ax, ay);
  const inner = Math.min(ax, ay);
  if (outer > G.halfSide) return OUTSIDE;
  if (outer > G.halfSide - G.hedgeWidth) return inner < G.axisHalfWidth ? spot('path') : spot('bed', unitOf(id >>> 16));
  if (outer > G.halfSide - G.hedgeWidth - G.walkWidth) return spot('path');
  const fromCentre = Math.hypot(x, y);
  if (fromCentre < G.pondRadius) return spot('pond');
  if (fromCentre < G.plazaRadius) return fromCentre > G.plazaBedFrom && fromCentre < G.plazaBedTo && inner > G.axisHalfWidth ? spot('bed', unitOf(id >>> 16) + 0.5) : spot('path');
  if (inner < G.axisHalfWidth) return spot('path');
  const formal = (id & 1) === 1;
  const quadrant = formal ? 0 : (x < 0 ? 1 : 0) + (y < 0 ? 2 : 0);
  const p = [ax, ay];
  const lo: number[] = [G.axisHalfWidth, G.axisHalfWidth];
  const hi: number[] = [G.halfSide - G.hedgeWidth - G.walkWidth, G.halfSide - G.hedgeWidth - G.walkWidth];
  let node = 1;
  for (let level = 0; level < G.cuts; level++) {
    const axis = hi[0]! - lo[0]! >= hi[1]! - lo[1]! ? 0 : 1;
    const size = hi[axis]! - lo[axis]!;
    if (size < 2 * G.smallestRoom + 2 * G.pathHalfWidth) break;
    const cut = lo[axis]! + size * (G.cutFrom + (G.cutTo - G.cutFrom) * unitOf(hash3(node, level, quadrant, id)));
    const side = p[axis]! - cut;
    if (Math.abs(side) < G.pathHalfWidth) return spot('path');
    if (side < 0) {
      hi[axis] = cut - G.pathHalfWidth;
      node = node * 2;
    } else {
      lo[axis] = cut + G.pathHalfWidth;
      node = node * 2 + 1;
    }
  }
  const halfX = (hi[0]! - lo[0]!) / 2;
  const halfY = (hi[1]! - lo[1]!) / 2;
  const qx = ax - (lo[0]! + hi[0]!) / 2;
  const qy = ay - (lo[1]! + hi[1]!) / 2;
  if (Math.abs(qx) > halfX - G.roomMargin || Math.abs(qy) > halfY - G.roomMargin) return spot('lawn');
  const room = hash3(node, ROOM_LEVEL, quadrant, id);
  return planted(ROOM_PLANTINGS[room & 7]!, qx, qy, halfX, halfY, room);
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
  const out = GARDENS.halfSide + GARDENS.gateViewMetres;
  const at = normalize([nearest.centre[0] + nearest.north[0] * out, nearest.centre[1] + nearest.north[1] * out, nearest.centre[2] + nearest.north[2] * out]);
  return { at, facing: [-nearest.north[0], -nearest.north[1], -nearest.north[2]] };
}
