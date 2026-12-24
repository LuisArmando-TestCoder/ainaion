import { GARDEN_WGSL } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassDress, type GrassLayout } from '../../world/grass-field.ts';
import { SAND_GRASS, SAND_GRASS_WGSL } from '../../world/sand-grass.ts';
import { SAND_WGSL } from '../../world/sand.wgsl.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { biomeWgsl, BROAD_NORMAL_WGSL } from './biome.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { PASSING_SHADE_WGSL } from './passing-shade.wgsl.ts';
import { GROUND_MAP_WGSL } from './ground-map.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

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

export const DUNE_GRASS_LOOK = {
  root: [0.13, 0.045, 0.028],
  stem: [0.46, 0.15, 0.065],
  rust: [0.56, 0.12, 0.05],
  amber: [0.62, 0.3, 0.12],
  tip: [0.95, 0.56, 0.26],
  tipFrom: 0.55,
  droops: 0.55,
  headed: 0.45,
  headWide: 1.5,
  flare: 5,
  flareTight: 5,
  flareColour: [1, 0.5, 0.2],
  flareSunAbove: 0.55,
  ground: [0.4, 0.17, 0.09],
  groundNear: 0.6,
  groundFar: 0.85,
} as const;

interface Dress {
  readonly skips: string;
  readonly share: string;
  readonly height: string;
  readonly colour: string;
  readonly droop: string;
  readonly width: string;
  readonly shaded: string;
  readonly backlight: string;
}

const L = DUNE_GRASS_LOOK;
const DRESSES: Readonly<Record<GrassDress, Dress>> = {
  meadow: {
    skips: 'false',
    share: 'smoothstep(0.05, 0.75, biome.meadow)',
    height: `mix(${GRASS.bladeMin}, ${GRASS.bladeMax}, pow(max(tallness, 0.0), 1.6)) * mix(0.35, 1.0, smoothstep(0.05, 0.9, biome.meadow))`,
    colour: 'meadowColor(root, biome)',
    droop: 'vec3f(0.0)',
    width: '1.0 - level * 0.85',
    shaded: 'mix(base * 0.36, base * 0.8 + vec3f(0.05, 0.06, 0.0) * rise, rise)',
    backlight: 'pow(clamp(dot(-view, sun), 0.0, 1.0), 4.0) * 0.4 * rise * vec3f(1.0)',
  },
  dune: {
    skips: 'gathered < 0.02',
    share: `gathered * smoothstep(${f(SAND_GRASS.sandFrom)}, ${f(SAND_GRASS.sandFull)}, biome.sand) * smoothstep(0.05, 0.5, mapped.y)`,
    height: `mix(${f(SAND_GRASS.shortest)}, ${f(SAND_GRASS.tallest)}, tallness) * mix(${f(SAND_GRASS.lowAtEdge)}, 1.0, gathered * smoothstep(0.6, 2.4, mapped.x)) * (0.8 + 0.4 * gradientNoise3(root * ${f(1 / SAND_GRASS.tallMetres)}, SEED + 243u))`,
    colour: `mix(${vec3(L.rust)}, ${vec3(L.amber)}, smoothstep(-0.35, 0.35, gradientNoise3(root * 0.16, SEED + 245u) + 0.5 * (unitOf(traits) - 0.5)))`,
    droop: `(east * cos(blade.ground.w * 7.0) + north * sin(blade.ground.w * 7.0)) * ${f(L.droops)}`,
    width: `(1.0 - level * 0.7) * select(1.0, ${f(L.headWide)} * 2.0, level > 0.7 && fract(blade.ground.w * 13.7) < ${f(L.headed)})`,
    shaded: `mix(mix(${vec3(L.root)}, base, smoothstep(0.0, 0.6, rise)), ${vec3(L.tip)}, smoothstep(${f(L.tipFrom)}, 1.0, rise))`,
    backlight: `(pow(clamp(dot(-view, sun), 0.0, 1.0), ${f(L.flareTight)}) * ${f(L.flare)} * (1.0 - smoothstep(0.1, ${f(L.flareSunAbove)}, dot(in.ground, sun))) + 0.25) * rise * rise * ${vec3(L.flareColour)}`,
  },
};

const dressOf = ({ layer }: GrassLayout): Dress => DRESSES[layer.dress ?? 'meadow'];

export function grassScatterWgsl(seed: number, layout: GrassLayout): string {
  const { layer } = layout;
  const dress = dressOf(layout);
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${STANDING_SHADOW_WGSL}
${biomeWgsl(seed)}
${BROAD_NORMAL_WGSL}
${GARDEN_WGSL}
${SCATTER_HELPERS_WGSL}
${GROUND_MAP_WGSL}
${SAND_GRASS_WGSL}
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
  let gathered = ${layer.dress === 'dune' ? 'sandGrassAt(direction)' : '1.0'};
  if (${dress.skips}) {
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
  let mapped = groundMapAt(direction);
  if (unitOf(traits) > ${dress.share} * untrodden(direction, mapped.x) * max(${GRASS.sparsestDetail}, frame.tree.w)) {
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
  let tallness = unitOf(traits >> 16u);
  let height = ${dress.height} * ${layer.tallness.toFixed(2)};
  let facing = unitOf(hash3(vec3i(cell, tile.x), SEED + 42u + SALT)) * 2.0 * PI;
  blades[index] = Blade(vec4f(root, height), vec4f(ground, facing), vec4f(${dress.colour}, shadow));
}
`;
}

export function grassDrawWgsl(seed: number, layout: GrassLayout): string {
  const { layer } = layout;
  const dress = dressOf(layout);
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
  let flutter = FLUTTER * lean * sin(seconds * 7.0 + seed * 40.0);
  return flow / speed * LEAN_REACH * (lean + flutter);
}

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
  let fade = nearWalker * nearCamera * select(1.0, 0.0, openedAt(root)) * sproutedWithin(root, frame.opening.x);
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
  let bend = windAt(flow, frame.camera.w, blade.ground.w)${clumped ? '' : ' + pushFromWalker(root, up)'}${clumped ? '' : ` + ${dress.droop}`};
  let shortening = 1.0 / (1.0 + 0.5 * dot(bend, bend));
  let spine = (up * level + bend * level * level) * height * shortening;
  let width = BLADE_WIDTH${clumped ? '' : ` * (${dress.width})`};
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
  return out;
}

@fragment
fn bladeFragment(in: BladeOut, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - in.world);
  ${clumped ? `let rise = tuftRise(in.card);
  if (rise < 0.0) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }` : 'let rise = in.height;'}
  let faceNormal = select(-in.normal, in.normal, front);
  let n = normalize(mix(faceNormal, in.ground, GROUND_LIGHT));
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * in.look.w;
  let base = in.look.rgb;
  let shaded = ${dress.shaded};
  let albedo = mix(base * 0.8, shaded, smoothstep(0.0, 0.6, in.fade));
  let wrap = clamp((dot(n, sun) + 0.3) / 1.3, 0.0, 1.0);
  let translucency = ${dress.backlight};
  let ambient = skyAmbient(in.ground, sun) * (0.3 + 0.5 * rise);
  let tilted = normalize(in.ground + in.lean.xyz * GLINT_TILT);
  let glint = pow(clamp(dot(tilted, normalize(sun + view)), 0.0, 1.0), 18.0) * GLINT * (0.35 + 1.65 * in.lean.w) * rise * rise;
  let color = albedo * (sunLight * (wrap + translucency + glint) + ambient);
  return vec4f(color, 1.0);
}
`;
}
