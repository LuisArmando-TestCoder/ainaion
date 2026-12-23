/** @central Scatters and draws the garden's lamp posts and pond lanterns on the GPU. The scatter pass reads the garden plan at each lattice cell: a lawn or bed cell touching a path may hold a lamp post or a bench, one near a pond bank holds a length of fence, a pond cell may hold a floating lantern, and every gate in the hedge gets one torii. The draw pass places each kind's mesh, lifts the lamp posts off to float while the sun is up, and paints them from the ruling palette of the biome the garden lies in. */
import { GARDEN_FURNITURE, GARDEN_OBJECT_KINDS, GARDEN_OBJECTS, GARDEN_OBJECTS_EACH, type GardenObjectKind } from '../../world/garden-objects.ts';
import { GARDENS } from '../../world/garden.ts';
import { GARDEN_WGSL } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassLayout } from '../../world/grass-field.ts';
import { FLOATING_LAMP_WGSL, FLOATING_LAMPS } from '../../world/floating-lamps.ts';
import { PALETTE_BLEND_WGSL } from '../../world/palette-blend.ts';
import { FLORA_BIOMES, type FloraBiome } from '../../world/palettes.ts';
import { BIOME_WGSL } from './biome.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SOLID_ARGS } from '../scattered-pass.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

const f = (value: number): string => value.toFixed(4);
const O = GARDEN_OBJECTS;
const TAU = 2 * Math.PI;
const kind = (name: GardenObjectKind): string => `${GARDEN_OBJECT_KINDS.indexOf(name)}.0`;
const biome = (name: FloraBiome): string => `${FLORA_BIOMES.indexOf(name)}.0`;
const PAINTS = GARDEN_OBJECT_KINDS.reduce((sum, name) => sum + GARDEN_FURNITURE[name].length, 0);
const vec3 = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

const OBJECT_STRUCT = `
struct GardenObject {
  root: vec4f,
  up: vec4f,
  look: vec4f,
}

struct GardenObjectParams {
  patches: array<vec4i, ${GRASS.maxPatches}>,
  reference: vec4f,
}

const LAMP_POST = ${kind('lamp post')};
const POND_LANTERN = ${kind('pond lantern')};
const FENCE = ${kind('fence')};
const GARDEN_GATE = ${kind('garden gate')};
const BENCH = ${kind('bench')};
`;

export function gardenObjectScatterWgsl(seed: number, layout: GrassLayout): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${BIOME_WGSL}
${GARDEN_WGSL}
${SCATTER_HELPERS_WGSL}
${OBJECT_STRUCT}
@group(1) @binding(0) var<uniform> params: GardenObjectParams;
@group(1) @binding(1) var<storage, read_write> objects: array<GardenObject, ${GARDEN_OBJECTS_EACH * GARDEN_OBJECT_KINDS.length}>;
@group(1) @binding(2) var<storage, read_write> drawArgs: array<atomic<u32>, ${SOLID_ARGS * GARDEN_OBJECT_KINDS.length}>;

const PATCH_SIDE: u32 = ${layout.patchSide}u;
const CELL_UV = ${layout.cellUv};
const REACH = ${layout.reachMetres.toFixed(3)};
const MAX_OBJECTS: u32 = ${GARDEN_OBJECTS_EACH}u;
const SALT: u32 = ${layout.layer.salt}u;

const AROUND: u32 = 8u;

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

