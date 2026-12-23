/** @central Scatters and draws the garden's lamp posts and pond lanterns on the GPU. The scatter pass reads the garden plan at each lattice cell: a lawn or bed cell touching a path may hold a lamp post or a bench, one near a pond bank holds a length of fence, a pond cell may hold a floating lantern, and every gate in the hedge gets one flower arch. The draw pass builds each from the boxes its kind lists, folds lamp posts into flying birds while the sun is up, and paints them from the ruling palette of the biome the garden lies in. */
import { GARDEN_FURNITURE, GARDEN_OBJECT_KINDS, GARDEN_OBJECT_PARTS, GARDEN_OBJECTS, type GardenObjectKind, type GardenObjectPart } from '../../world/garden-objects.ts';
import { GARDENS } from '../../world/garden.ts';
import { GARDEN_WGSL } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassLayout } from '../../world/grass-field.ts';
import { BIRD_PIVOT_HEIGHT, LAMP_BIRD_PARTS, LAMP_BIRD_WGSL, LAMP_BIRDS, type BirdPart } from '../../world/lamp-birds.ts';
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
const kind = (name: GardenObjectKind): string => `${GARDEN_OBJECT_KINDS.indexOf(name)}.0`;
const biome = (name: FloraBiome): string => `${FLORA_BIOMES.indexOf(name)}.0`;
const PARTS: readonly GardenObjectPart[] = GARDEN_OBJECT_KINDS.flatMap((name) => GARDEN_FURNITURE[name]);
const perPart = (type: string, value: (part: GardenObjectPart) => string): string => `array<${type}, ${PARTS.length}>(${PARTS.map(value).join(', ')})`;
const perBirdPart = (type: string, value: (part: BirdPart) => string): string => `array<${type}, ${LAMP_BIRD_PARTS.length}>(${LAMP_BIRD_PARTS.map(value).join(', ')})`;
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
const FLOWER_ARCH = ${kind('flower arch')};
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
@group(1) @binding(1) var<storage, read_write> objects: array<GardenObject, ${layout.maxBlades}>;
@group(1) @binding(2) var<storage, read_write> drawArgs: array<atomic<u32>, 4>;

const PATCH_SIDE: u32 = ${layout.patchSide}u;
const CELL_UV = ${layout.cellUv};
const REACH = ${layout.reachMetres.toFixed(3)};
const MAX_OBJECTS: u32 = ${layout.maxBlades}u;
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

fn archAtGate(direction: vec3f) -> Placed {
  let flat = direction * PLANET_RADIUS;
  let site = gardenSiteNear(flat);
  let offset = flat - site.centre;
  let at = vec2f(dot(offset, site.east), dot(offset, site.north));
  let far = length(at);
  if (!site.stands || abs(far - ${f(GARDENS.radius)}) > ${f(O.archSearchMetres)}) {
    return Placed(direction, FLOWER_ARCH, 0.0, false);
  }
  let sector = gardenSector(atan2(at.y, at.x) / ${f(TAU)}, far, gardenRings(site.id) - 1, site.id);
  if (sector.toSpoke > ${f(GARDENS.gateHalfWidth)}) {
    return Placed(direction, FLOWER_ARCH, 0.0, false);
  }
  let swing = select(1.0, -1.0, sector.along < 0.0) * sector.toSpoke / far;
  let outward = (at * cos(swing) + vec2f(-at.y, at.x) * sin(swing)) / far;
  let radial = site.east * outward.x + site.north * outward.y;
  let gate = normalize(site.centre + radial * ${f(GARDENS.radius - O.archFromRimMetres)});
  let basis = tangentBasis(gate);
  return Placed(gate, FLOWER_ARCH, turnOf(vec2f(dot(radial, basis[0]), dot(radial, basis[1]))), true);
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
  var placed = archAtGate(direction);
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
  let index = atomicAdd(&drawArgs[1], 1u);
  if (index >= MAX_OBJECTS) {
    atomicSub(&drawArgs[1], 1u);
    return;
  }
  objects[index] = GardenObject(vec4f(root, placed.kind), vec4f(placed.direction, unitOf(traits >> 16u)), vec4f(rulingBiome(biomeAt(root, placed.direction)), placed.turn, 0.0, 0.0));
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
${LAMP_BIRD_WGSL}
@group(1) @binding(0) var<storage, read> objects: array<GardenObject, ${layout.maxBlades}>;

const FADE_START = ${layer.fadeStart.toFixed(2)};
const FADE_END = ${layer.fadeEnd.toFixed(2)};
const QUAD = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
const GLOW = vec3f(${O.glow.map(f).join(', ')});
const PARTS_EACH: u32 = ${GARDEN_OBJECT_PARTS}u;
const PART_HALF = ${perPart('vec3f', (part) => vec3(part.half))};
const PART_MIDDLE = ${perPart('vec3f', (part) => vec3(part.middle))};
const PART_ROLE = ${perPart('u32', (part) => `${ROLE_NAMES.indexOf(part.role)}u`)};
const PART_SHADE = ${perPart('f32', (part) => f(part.shade))};
const PART_GLOWS = ${perPart('f32', (part) => (part.glows ? '1.0' : '0.0'))};

const BIRD_HALF = ${perBirdPart('vec3f', (part) => vec3(part.half))};
const BIRD_MIDDLE = ${perBirdPart('vec3f', (part) => vec3(part.middle))};
const BIRD_NARROWS = ${perBirdPart('vec4f', (part) => `vec4f(${[...part.narrowsTowards, part.narrowsTo].map(f).join(', ')})`)};
const BIRD_FLAPS = ${perBirdPart('f32', (part) => f(part.flaps))};
const BIRD_PIVOT = vec3f(0.0, ${f(BIRD_PIVOT_HEIGHT)}, 0.0);

struct ObjectOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) color: vec3f,
  @location(2) glow: vec3f,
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

