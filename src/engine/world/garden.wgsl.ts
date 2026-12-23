/** @central The garden layout of garden.ts written again for the GPU, from the same GARDENS table, so the shaders find the same paths, beds and ponds the CPU does. verify/garden-agreement.ts holds the two to each other. */
import { GARDEN_GROUNDS, GARDENS, ROOM_PLANTINGS } from './garden.ts';
import { PLANET } from './terrain-params.ts';

const f = (value: number): string => value.toFixed(4);
const G = GARDENS;
const PLANTING_KINDS = ['lawn', 'pond', 'rings', 'rose', 'rows', 'spiral'] as const;
const ground = (name: (typeof GARDEN_GROUNDS)[number]): string => `${GARDEN_GROUNDS.indexOf(name)}.0`;
const planting = (name: (typeof PLANTING_KINDS)[number]): string => `${PLANTING_KINDS.indexOf(name)}u`;
const INNER = G.halfSide - G.hedgeWidth - G.walkWidth;

export const GARDEN_WGSL = `
const GARDEN_OUTSIDE = ${ground('outside')};
const GARDEN_LAWN = ${ground('lawn')};
const GARDEN_PATH = ${ground('path')};
const GARDEN_BED = ${ground('bed')};
const GARDEN_POND = ${ground('pond')};
const GARDEN_LATTICE = ${f(G.latticeMetres)};
const GARDEN_WALL_MARGIN = ${f((G.halfSide * Math.SQRT2) / G.latticeMetres)};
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
  if (gardenUnit(more >> 16u) > ${f(G.share)}) {
    return site;
  }
  let inCell = (vec3f(cell) + vec3f(gardenJitter(gardenUnit(place)), gardenJitter(gardenUnit(place >> 16u)), gardenJitter(gardenUnit(more)))) * GARDEN_LATTICE;
  let up = normalize(inCell);
  site.centre = up * ${f(PLANET.radius)};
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

fn gardenPlanted(kind: u32, q: vec2f, half: vec2f, room: u32) -> vec2f {
  let species = gardenUnit(room >> 16u);
  let far = length(q);
  let reach = far / min(half.x, half.y);
  let angle = atan2(q.y, q.x);
  let petals = f32(2u + ((room >> 8u) & 3u));
  if (kind == ${planting('pond')}) {
    let spread = q / half;
    return gardenSpot(select(GARDEN_LAWN, GARDEN_POND, spread.x * spread.x * spread.x * spread.x + spread.y * spread.y * spread.y * spread.y < ${f(G.pondFill)}), 0.0);
  }
  if (kind == ${planting('rings')}) {
    let ring = floor(far / ${f(G.ringWidth)});
    if (u32(ring) % 3u == 2u) {
      return gardenSpot(GARDEN_LAWN, 0.0);
    }
    return gardenSpot(GARDEN_BED, species + ring * 0.37);
  }
  if (kind == ${planting('rose')}) {
    if (reach < ${f(G.roseHeart)}) {
      return gardenSpot(GARDEN_BED, species + 0.5);
    }
    if (reach < abs(cos(petals * angle)) * ${f(G.roseFill)}) {
      return gardenSpot(GARDEN_BED, species);
    }
    return gardenSpot(GARDEN_LAWN, 0.0);
  }
  if (kind == ${planting('rows')}) {
    let row = floor((q.x + q.y * 0.5) / ${f(G.rowWidth)});
    if (abs(row - 2.0 * floor(row * 0.5)) > 0.5) {
      return gardenSpot(GARDEN_LAWN, 0.0);
    }
    return gardenSpot(GARDEN_BED, species + row * 0.21);
  }
  if (kind == ${planting('spiral')}) {
    if (sin(petals * angle + reach * ${f(G.spiralTurns * Math.PI * 2)}) > 0.0) {
      return gardenSpot(GARDEN_BED, species + floor(reach * 2.0) * 0.5);
    }
  }
  return gardenSpot(GARDEN_LAWN, 0.0);
}

fn gardenGround(at: vec2f, id: u32) -> vec2f {
  let a = abs(at);
  let outer = max(a.x, a.y);
  let inner = min(a.x, a.y);
  let hedge = gardenUnit(id >> 16u);
  if (outer > ${f(G.halfSide)}) {
    return gardenSpot(GARDEN_OUTSIDE, 0.0);
  }
  if (outer > ${f(G.halfSide - G.hedgeWidth)}) {
    if (inner < ${f(G.axisHalfWidth)}) {
      return gardenSpot(GARDEN_PATH, 0.0);
    }
    return gardenSpot(GARDEN_BED, hedge);
  }
  if (outer > ${f(INNER)}) {
    return gardenSpot(GARDEN_PATH, 0.0);
  }
  let fromCentre = length(at);
  if (fromCentre < ${f(G.pondRadius)}) {
    return gardenSpot(GARDEN_POND, 0.0);
  }
  if (fromCentre < ${f(G.plazaRadius)}) {
    if (fromCentre > ${f(G.plazaBedFrom)} && fromCentre < ${f(G.plazaBedTo)} && inner > ${f(G.axisHalfWidth)}) {
      return gardenSpot(GARDEN_BED, hedge + 0.5);
    }
    return gardenSpot(GARDEN_PATH, 0.0);
  }
  if (inner < ${f(G.axisHalfWidth)}) {
    return gardenSpot(GARDEN_PATH, 0.0);
  }
  var quadrant = 0;
  if ((id & 1u) == 0u) {
    quadrant = select(0, 1, at.x < 0.0) + select(0, 2, at.y < 0.0);
  }
  var lo = vec2f(${f(G.axisHalfWidth)});
  var hi = vec2f(${f(INNER)});
  var node = 1;
  for (var level = 0; level < ${G.cuts}; level++) {
    let span = hi - lo;
    let alongY = span.x < span.y;
    let size = select(span.x, span.y, alongY);
    if (size < ${f(2 * G.smallestRoom + 2 * G.pathHalfWidth)}) {
      break;
    }
    let start = select(lo.x, lo.y, alongY);
    let cut = start + size * mix(${f(G.cutFrom)}, ${f(G.cutTo)}, gardenUnit(hash3(vec3i(node, level, quadrant), id)));
    let side = select(a.x, a.y, alongY) - cut;
    if (abs(side) < ${f(G.pathHalfWidth)}) {
      return gardenSpot(GARDEN_PATH, 0.0);
    }
    let mask = select(vec2f(1.0, 0.0), vec2f(0.0, 1.0), alongY);
    if (side < 0.0) {
      hi = mix(hi, vec2f(cut - ${f(G.pathHalfWidth)}), mask);
      node = node * 2;
    } else {
      lo = mix(lo, vec2f(cut + ${f(G.pathHalfWidth)}), mask);
      node = node * 2 + 1;
    }
  }
  let half = (hi - lo) * 0.5;
  let q = a - (lo + hi) * 0.5;
  if (any(abs(q) > half - vec2f(${f(G.roomMargin)}))) {
    return gardenSpot(GARDEN_LAWN, 0.0);
  }
  let room = hash3(vec3i(node, 99, quadrant), id);
  return gardenPlanted(GARDEN_PLANTINGS[room & 7u], q, half, room);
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
