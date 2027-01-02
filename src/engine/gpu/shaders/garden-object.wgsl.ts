/** @central Scatters the garden's furniture on the GPU. It reads the garden plan at each lattice cell: a lawn or bed cell touching a path may hold a lamp post, with its lantern; a bench stands where the list of `gardenBenchesOn` has one; one near a pond bank holds a length of fence, a pond cell may hold a floating lantern, and every gate in the hedge gets one torii. The great temple is lit by the same lamp posts: a cell that holds one of its places gets a post there, at the height of the platform it stands on. The drowned street puts its posts in the lake the same way. */
import { BENCH_FLOATS, benchNumbers, benchRows, gardenBenchesOn } from '../../world/garden-benches.ts';
import type { Vec3 } from '../../math/vec3.ts';
import { drownedStreetWgsl, streetPostsOn } from '../../world/drowned-street.ts';
import { GARDEN_FURNITURE, GARDEN_OBJECTS, type GardenObjectKind, metresFromPillar } from '../../world/garden-objects.ts';
import { GARDENS } from '../../world/garden-sites.ts';
import { gardenWgsl } from '../../world/garden.wgsl.ts';
import { dominantFace } from '../../world/cube-sphere.ts';
import { cellOf, type GrassLayout, projectOntoFace } from '../../world/grass-field.ts';
import type { Planet } from '../../world/planet.ts';
import { lampsOf, templeOn } from '../../world/temple.ts';
import { TORII } from '../../world/torii.ts';
import { biomeWgsl } from './biome.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { solidScatterWgsl } from './solid-scatter.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

const f = (value: number): string => value.toFixed(4);
const O = GARDEN_OBJECTS;
const TAU = 2 * Math.PI;
const order = Object.keys(GARDEN_FURNITURE);
const kind = (name: GardenObjectKind): number => order.indexOf(name);

const KINDS = `
const LAMP_POST = ${kind('lamp post')}.0;
const POND_LANTERN = ${kind('pond lantern')}.0;
const FENCE = ${kind('fence')}.0;
const GARDEN_GATE = ${kind('garden gate')}.0;
const BENCH = ${kind('bench')}u;
const LANTERN = ${kind('lantern')}u;
`;

function cellUnder(up: Vec3, layout: GrassLayout): readonly number[] {
  const face = dominantFace(up);
  const { s, t } = projectOntoFace(face, up)!;
  return [cellOf(s, layout), cellOf(t, layout), face];
}

function templeLamps(planet: Planet, layout: GrassLayout): string {
  const temple = templeOn(planet);
  const lamps = temple ? lampsOf(temple).map(({ foot, up }) => ({ cell: cellUnder(up, layout), foot })) : [];
  const count = Math.max(1, lamps.length);
  const cells = lamps.length ? lamps.map(({ cell }) => `vec3i(${cell.join(', ')})`) : ['vec3i(-1)'];
  const feet = lamps.length ? lamps.map(({ foot }) => `vec3f(${foot.map((value) => value.toFixed(4)).join(', ')})`) : ['vec3f(0.0)'];
  const middle = temple?.up ?? [0, 0, 0];
  return `
const TEMPLE_UP = vec3f(${middle.map((value) => value.toFixed(6)).join(', ')});
const LAMP_CELLS = array<vec3i, ${count}>(${cells.join(', ')});
const LAMP_FEET = array<vec3f, ${count}>(${feet.join(', ')});

fn templeLampAt(site: SolidCell) -> vec4f {
  if (dot(site.direction, TEMPLE_UP) < 0.8) {
    return vec4f(0.0);
  }
  for (var lamp = 0; lamp < ${count}; lamp++) {
    if (all(site.cell == LAMP_CELLS[lamp])) {
      return vec4f(LAMP_FEET[lamp], 1.0);
    }
  }
  return vec4f(0.0);
}
`;
}

