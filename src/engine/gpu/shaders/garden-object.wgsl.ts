/** @central Scatters and draws the garden's lamp posts and pond lanterns on the GPU. The scatter pass reads the garden plan at each lattice cell: a lawn or bed cell touching a path may hold a lamp post, a pond cell may hold a floating lantern. The draw pass builds each from three boxes and paints them from the ruling palette of the biome the garden lies in. */
import { GARDEN_OBJECT_KINDS, GARDEN_OBJECTS } from '../../world/garden-objects.ts';
import { GARDEN_WGSL } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassLayout } from '../../world/grass-field.ts';
import { PALETTE_BLEND_WGSL } from '../../world/palette-blend.ts';
import { ROLE_NAMES } from '../../world/palette-harmony.ts';
import { FLORA_BIOMES, type FloraBiome } from '../../world/palettes.ts';
import { BIOME_WGSL } from './biome.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

const f = (value: number): string => value.toFixed(4);
const O = GARDEN_OBJECTS;
const TAU = 2 * Math.PI;
const kind = (name: (typeof GARDEN_OBJECT_KINDS)[number]): string => `${GARDEN_OBJECT_KINDS.indexOf(name)}.0`;
const biome = (name: FloraBiome): string => `${FLORA_BIOMES.indexOf(name)}.0`;
const role = (name: (typeof ROLE_NAMES)[number]): string => `${ROLE_NAMES.indexOf(name)}u`;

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
@group(1) @binding(1) var<storage, read_write> objects: array<GardenObject, ${layout.maxBlades}>;
@group(1) @binding(2) var<storage, read_write> drawArgs: array<atomic<u32>, 4>;

const PATCH_SIDE: u32 = ${layout.patchSide}u;
const CELL_UV = ${layout.cellUv};
const REACH = ${layout.reachMetres.toFixed(3)};
const MAX_OBJECTS: u32 = ${layout.maxBlades}u;
const SALT: u32 = ${layout.layer.salt}u;

fn groundCodeAt(direction: vec3f) -> f32 {
  return gardenAt(normalize(direction) * PLANET_RADIUS).x;
}

fn besideAPath(direction: vec3f) -> bool {
  let basis = tangentBasis(direction);
  let reach = ${f(O.lampBesidePathMetres)} / PLANET_RADIUS;
  return groundCodeAt(direction + basis[0] * reach) == GARDEN_PATH || groundCodeAt(direction - basis[0] * reach) == GARDEN_PATH || groundCodeAt(direction + basis[1] * reach) == GARDEN_PATH || groundCodeAt(direction - basis[1] * reach) == GARDEN_PATH;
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
  let code = groundCodeAt(direction);
  var kind = LAMP_POST;
  if (code == GARDEN_POND) {
    if (unitOf(traits) > ${f(O.lanternShare)}) {
      return;
    }
    kind = POND_LANTERN;
  } else if (code == GARDEN_LAWN || code == GARDEN_BED) {
    if (unitOf(traits) > ${f(O.lampShare)} || !besideAPath(direction)) {
      return;
    }
  } else {
    return;
  }
  let root = groundPoint(direction);
  if (distance(root, params.reference.xyz) > REACH || length(root) < SEA_RADIUS + ${f(O.aboveSea)}) {
    return;
  }
  let index = atomicAdd(&drawArgs[1], 1u);
  if (index >= MAX_OBJECTS) {
    atomicSub(&drawArgs[1], 1u);
    return;
  }
  objects[index] = GardenObject(vec4f(root, kind), vec4f(direction, unitOf(traits >> 16u)), vec4f(rulingBiome(biomeAt(root, direction)), 0.0, 0.0, 0.0));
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
@group(1) @binding(0) var<storage, read> objects: array<GardenObject, ${layout.maxBlades}>;

const FADE_START = ${layer.fadeStart.toFixed(2)};
const FADE_END = ${layer.fadeEnd.toFixed(2)};
const QUAD = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
const GLOW = vec3f(${O.glow.map(f).join(', ')});
const POLE = 0u;
const LIGHT = 1u;
const CAP = 2u;

struct Box {
  half: vec3f,
  middle: f32,
}

struct ObjectOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) color: vec3f,
  @location(2) glow: vec3f,
}