fn gateAt(direction: vec3f) -> Placed {
  let flat = direction * PLANET_RADIUS;
  let site = gardenSiteNear(flat);
  let offset = flat - site.centre;
  let at = vec2f(dot(offset, site.east), dot(offset, site.north));
  let far = length(at);
  if (!site.stands || abs(far - ${f(GARDENS.radius)}) > ${f(O.gateSearchMetres)}) {
    return Placed(direction, GARDEN_GATE, 0.0, false);
  }
  let sector = gardenSector(atan2(at.y, at.x) / ${f(TAU)}, far, gardenRings(site.id) - 1, site.id);
  if (sector.toSpoke > ${f(GARDENS.gateHalfWidth)}) {
    return Placed(direction, GARDEN_GATE, 0.0, false);
  }
  let swing = select(1.0, -1.0, sector.along < 0.0) * sector.toSpoke / far;
  let outward = (at * cos(swing) + vec2f(-at.y, at.x) * sin(swing)) / far;
  let radial = site.east * outward.x + site.north * outward.y;
  let gate = normalize(site.centre + radial * ${f(GARDENS.radius - O.gateFromRimMetres)});
  let basis = tangentBasis(gate);
  return Placed(gate, GARDEN_GATE, turnOf(vec2f(dot(radial, basis[0]), dot(radial, basis[1]))), true);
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
  if (dot(bank, bank) > 0.0) {
    return Placed(direction, FENCE, turnOf(bank), true);
  }
  let walk = towards(direction, GARDEN_PATH, ${f(O.besidePathMetres)});
  if (dot(walk, walk) == 0.0 || chance > ${f(O.lampShare + O.benchShare)}) {
    return Placed(direction, LAMP_POST, 0.0, false);
  }
  return Placed(direction, select(BENCH, LAMP_POST, chance < ${f(O.lampShare)}), turnOf(walk), true);
}

fn rulingBiome(shares: Biome) -> f32 {
  var ruling = ${biome('meadow')};
  var most = shares.meadow;
  if (shares.sand > most) {
    ruling = ${biome('sand')};
    most = shares.sand;
  }
  if (shares.snow > most) {
    ruling = ${biome('snow')};
    most = shares.snow;
  }
  if (shares.rock > most) {
    ruling = ${biome('rock')};
  }
  return ruling;
}

