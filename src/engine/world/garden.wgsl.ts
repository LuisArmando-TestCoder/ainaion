/** @central The garden layout of garden.ts written again for the GPU, from the same GARDENS table, so the shaders find the same paths, beds and ponds the CPU does. verify/garden-agreement.ts holds the two to each other. */
import { GARDENS } from './garden-sites.ts';
import { GARDEN_GROUNDS, ROOM_PLANTINGS } from './garden.ts';
import type { PlanetRecipe } from './planet-recipe.ts';

const f = (value: number): string => value.toFixed(4);
const G = GARDENS;
const NOWHERE = -1;
const PLANTING_KINDS = ['lawn', 'pond', 'bed', 'arcs', 'ticks', 'dots'] as const;
const ground = (name: (typeof GARDEN_GROUNDS)[number]): string => `${GARDEN_GROUNDS.indexOf(name)}.0`;
const planting = (name: (typeof PLANTING_KINDS)[number]): string => `${PLANTING_KINDS.indexOf(name)}u`;
const RIM = G.radius - G.hedgeWidth;
const INNER = RIM - G.rimWalk;

export const gardenWgsl = ({ shape, hasGardens }: Pick<PlanetRecipe, 'shape' | 'hasGardens'>): string => `
const GARDEN_OUTSIDE = ${ground('outside')};
const GARDEN_LAWN = ${ground('lawn')};
const GARDEN_PATH = ${ground('path')};
const GARDEN_BED = ${ground('bed')};
const GARDEN_POND = ${ground('pond')};
const GARDEN_LATTICE = ${f(G.latticeMetres)};
const GARDEN_WALL_MARGIN = ${f(G.radius / G.latticeMetres)};
const GARDEN_PLANTINGS = array<u32, ${ROOM_PLANTINGS.length}>(${ROOM_PLANTINGS.map((name) => planting(name)).join(', ')});

struct GardenSite {
  centre: vec3f,
  east: vec3f,
  north: vec3f,
  id: u32,
  stands: bool,
}

fn gardenUnit(h: u32) -> f32 {
  return f32(h & 0xffffu) / 65535.0;
}

fn gardenJitter(unit: f32) -> f32 {
  return 0.5 + (unit - 0.5) * 2.0 * ${f(G.centreJitter)};
}

fn gardenSiteNear(flat: vec3f) -> GardenSite {
  var site: GardenSite;
  site.stands = false;
  let cell = vec3i(floor(flat / GARDEN_LATTICE));
  let place = hash3(cell, SEED + 70u);
  let more = hash3(cell, SEED + 71u);
  site.id = hash3(vec3i(cell.z, 0, 0), hash3(vec3i(cell.y, 0, 0), hash3(vec3i(cell.x, 0, 0), SEED + 72u)));
  if (gardenUnit(more >> 16u) > ${f(hasGardens ? G.share : NOWHERE)}) {
    return site;
  }
  let inCell = (vec3f(cell) + vec3f(gardenJitter(gardenUnit(place)), gardenJitter(gardenUnit(place >> 16u)), gardenJitter(gardenUnit(more)))) * GARDEN_LATTICE;
  let up = normalize(inCell);
  site.centre = up * ${f(shape.radius)};
  let within = site.centre / GARDEN_LATTICE - vec3f(cell);
  if (any(within <= vec3f(GARDEN_WALL_MARGIN)) || any(within >= vec3f(1.0 - GARDEN_WALL_MARGIN))) {
    return site;
  }
  var helper = vec3f(0.0, 1.0, 0.0);
  if (abs(up.y) > 0.9) {
    helper = vec3f(1.0, 0.0, 0.0);
  }
  let east = normalize(cross(helper, up));
  let north = cross(up, east);
  let turn = gardenUnit(site.id) * ${f(Math.PI * 2)};
  site.east = east * cos(turn) + north * sin(turn);
  site.north = north * cos(turn) - east * sin(turn);
  site.stands = true;
  return site;
}

fn gardenSpot(code: f32, species: f32) -> vec2f {
  return vec2f(code, fract(species));
}

fn gardenAligned(id: u32) -> bool {
  return (id & 1u) == 1u;
}

fn gardenRings(id: u32) -> i32 {
  return ${G.ringsFewest} + i32((id >> 1u) % ${G.ringsMost - G.ringsFewest + 1}u);
}

fn gardenSectors(ring: i32, id: u32) -> i32 {
  if (gardenAligned(id)) {
    return (${G.foldsFewest} + i32((id >> 4u) % ${G.foldsMost - G.foldsFewest + 1}u)) * (ring + 1);
  }
  return ${G.sectorsFewest} + ring * ${G.sectorsPerRing} + i32(hash3(vec3i(ring, 1, 0), id) % 3u);
}

fn gardenRingWeight(ring: i32, id: u32) -> f32 {
  return ${f(G.ringNarrowest)} + ${f(G.ringWidens)} * gardenUnit(hash3(vec3i(ring, 3, 0), id));
}

struct GardenSector {
  index: i32,
  along: f32,
  toSpoke: f32,
  halfArc: f32,
}

fn gardenSector(turn: f32, far: f32, ring: i32, id: u32) -> GardenSector {
  let sectors = gardenSectors(ring, id);
  let turned = select(gardenUnit(hash3(vec3i(ring, 2, 0), id)), 0.0, gardenAligned(id));
  let across = fract(turn - turned) * f32(sectors);
  let index = min(i32(floor(across)), sectors - 1);
  let within = across - f32(index);
  let arc = ${f(Math.PI * 2)} / f32(sectors) * far;
  return GardenSector(index, (within - 0.5) * arc, min(within, 1.0 - within) * arc, arc * 0.5);
}

fn gardenOdd(value: f32) -> bool {
  return abs(value - 2.0 * floor(value * 0.5)) > 0.5;
}

fn gardenPlanted(kind: u32, outward: f32, along: f32, room: u32) -> vec2f {
  let species = gardenUnit(room >> 16u);
  if (kind == ${planting('pond')}) {
    return gardenSpot(GARDEN_POND, 0.0);
  }
  if (kind == ${planting('bed')}) {
    return gardenSpot(GARDEN_BED, species);
  }
  if (kind == ${planting('arcs')}) {
    let row = floor(outward / ${f(G.arcRowWidth)});
    if (gardenOdd(row)) {
      return gardenSpot(GARDEN_LAWN, 0.0);
    }
    return gardenSpot(GARDEN_BED, species + row * 0.37);
  }
  if (kind == ${planting('ticks')}) {
    if (gardenOdd(floor(along / ${f(G.tickMetres)}))) {
      return gardenSpot(GARDEN_LAWN, 0.0);
    }
    return gardenSpot(GARDEN_BED, species);
  }
  if (kind == ${planting('dots')}) {
    let cell = vec2f(outward, along) / ${f(G.dotMetres)};
    if (length(fract(cell) - vec2f(0.5)) < ${f(G.dotFill)}) {
      return gardenSpot(GARDEN_BED, species + select(0.0, 0.5, gardenOdd(floor(cell.x) + floor(cell.y))));
    }
  }
  return gardenSpot(GARDEN_LAWN, 0.0);
}

fn gardenGround(at: vec2f, id: u32) -> vec2f {
  let far = length(at);
  if (far > ${f(G.radius)}) {
    return gardenSpot(GARDEN_OUTSIDE, 0.0);
  }
  let turn = atan2(at.y, at.x) / ${f(Math.PI * 2)};
  let rings = gardenRings(id);
  if (far > ${f(RIM)}) {
    if (gardenSector(turn, far, rings - 1, id).toSpoke < ${f(G.gateHalfWidth)}) {
      return gardenSpot(GARDEN_PATH, 0.0);
    }
    if (fract(turn * ${f(G.hedgeDashes)}) < ${f(G.hedgeDashFill)}) {
      return gardenSpot(GARDEN_BED, gardenUnit(id >> 16u));
    }
    return gardenSpot(GARDEN_LAWN, 0.0);
  }
  if (far > ${f(INNER)}) {
    return gardenSpot(GARDEN_PATH, 0.0);
  }
  if (far < ${f(G.pondRadius)}) {
    return gardenSpot(GARDEN_POND, 0.0);
  }
  if (far < ${f(G.plazaRadius)}) {
    return gardenSpot(GARDEN_PATH, 0.0);
  }
  var whole = 0.0;
  for (var ring = 0; ring < min(rings, ${G.ringsMost}); ring++) {
    whole += gardenRingWeight(ring, id);
  }
  var start = ${f(G.plazaRadius)};
  for (var ring = 0; ring < min(rings, ${G.ringsMost}); ring++) {
    let end = start + ${f(INNER - G.plazaRadius)} * gardenRingWeight(ring, id) / whole;
    if (far < end || ring == rings - 1) {
      let lo = start + select(0.0, ${f(G.ringPathHalfWidth)}, ring > 0);
      let hi = end - select(0.0, ${f(G.ringPathHalfWidth)}, ring < rings - 1);
      if (far < lo || far > hi) {
        return gardenSpot(GARDEN_PATH, 0.0);
      }
      let sector = gardenSector(turn, far, ring, id);
      if (sector.toSpoke < ${f(G.spokeHalfWidth)}) {
        return gardenSpot(GARDEN_PATH, 0.0);
      }
      let outward = far - lo;
      if (outward < ${f(G.roomMargin)} || hi - far < ${f(G.roomMargin)} || abs(sector.along) > sector.halfArc - ${f(G.spokeHalfWidth + G.roomMargin)}) {
        return gardenSpot(GARDEN_LAWN, 0.0);
      }
      let repeated = select(sector.index, sector.index % (ring + 1), gardenAligned(id));
      let room = hash3(vec3i(ring, 4, repeated), id);
      return gardenPlanted(GARDEN_PLANTINGS[room & 7u], outward, sector.along, room);
    }
    start = end;
  }
  return gardenSpot(GARDEN_LAWN, 0.0);
}

fn gardenTint(code: f32) -> vec4f {
  if (code == GARDEN_PATH) {
    return vec4f(${G.pathTint.map(f).join(', ')}, ${f(G.pathCovers)});
  }
  if (code == GARDEN_BED) {
    return vec4f(${G.bedSoil.map(f).join(', ')}, ${f(G.soilCovers)});
  }
  if (code == GARDEN_POND) {
    return vec4f(${G.pondTint.map(f).join(', ')}, ${f(G.pondCovers)});
  }
  return vec4f(0.0);
}

fn gardenAt(flat: vec3f) -> vec2f {
  let site = gardenSiteNear(flat);
  if (!site.stands) {
    return gardenSpot(GARDEN_OUTSIDE, 0.0);
  }
  let offset = flat - site.centre;
  return gardenGround(vec2f(dot(offset, site.east), dot(offset, site.north)), site.id);
}

struct PondLook {
  normal: vec3f,
  mirror: f32,
}

fn pondLook(p: vec3f, up: vec3f, east: vec3f, north: vec3f, view: vec3f, seconds: f32) -> PondLook {
  let drift = vec3f(seconds * ${f(G.pondRippleSpeed)});
  let at = p * ${f(1 / G.pondRippleMetres)};
  let slope = vec2f(gradientNoise3(at + drift, SEED + 90u), gradientNoise3(at.zxy - drift, SEED + 91u)) * ${f(G.pondRippleSlope)};
  let normal = normalize(up + east * slope.x + north * slope.y);
  return PondLook(normal, 0.03 + 0.97 * pow(1.0 - clamp(dot(normal, view), 0.0, 1.0), 5.0));
}
`;