fn lampBox(part: u32) -> Box {
  if (part == POLE) {
    return Box(vec3f(${f(O.poleHalfWidth)}, ${f(O.poleHeight / 2)}, ${f(O.poleHalfWidth)}), ${f(O.poleHeight / 2)});
  }
  if (part == LIGHT) {
    return Box(vec3f(${f(O.lampHalfWidth)}, ${f(O.lampHeight / 2)}, ${f(O.lampHalfWidth)}), ${f(O.poleHeight + O.lampHeight / 2)});
  }
  return Box(vec3f(${f(O.capHalfWidth)}, ${f(O.capHeight / 2)}, ${f(O.capHalfWidth)}), ${f(O.poleHeight + O.lampHeight + O.capHeight / 2)});
}

fn floatingBox(part: u32, own: f32) -> Box {
  if (part != LIGHT) {
    return Box(vec3f(0.0), 0.0);
  }
  let bob = ${f(O.floatBobMetres)} * sin(frame.camera.w * ${f(TAU / O.floatBobSeconds)} + own * ${f(TAU)});
  return Box(vec3f(${f(O.floatHalfWidth)}, ${f(O.floatHeight / 2)}, ${f(O.floatHalfWidth)}), ${f(O.floatHeight / 2)} + bob);
}

fn cubeCorner(face: u32, corner: vec2f) -> vec3f {
  let facing = select(-1.0, 1.0, face % 2u == 1u);
  let axis = face / 2u;
  if (axis == 0u) {
    return vec3f(facing, corner.x, corner.y);
  }
  if (axis == 1u) {
    return vec3f(corner.x, facing, corner.y);
  }
  return vec3f(corner.x, corner.y, facing);
}

@vertex
fn gardenObjectVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> ObjectOut {
  let object = objects[instance];
  let up = object.up.xyz;
  let own = object.up.w;
  let part = vertex / 36u;
  let within = vertex % 36u;
  let floating = object.root.w == POND_LANTERN;
  var box = lampBox(part);
  if (floating) {
    box = floatingBox(part, own);
  }
  let basis = tangentBasis(up);
  let turn = own * ${f(TAU)};
  let east = basis[0] * cos(turn) + basis[1] * sin(turn);
  let north = cross(up, east);
  let corner = cubeCorner(within / 6u, QUAD[within % 6u]) * box.half;
  let grown = 1.0 - smoothstep(FADE_START, FADE_END, distance(object.root.xyz, frame.walker.xyz));
  let world = object.root.xyz + (east * corner.x + north * corner.z + up * (corner.y + box.middle)) * grown;
  let biome = u32(object.look.x);
  let states = dayStateShares(frame.sun.xyz, up);
  let night = 1.0 - smoothstep(${f(O.fullGlowBelowSun)}, ${f(O.glowsBelowSun)}, dot(frame.sun.xyz, up));
  var out: ObjectOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  if (grown < 0.02 || box.half.x == 0.0) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.world = world;
  out.glow = vec3f(0.0);
  if (part == POLE) {
    out.color = linearOfOklab(ruledThroughDay(biome, ${role('dark')}, states)) * ${f(O.poleShade)};
  } else if (part == CAP) {
    out.color = linearOfOklab(ruledThroughDay(biome, ${role('accent')}, states));
  } else {
    let paper = linearOfOklab(ruledThroughDay(biome, ${role('light')}, states));
    out.color = paper;
    out.glow = mix(GLOW, GLOW * paper * 2.0, ${f(O.glowFollowsPalette)}) * night;
  }
  return out;
}

@fragment
fn gardenObjectFragment(in: ObjectOut) -> @location(0) vec4f {
  if (dot(in.world, frame.clip.xyz) + frame.clip.w < 0.0) {
    discard;
  }
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - in.world);
  let facet = normalize(cross(dpdx(in.world), dpdy(in.world)));
  let n = facet * sign(dot(facet, view) + 1e-5);
  let lit = sunLightAt(in.world, sun, frame.sun.w) * clamp(dot(n, sun), 0.0, 1.0) + skyAmbient(n, sun);
  return vec4f(in.color * lit + in.glow, 1.0);
}
`;
}