@compute @workgroup_size(64)
fn scatter(@builtin(global_invocation_id) id: vec3u) {
  let perPatch = PATCH_SIDE * PATCH_SIDE;
  let patchIndex = id.x / perPatch;
  if (patchIndex >= u32(params.reference.w)) {
    return;
  }
  let tile = params.patches[patchIndex];
  let local = id.x % perPatch;
  let face = u32(tile.x);
  let cell = vec2i(tile.y + i32(local % PATCH_SIDE), tile.z + i32(local / PATCH_SIDE));
  let traits = hash3(vec3i(cell, tile.x), SEED + 100u + SALT);
  let direction = faceDirection(face, (f32(cell.x) + 0.5) * CELL_UV - 1.0, (f32(cell.y) + 0.5) * CELL_UV - 1.0);
  if (dominantFace(direction) != face) {
    return;
  }
  var placed = gateAt(direction);
  if (!placed.stands) {
    placed = furnitureAt(direction, unitOf(traits));
  }
  if (!placed.stands) {
    return;
  }
  let root = groundPoint(placed.direction);
  if (distance(root, params.reference.xyz) > REACH || length(root) < SEA_RADIUS + ${f(O.aboveSea)}) {
    return;
  }
  let kind = u32(placed.kind);
  let counter = kind * ${SOLID_ARGS}u + 1u;
  let index = atomicAdd(&drawArgs[counter], 1u);
  if (index >= MAX_OBJECTS) {
    atomicSub(&drawArgs[counter], 1u);
    return;
  }
  objects[kind * MAX_OBJECTS + index] = GardenObject(vec4f(root, placed.kind), vec4f(placed.direction, unitOf(traits >> 16u)), vec4f(rulingBiome(biomeAt(root, placed.direction)), placed.turn, 0.0, 0.0));
}
`;
}

export function gardenObjectDrawWgsl(seed: number, layout: GrassLayout): string {
  const { layer } = layout;
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${SCATTER_HELPERS_WGSL}
${OBJECT_STRUCT}
${PALETTE_BLEND_WGSL}
${FLOATING_LAMP_WGSL}
struct Paint {
  own: vec4f,
  look: vec4f,
}

@group(1) @binding(0) var<storage, read> objects: array<GardenObject, ${GARDEN_OBJECTS_EACH}>;
@group(1) @binding(1) var<storage, read> paints: array<Paint, ${PAINTS}>;

const FADE_START = ${layer.fadeStart.toFixed(2)};
const FADE_END = ${layer.fadeEnd.toFixed(2)};
const GLOW = ${vec3(O.glow)};

struct ObjectIn {
  @location(0) at: vec4f,
  @location(1) normal: vec4f,
}

struct ObjectOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) color: vec3f,
  @location(2) glow: vec3f,
  @location(3) normal: vec3f,
  @location(4) @interpolate(flat) faceted: f32,
}

fn painted(paint: Paint, biome: u32, states: vec4f) -> vec3f {
  let ruling = linearOfOklab(ruledThroughDay(biome, u32(paint.look.x), states)) * paint.look.y;
  return mix(ruling, paint.own.rgb, paint.own.a);
}

@vertex
fn gardenObjectVertex(in: ObjectIn, @builtin(instance_index) instance: u32) -> ObjectOut {
  let object = objects[instance];
  let up = object.up.xyz;
  let own = object.up.w;
  let paint = paints[u32(in.at.w)];
  let biome = u32(object.look.x);
  let states = dayStateShares(frame.sun.xyz, up);
  let basis = tangentBasis(up);
  let color = painted(paint, biome, states);
  var at = in.at.xyz;
  var turn = object.look.y;
  var root = object.root.xyz;
  var upright = up;
  var lit = 1.0 - smoothstep(${f(O.fullGlowBelowSun)}, ${f(O.glowsBelowSun)}, dot(frame.sun.xyz, up));
  if (object.root.w == POND_LANTERN) {
    at.y += ${f(O.floatBobMetres)} * sin(frame.camera.w * ${f(TAU / O.floatBobSeconds)} + own * ${f(TAU)});
  }
  if (object.root.w == LAMP_POST) {
    let pose = floatingLampPose(dot(frame.sun.xyz, up), frame.camera.w, own);
    upright = normalize(up + basis[0] * pose.sway.x + basis[1] * pose.sway.y);
    root += basis[0] * pose.offset.x + up * pose.offset.y + basis[1] * pose.offset.z + (up - upright) * ${f(FLOATING_LAMPS.hangsFromMetres)};
    turn += pose.turn;
    lit = pose.lit;
  }
  let facing = basis[0] * cos(turn) + basis[1] * sin(turn);
  let north = normalize(cross(upright, facing));
  let east = cross(north, upright);
  let grown = 1.0 - smoothstep(FADE_START, FADE_END, distance(object.root.xyz, frame.walker.xyz));
  let world = root + (east * at.x + north * at.z + upright * at.y) * grown;
  var out: ObjectOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  if (grown < 0.02) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.world = world;
  out.normal = east * in.normal.x + north * in.normal.z + upright * in.normal.y;
  out.faceted = paint.look.z;
  out.color = color;
  out.glow = mix(GLOW, GLOW * color * 2.0, ${f(O.glowFollowsPalette)}) * lit * paint.look.w;
  return out;
}

@fragment
fn gardenObjectFragment(in: ObjectOut) -> @location(0) vec4f {
  let facet = normalize(cross(dpdx(in.world), dpdy(in.world)));
  if (dot(in.world, frame.clip.xyz) + frame.clip.w < 0.0) {
    discard;
  }
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - in.world);
  let faced = facet * sign(dot(facet, view) + 1e-5);
  let n = normalize(mix(in.normal + faced * 1e-3, faced, in.faceted));
  let lit = sunLightAt(in.world, sun, frame.sun.w) * clamp(dot(n, sun), 0.0, 1.0) + skyAmbient(n, sun);
  let shine = pow(max(dot(n, normalize(sun + view)), 0.0), ${f(O.shineSharpness)}) * ${f(O.shine)};
  return vec4f(in.color * lit + sunLightAt(in.world, sun, frame.sun.w) * shine + in.glow, 1.0);
}
`;
}