fn flapOf(own: f32) -> f32 {
  let seconds = frame.camera.w;
  let gliding = smoothstep(-0.2, 0.5, sin(seconds * ${f(TAU / LAMP_BIRDS.glideSeconds)} + own * ${f(TAU)}));
  let strength = mix(1.0, ${f(LAMP_BIRDS.glideFlapShare)}, gliding);
  return ${f(LAMP_BIRDS.flapRadians)} * strength * sin(seconds * ${f(TAU * LAMP_BIRDS.flapHertz)} + own * 40.0);
}

fn rolled(point: vec3f, angle: f32) -> vec3f {
  return vec3f(point.x, point.y * cos(angle) + point.z * sin(angle), point.z * cos(angle) - point.y * sin(angle));
}

fn lampOrBird(cube: vec3f, part: u32, pose: LampBirdPose, own: f32) -> vec3f {
  let half = mix(PART_HALF[part], BIRD_HALF[part], pose.fold);
  let middle = mix(PART_MIDDLE[part] - BIRD_PIVOT, BIRD_MIDDLE[part], pose.fold);
  let narrows = BIRD_NARROWS[part];
  let outward = 0.5 + 0.5 * dot(cube, narrows.xyz);
  let slim = mix(1.0, mix(1.0, narrows.w, outward), pose.fold);
  let corner = cube * half * mix(vec3f(slim), vec3f(1.0), abs(narrows.xyz)) + middle;
  let flapped = rolled(corner, BIRD_FLAPS[part] * flapOf(own) * pose.fold);
  return BIRD_PIVOT + rolled(flapped, -pose.way * ${f(LAMP_BIRDS.bankRadians)} * pose.flight);
}

@vertex
fn gardenObjectVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> ObjectOut {
  let object = objects[instance];
  let up = object.up.xyz;
  let own = object.up.w;
  let part = u32(object.root.w) * PARTS_EACH + vertex / 36u;
  let within = vertex % 36u;
  let cube = cubeCorner(within / 6u, QUAD[within % 6u]);
  let half = PART_HALF[part];
  var middle = PART_MIDDLE[part];
  if (object.root.w == POND_LANTERN) {
    middle.y += ${f(O.floatBobMetres)} * sin(frame.camera.w * ${f(TAU / O.floatBobSeconds)} + own * ${f(TAU)});
  }
  let basis = tangentBasis(up);
  var corner = cube * half + middle;
  var turn = object.look.y;
  var root = object.root.xyz;
  var lampLit = 1.0 - smoothstep(${f(O.fullGlowBelowSun)}, ${f(O.glowsBelowSun)}, dot(frame.sun.xyz, up));
  if (object.root.w == LAMP_POST) {
    let pose = lampBirdPose(frame.sun.xyz, up, turn, own);
    corner = lampOrBird(cube, part, pose, own);
    turn = pose.yaw;
    root += basis[0] * pose.offset.x + up * pose.offset.y + basis[1] * pose.offset.z;
    lampLit = 1.0 - pose.fold;
  }
  let east = basis[0] * cos(turn) + basis[1] * sin(turn);
  let north = cross(up, east);
  let grown = 1.0 - smoothstep(FADE_START, FADE_END, distance(object.root.xyz, frame.walker.xyz));
  let world = root + (east * corner.x + north * corner.z + up * corner.y) * grown;
  let biome = u32(object.look.x);
  let states = dayStateShares(frame.sun.xyz, up);
  var out: ObjectOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  if (grown < 0.02 || half.x == 0.0) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.world = world;
  let paint = linearOfOklab(ruledThroughDay(biome, PART_ROLE[part], states)) * PART_SHADE[part];
  out.color = paint;
  out.glow = mix(GLOW, GLOW * paint * 2.0, ${f(O.glowFollowsPalette)}) * lampLit * PART_GLOWS[part];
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