export function gardenObjectScatterWgsl(planet: Planet, layout: GrassLayout): string {
  const rows = benchRows(gardenBenchesOn(planet).all).length / BENCH_FLOATS;
  return `
${commonWgsl(planet)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(planet)}
${biomeWgsl(planet)}
${gardenWgsl(planet.recipe)}
${SCATTER_HELPERS_WGSL}
${solidScatterWgsl(layout, GARDEN_FURNITURE, O.aboveSea)}
${KINDS}
${templeLamps(planet, layout)}
${drownedStreetWgsl(streetPostsOn(planet), (direction) => cellUnder(direction, layout))}
const AROUND: u32 = 8u;

struct LaidBench {
  cell: vec3f,
  turn: f32,
  foot: vec4f,
}

@group(1) @binding(3) var<uniform> benches: array<LaidBench, ${rows}>;
const BENCHES: u32 = ${rows}u;

fn isAhead(one: vec3i, other: vec3i) -> bool {
  if (one.x != other.x) {
    return one.x < other.x;
  }
  return select(one.z < other.z, one.y < other.y, one.y != other.y);
}

fn emitBench(site: SolidCell) -> bool {
  let number = site.traits & 0xffffu;
  if (number < ${benchNumbers.from}u || number > ${benchNumbers.to}u) {
    return false;
  }
  var low = 0u;
  var high = BENCHES;
  while (low < high) {
    let middle = (low + high) / 2u;
    if (isAhead(vec3i(benches[middle].cell), site.cell)) {
      low = middle + 1u;
    } else {
      high = middle;
    }
  }
  if (low == BENCHES || any(vec3i(benches[low].cell) != site.cell)) {
    return false;
  }
  let bench = benches[low];
  let up = normalize(bench.foot.xyz);
  if (distance(bench.foot.xyz, params.reference.xyz) <= REACH) {
    emit(BENCH, bench.foot.xyz, up, unitOf(site.traits >> 16u), rulingBiome(biomeAt(bench.foot.xyz, up)), bench.turn, 1.0);
  }
  return true;
}

fn groundCodeAt(direction: vec3f) -> f32 {
  return gardenAt(normalize(direction) * PLANET_RADIUS).x;
}

fn towards(direction: vec3f, code: f32, metres: f32) -> vec2f {
  let basis = tangentBasis(direction);
  var sum = vec2f(0.0);
  for (var i = 0u; i < AROUND; i++) {
    let angle = f32(i) * ${f(TAU / 8)};
    let step = vec2f(cos(angle), sin(angle));
    if (groundCodeAt(direction + (basis[0] * step.x + basis[1] * step.y) * (metres / PLANET_RADIUS)) == code) {
      sum += step;
    }
  }
  return sum;
}

struct Placed {
  direction: vec3f,
  kind: f32,
  turn: f32,
  stands: bool,
}

fn turnOf(facing: vec2f) -> f32 {
  return atan2(facing.y, facing.x);
}

struct Gate {
  direction: vec3f,
  radial: vec3f,
  toSpoke: f32,
  isNear: bool,
}

fn gateNear(direction: vec3f) -> Gate {
  let flat = direction * PLANET_RADIUS;
  let site = gardenSiteNear(flat);
  let offset = flat - site.centre;
  let at = vec2f(dot(offset, site.east), dot(offset, site.north));
  let far = length(at);
  if (!site.stands || abs(far - ${f(GARDENS.radius)}) > ${f(O.gateSearchMetres)}) {
    return Gate(direction, direction, 0.0, false);
  }
  let sector = gardenSector(atan2(at.y, at.x) / ${f(TAU)}, far, gardenRings(site.id) - 1, site.id);
  let swing = select(1.0, -1.0, sector.along < 0.0) * sector.toSpoke / far;
  let outward = (at * cos(swing) + vec2f(-at.y, at.x) * sin(swing)) / far;
  let radial = site.east * outward.x + site.north * outward.y;
  return Gate(normalize(site.centre + radial * ${f(GARDENS.radius - O.gateFromRimMetres)}), radial, sector.toSpoke, true);
}

fn gateOfCell(gate: Gate) -> Placed {
  let basis = tangentBasis(gate.direction);
  return Placed(gate.direction, GARDEN_GATE, turnOf(vec2f(dot(gate.radial, basis[0]), dot(gate.radial, basis[1]))), true);
}

fn pillarMetres(gate: Gate, direction: vec3f) -> f32 {
  let away = (direction - gate.direction) * PLANET_RADIUS;
  let aside = cross(gate.direction, gate.radial) * ${f(TORII.footApart)};
  return min(length(away - aside), length(away + aside));
}

fn pillarRoom(kind: f32) -> f32 {
  if (kind == FENCE) {
    return ${f(metresFromPillar('fence'))};
  }
  return ${f(metresFromPillar('lamp post'))};
}

fn furnitureAt(direction: vec3f, chance: f32) -> Placed {
  let code = groundCodeAt(direction);
  if (code == GARDEN_POND) {
    return Placed(direction, POND_LANTERN, 0.0, chance < ${f(O.lanternShare)});
  }
  if (code != GARDEN_LAWN && code != GARDEN_BED) {
    return Placed(direction, LAMP_POST, 0.0, false);
  }
  let bank = towards(direction, GARDEN_POND, ${f(O.fenceFromBankMetres)});
  if (dot(bank, bank) > ${f(O.leansNowhere)}) {
    return Placed(direction, FENCE, turnOf(bank), true);
  }
  let walk = towards(direction, GARDEN_PATH, ${f(O.besidePathMetres)});
  if (dot(walk, walk) <= ${f(O.leansNowhere)} || chance >= ${f(O.lampShare)}) {
    return Placed(direction, LAMP_POST, 0.0, false);
  }
  return Placed(direction, LAMP_POST, turnOf(walk), true);
}

@compute @workgroup_size(64)
fn scatter(@builtin(global_invocation_id) id: vec3u) {
  let site = solidCell(id.x);
  if (!site.stands) {
    return;
  }
  emitStreetLamp(site);
  if (emitBench(site)) {
    return;
  }
  let traits = site.traits;
  let direction = site.direction;
  let lamp = templeLampAt(site);
  if (lamp.w > 0.0 && !outOfReach(lamp.xyz)) {
    let up = normalize(lamp.xyz);
    let own = unitOf(traits >> 16u);
    let ruler = rulingBiome(biomeAt(lamp.xyz, up));
    emit(u32(LAMP_POST), lamp.xyz, up, own, ruler, 0.0, 1.0);
    emit(LANTERN, lamp.xyz, up, own, ruler, 0.0, 1.0);
    return;
  }
  let gate = gateNear(direction);
  let holdsGate = gate.isNear && isInCell(site.cell, gate.direction);
  if (gate.isNear && !holdsGate && gate.toSpoke <= ${f(GARDENS.gateHalfWidth)}) {
    return;
  }
  var placed = gateOfCell(gate);
  if (!holdsGate) {
    placed = furnitureAt(direction, unitOf(traits));
  }
  if (!placed.stands || (!holdsGate && gate.isNear && pillarMetres(gate, direction) < pillarRoom(placed.kind))) {
    return;
  }
  let root = groundPoint(placed.direction);
  if (outOfReach(root)) {
    return;
  }
  let own = unitOf(traits >> 16u);
  let ruler = rulingBiome(biomeAt(root, placed.direction));
  emit(u32(placed.kind), root, placed.direction, own, ruler, placed.turn, 1.0);
  if (placed.kind == LAMP_POST) {
    emit(LANTERN, root, placed.direction, own, ruler, placed.turn, 1.0);
  }
}
`;
}
