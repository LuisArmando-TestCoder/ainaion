import { MOTION_WGSL } from './sway-motion.wgsl.ts';
import { GARDEN_WGSL } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassLayout } from '../../world/grass-field.ts';
import { SAND_WGSL } from '../../world/sand.wgsl.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { BIOME_WGSL, BROAD_NORMAL_WGSL } from './biome.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { PASSING_SHADE_WGSL } from './passing-shade.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

export const BLADE_SEGMENTS = 4;
export const BLADE_VERTICES = BLADE_SEGMENTS * 2 + 1;
export const BLADE_CAST_VERTICES = 3;
export const BLADE_FLOATS = 12;

const BLADE_STRUCT = `
struct Blade {
  root: vec4f,
  ground: vec4f,
  look: vec4f,
}

struct GrassParams {
  patches: array<vec4i, ${GRASS.maxPatches}>,
  reference: vec4f,
}
`;

export function grassScatterWgsl(seed: number, layout: GrassLayout): string {
  const { layer } = layout;
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${STANDING_SHADOW_WGSL}
${BIOME_WGSL}
${BROAD_NORMAL_WGSL}
${GARDEN_WGSL}
${SCATTER_HELPERS_WGSL}
${BLADE_STRUCT}
@group(1) @binding(0) var<uniform> params: GrassParams;
@group(1) @binding(1) var<storage, read_write> blades: array<Blade, ${layout.maxBlades}>;
@group(1) @binding(2) var<storage, read_write> drawArgs: array<atomic<u32>, 4>;

const PATCH_SIDE: u32 = ${layout.patchSide}u;
const CELL_UV = ${layout.cellUv};
const REACH = ${layout.reachMetres.toFixed(3)};
const INNER = ${layout.innerMetres.toFixed(3)};
const MAX_BLADES: u32 = ${layout.maxBlades}u;
const SALT: u32 = ${layer.salt}u;
const PROBE = 0.3;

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
  let h = hash3(vec3i(cell, tile.x), SEED + 40u + SALT);
  let s = (f32(cell.x) + unitOf(h)) * CELL_UV - 1.0;
  let t = (f32(cell.y) + unitOf(h >> 16u)) * CELL_UV - 1.0;
  let direction = faceDirection(face, s, t);
  if (dominantFace(direction) != face) {
    return;
  }
  let tended = gardenAt(direction * PLANET_RADIUS).x;
  if (tended != GARDEN_OUTSIDE && tended != GARDEN_LAWN) {
    return;
  }
  let reference = params.reference.xyz;
  let root = groundPoint(direction);
  let away = distance(root, reference);
  if (away > REACH || away < INNER || length(root) - PLANET_RADIUS < SEA_LEVEL + 0.25) {
    return;
  }
  let basis = tangentBasis(direction);
  let across = groundPoint(normalize(root + basis[0] * PROBE)) - groundPoint(normalize(root - basis[0] * PROBE));
  let along = groundPoint(normalize(root + basis[1] * PROBE)) - groundPoint(normalize(root - basis[1] * PROBE));
  var ground = normalize(cross(across, along));
  if (dot(ground, direction) < 0.0) {
    ground = -ground;
  }
  let biome = biomeAt(root, broadNormal(root));
  let traits = hash3(vec3i(cell, tile.x), SEED + 41u + SALT);
  if (unitOf(traits) > smoothstep(0.05, 0.75, biome.meadow) * max(${GRASS.sparsestDetail}, frame.tree.w)) {
    return;
  }
  var shadow = 0.0;
  if (dot(ground, frame.sun.xyz) > -0.1) {
    shadow = standingVisibility(root + direction * 0.3, frame.sun.xyz, SHADOW_STEPS_NEAR);
  }
  let index = atomicAdd(&drawArgs[1], 1u);
  if (index >= MAX_BLADES) {
    atomicSub(&drawArgs[1], 1u);
    return;
  }
  let height = mix(${GRASS.bladeMin}, ${GRASS.bladeMax}, pow(unitOf(traits >> 16u), 1.6)) * mix(0.35, 1.0, smoothstep(0.05, 0.9, biome.meadow)) * ${layer.tallness.toFixed(2)};
  let facing = unitOf(hash3(vec3i(cell, tile.x), SEED + 42u + SALT)) * 2.0 * PI;
  blades[index] = Blade(vec4f(root, height), vec4f(ground, facing), vec4f(meadowColor(root, biome), shadow));
}
`;
}

export function grassDrawWgsl(seed: number, layout: GrassLayout): string {
  const { layer } = layout;
  const clumped = layer.tufts > 1;
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${PASSING_SHADE_WGSL}
${BLADE_STRUCT}
${SAND_WGSL}
${WIND_WGSL}
@group(1) @binding(0) var<storage, read> blades: array<Blade, ${layout.maxBlades}>;

const SEGMENTS = ${BLADE_SEGMENTS}.0;
const BLADE_WIDTH = ${layer.width};
const FADE_START = ${layer.fadeStart.toFixed(2)};
const FADE_END = ${layer.fadeEnd.toFixed(2)};
const GROWS_FROM = ${layer.growsFrom.toFixed(2)};
const GROWN_BY = ${layer.grownBy.toFixed(2)};
const TUFTS = ${layer.tufts.toFixed(1)};
const GROUND_LIGHT = ${layer.groundLight.toFixed(2)};
const GLINT = 0.5;
const GLINT_TILT = 1.6;
const PUSH_RADIUS = 0.75;
const LEAN_REACH = 1.9;
const FLUTTER = 0.22;
const CAMERA_FADE_START = ${layer.cameraFadeStart.toFixed(1)};
const CAMERA_FADE_END = ${layer.cameraFadeEnd.toFixed(1)};

struct BladeOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) ground: vec3f,
  @location(3) look: vec4f,
  @location(4) height: f32,
  @location(5) fade: f32,
  @location(6) card: vec3f,
  @location(7) lean: vec4f,
  @location(8) moved: vec2f,
}

fn tangentPart(v: vec3f, up: vec3f) -> vec3f {
  return v - up * dot(v, up);
}

fn windAt(flow: vec3f, seconds: f32, seed: f32) -> vec3f {
  let speed = length(flow);
  if (speed < 1e-3) {
    return vec3f(0.0);
  }
  let lean = windBend(speed);
  let flutter = FLUTTER * lean * sin(seconds * (5.0 + 9.0 * lean) + seed * 40.0);
  return flow / speed * LEAN_REACH * (lean + flutter);
}

${MOTION_WGSL}
fn gustOf(flow: vec3f) -> f32 {
  let calm = max(frame.windCentre.w, 0.5);
  return clamp((length(flow) - calm) / calm, 0.0, 1.0);
}

fn tuftRise(card: vec3f) -> f32 {
  let lane = (card.x + 0.5) * TUFTS;
  let tuft = floor(lane);
  let chance = fract(sin(tuft * 12.9898 + card.z * 78.233) * 43758.5453);
  let centre = (tuft + 0.5) / TUFTS - 0.5;
  let tall = (0.55 + 0.35 * chance) * (1.0 - 1.8 * centre * centre);
  let rise = card.y / tall;
  let splay = (fract(chance * 7.31) - 0.5) * 0.6 * rise;
  let across = fract(lane) - 0.5 - splay;
  if (rise > 1.0 || abs(across) > 0.46 * (1.0 - rise * rise)) {
    return -1.0;
  }
  return rise;
}

fn pushFromWalker(root: vec3f, up: vec3f) -> vec3f {
  let offset = tangentPart(root - frame.walker.xyz, up);
  let distanceAway = length(offset);
  if (distanceAway < 1e-3 || distance(root, frame.walker.xyz) > 2.0) {
    return vec3f(0.0);
  }
  return offset / distanceAway * 1.1 * (1.0 - smoothstep(0.1, PUSH_RADIUS, distanceAway));
}

fn trampledAt(root: vec3f) -> f32 {
  let cell = sandCellOn(i32(frame.sand.z), normalize(root));
  let edge = max(abs(cell.x - frame.sand.x), abs(cell.y - frame.sand.y));
  if (cell.z != frame.sand.z || edge > f32(SAND_HALF) - 2.0) {
    return 0.0;
  }
  let pressed = -textureSampleLevel(sandBed, sandSampler, cell.xy / f32(SAND_SIZE), 0.0).r;
  return clamp(pressed / ${GRASS.trampleDepth}, 0.0, 1.0);
}

@vertex
fn bladeVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> BladeOut {
  let blade = blades[instance];
  if (castsNowhere(blade.root.xyz)) {
    return BladeOut();
  }
  let press = giantPress(blade.root.xyz);
  let up = normalize(blade.root.xyz);
  let root = blade.root.xyz + up * press;
  let fromWalker = distance(root, frame.centre.xyz);
  let nearWalker = (1.0 - smoothstep(FADE_START, FADE_END, fromWalker))${clumped ? ' * smoothstep(GROWS_FROM, GROWN_BY, fromWalker)' : ''};
  let nearCamera = 1.0 - smoothstep(CAMERA_FADE_START, CAMERA_FADE_END, distance(root, frame.camera.xyz));
  let fade = nearWalker * nearCamera * select(1.0, 0.0, openedAt(root));
  let height = blade.root.w * fade * keptUnderGiant(press)${clumped ? '' : ` * (1.0 - ${GRASS.trampledShare} * trampledAt(root))`};
  let corner = select(vertex, select(vertex, u32(SEGMENTS) * 2u, vertex == 2u), CASTS);
  let level = min(f32(corner / 2u), SEGMENTS) / SEGMENTS;
  let tip = corner == u32(SEGMENTS) * 2u;
  let side = select(select(-0.5, 0.5, (corner & 1u) == 1u), 0.0, tip);
  let east = normalize(cross(select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(up.y) > 0.9), up));
  let north = cross(up, east);
  let flow = tangentPart(windOver(root), up);
  let toCamera = tangentPart(frame.camera.xyz - root, up);
  let facing = ${clumped ? 'normalize(cross(up, toCamera) + east * 1e-4)' : 'east * cos(blade.ground.w) + north * sin(blade.ground.w)'};
  let bend = windAt(flow, frame.camera.w, blade.ground.w)${clumped ? '' : ' + pushFromWalker(root, up)'};
  let shortening = 1.0 / (1.0 + 0.5 * dot(bend, bend));
  let spine = (up * level + bend * level * level) * height * shortening;
  let width = BLADE_WIDTH${clumped ? '' : ' * (1.0 - level * 0.85)'};
  let world = root + spine + facing * side * width;
  let tangent = normalize(up + bend * 2.0 * level);
  let normal = normalize(cross(facing, tangent));
  var out: BladeOut;
  out.clip = clipOf(world);
  if (height < 0.02) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.world = world;
  out.normal = normal;
  out.ground = blade.ground.xyz;
  out.look = vec4f(blade.look.rgb, blade.look.w * passingShade(world, frame.sun.xyz));
  out.height = level;
  out.fade = fade;
  out.card = vec3f(side, level, blade.ground.w);
  out.lean = vec4f(bend, gustOf(flow));
  let bent = windAt(flow, frame.camera.w, blade.ground.w) - windAt(flow, frame.camera.w - frame.walker.w, blade.ground.w);
  out.moved = pixelsMoved(world, bent * level * level * height * shortening);
  return out;
}

@fragment
fn bladeFragment(in: BladeOut, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
  }
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - in.world);
  ${clumped ? `let rise = tuftRise(in.card);
  if (rise < 0.0) {
    discard;
  }` : 'let rise = in.height;'}
  let faceNormal = select(-in.normal, in.normal, front);
  let n = normalize(mix(faceNormal, in.ground, GROUND_LIGHT));
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * in.look.w;
  let base = in.look.rgb;
  let shaded = mix(base * 0.36, base * 0.8 + vec3f(0.05, 0.06, 0.0) * rise, rise);
  let albedo = mix(base * 0.8, shaded, smoothstep(0.0, 0.6, in.fade));
  let wrap = clamp((dot(n, sun) + 0.3) / 1.3, 0.0, 1.0);
  let translucency = pow(clamp(dot(-view, sun), 0.0, 1.0), 4.0) * 0.4 * rise;
  let ambient = skyAmbient(in.ground, sun) * (0.3 + 0.5 * rise);
  let tilted = normalize(in.ground + in.lean.xyz * GLINT_TILT);
  let glint = pow(clamp(dot(tilted, normalize(sun + view)), 0.0, 1.0), 18.0) * GLINT * (0.35 + 1.65 * in.lean.w) * rise * rise;
  let color = albedo * (sunLight * (wrap + translucency + glint) + ambient);
  return vec4f(color, motionMark(in.moved));
}
`;
}
