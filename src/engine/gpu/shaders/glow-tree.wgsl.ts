import { CUT_WGSL } from './cut.wgsl.ts';
import { GLOW_TREE as TREE, STRANDS_PER_FILAMENT } from '../../world/glow-tree.ts';
import { WORLD_WGSL } from '../../world/world.wgsl.ts';
import { FRAME } from '../frame-layout.ts';

export const GLOW_DOWNSCALE = 2;

const f = (value: number): string => value.toFixed(4);

const TREE_WGSL = `
struct Strand {
  place: vec4f,
  motion: vec4f,
}

struct Tree {
  base: vec4f,
  east: vec4f,
  up: vec4f,
  north: vec4f,
}

const STRANDS = ${TREE.strands}u;
const PER_FILAMENT = ${STRANDS_PER_FILAMENT}u;
const STRANDS_PER_FILAMENT = ${f(STRANDS_PER_FILAMENT)};
const CANOPY_HEIGHT = ${f(TREE.canopyHeight)};
const CANOPY_RADIUS = ${f(TREE.canopyRadius)};
const CANOPY_SPREAD = ${f(TREE.canopySpread * TREE.canopyRadius)};
const SPACE_HEIGHT = ${f(TREE.spaceHeight)};
const SPACE_CYCLE = 50u;
const SPACE_SHARE = ${f(TREE.spaceShare)};

fn unit(index: u32, salt: u32) -> f32 {
  return fract(f32(index) * 0.61803399 + f32(salt) * 0.41421356 + f32(index % 97u) * f32(salt) * 0.0721);
}

fn filamentOf(index: u32) -> u32 {
  return index / PER_FILAMENT;
}

fn headStart(index: u32) -> f32 {
  return f32(index % PER_FILAMENT) / STRANDS_PER_FILAMENT;
}

fn spaceBound(index: u32) -> bool {
  return f32(filamentOf(index) % SPACE_CYCLE) < SPACE_SHARE * f32(SPACE_CYCLE);
}

fn fadeOf(index: u32, strand: Strand) -> f32 {
  let age = strand.place.w / max(strand.motion.w, 1e-3);
  let life = smoothstep(0.0, 0.04, age) * (1.0 - smoothstep(0.7, 1.0, age));
  let thinning = select(1.0, 1.0 - smoothstep(CANOPY_HEIGHT, SPACE_HEIGHT, strand.place.y), spaceBound(index));
  return life * thinning * step(0.0, strand.place.w);
}
`;

export function glowTreeStepWgsl(): string {
  return `
${WORLD_WGSL}
${TREE_WGSL}

@group(0) @binding(0) var<uniform> tree: Tree;
@group(0) @binding(1) var<storage, read_write> strands: array<Strand>;

const RISE_SPEED = ${f(TREE.riseSpeed)};
const SWIRL_SPEED = ${f(TREE.swirlSpeed)};
const GATHER_RATE = ${f(TREE.gatherRate)};
const TRUNK_RADIUS = ${f(TREE.trunkRadius)};
const ROOT_FLARE = ${f(TREE.rootFlare)};
const ROOT_HEIGHT = ${f(TREE.rootHeight)};
const ROOT_RADIUS = ${f(TREE.rootRadius)};
const CANOPY_TURN = ${f(TREE.canopyTurn)};
const FRAY_SPEED = ${f(TREE.fraySpeed)};
const FRAY_SCALE = ${f(TREE.frayScale)};
const FRAY_DRIFT = ${f(TREE.frayDrift)};
const DISPERSION = ${f(TREE.dispersion)};
const SHORTEST_LIFE = ${f(TREE.shortestLife)};
const LONGEST_LIFE = ${f(TREE.longestLife)};
const SPACE_LIFE = ${f(TREE.spaceLife)};

fn flowAt(p: vec3f, turn: f32, toSpace: bool) -> vec3f {
  let radius = max(length(p.xz), 1e-3);
  let outward = vec3f(p.x, 0.0, p.z) / radius;
  let around = vec3f(-outward.z, 0.0, outward.x);
  let trunk = TRUNK_RADIUS * (1.0 + ROOT_FLARE * exp(-max(p.y, 0.0) / ROOT_HEIGHT));
  let inside = exp(-(radius / trunk) * (radius / trunk));
  let belowCanopy = 1.0 - smoothstep(0.55 * CANOPY_HEIGHT, 0.85 * CANOPY_HEIGHT, p.y);
  let jet = RISE_SPEED * inside * select(1.0 - 0.8 * smoothstep(0.6 * CANOPY_HEIGHT, 1.1 * CANOPY_HEIGHT, p.y), 1.0, toSpace);
  let gather = -GATHER_RATE * (radius - 0.6 * trunk) * select(belowCanopy, 1.0, toSpace);
  let fromCore = ((radius - CANOPY_RADIUS) * (radius - CANOPY_RADIUS) + (p.y - CANOPY_HEIGHT) * (p.y - CANOPY_HEIGHT)) / (CANOPY_SPREAD * CANOPY_SPREAD);
  let vortex = select(turn * exp(-fromCore), 0.0, toSpace);
  return outward * (gather + vortex * (p.y - CANOPY_HEIGHT)) + vec3f(0.0, jet + vortex * (CANOPY_RADIUS - radius), 0.0) + around * SWIRL_SPEED * inside;
}

fn fray(p: vec3f, seconds: f32, channel: f32) -> vec3f {
  let q = p * FRAY_SCALE * 6.2831853 + vec3f(0.0, -seconds * FRAY_DRIFT, channel * 0.7);
  let wildness = 1.0 + ${f(TREE.rageFray)} * tree.north.w * exp(-p.y / 40.0);
  return wildness * (sin(q.yzx * vec3f(1.0, 1.3, 0.8) + vec3f(0.0, 1.7, 3.1)) + 0.5 * sin(q.zxy * vec3f(2.3, 1.9, 2.7) + vec3f(4.2, 0.6, 2.4))) * FRAY_SPEED * 0.5;
}

fn seedling(index: u32) -> Strand {
  let filament = filamentOf(index);
  let angle = unit(filament, 1u) * 6.2831853;
  let reach = ROOT_RADIUS * sqrt(unit(filament, 2u));
  let life = select(mix(SHORTEST_LIFE, LONGEST_LIFE, unit(filament, 3u)), SPACE_LIFE, spaceBound(index));
  return Strand(vec4f(cos(angle) * reach, 0.2, sin(angle) * reach, 0.0), vec4f(0.0, 0.0, 0.0, life));
}

@compute @workgroup_size(64)
fn grow(@builtin(global_invocation_id) id: vec3u) {
  let index = id.x;
  if (index >= STRANDS) {
    return;
  }
  let seconds = tree.base.w;
  let dt = tree.east.w;
  var strand = strands[index];
  if (strand.motion.w <= 0.0) {
    strand = seedling(index);
    strand.place.w = -headStart(index) * strand.motion.w;
  }
  strand.place.w += dt;
  if (strand.place.w > strand.motion.w) {
    strand = seedling(index);
  }
  if (strand.place.w >= 0.0) {
    let channel = f32(filamentOf(index) % 3u) - 1.0;
    let velocity = flowAt(strand.place.xyz, CANOPY_TURN * (1.0 + DISPERSION * channel), spaceBound(index)) + fray(strand.place.xyz, seconds, channel);
    strand.place = vec4f(strand.place.xyz + velocity * dt, strand.place.w);
    strand.place.y = max(strand.place.y, 0.05);
    strand.motion = vec4f(velocity, strand.motion.w);
  }
  strands[index] = strand;
}
`;
}

export function glowTreeDrawWgsl(): string {
  return `
${FRAME.wgsl}
${CUT_WGSL}
${WORLD_WGSL}
${TREE_WGSL}

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<uniform> tree: Tree;
@group(0) @binding(2) var<storage, read> strands: array<Strand>;
@group(0) @binding(3) var sceneDepth: texture_depth_2d;

const STRAND_WIDTH = ${f(TREE.strandWidth)};
const GLOW_PIXELS = ${GLOW_DOWNSCALE}.0;
const STREAK_OVERLAP = ${f(TREE.streakOverlap)};
const LONGEST_STREAK = ${f(TREE.longestStreak)};
const BRIGHTNESS = ${f(TREE.brightness)};

fn rageOf(filament: u32, seconds: f32) -> f32 {
  let beat = sin(seconds * mix(5.0, 17.0, unit(filament, 7u)) + unit(filament, 8u) * 6.2831853);
  return 1.0 + tree.north.w * (${f(TREE.rageLight)} + ${f(TREE.rageFlicker)} * beat);
}

const TINTS = array<vec3f, 3>(vec3f(1.0, 0.22, 0.5), vec3f(0.3, 1.0, 0.55), vec3f(0.32, 0.55, 1.0));

struct StrandOut {
  @builtin(position) clip: vec4f,
  @location(0) light: vec3f,
}

fn worldOf(local: vec3f) -> vec3f {
  return tree.base.xyz + tree.east.xyz * local.x + tree.up.xyz * local.y + tree.north.xyz * local.z;
}

@vertex
fn vertexMain(@builtin(vertex_index) vertex: u32) -> StrandOut {
  let index = vertex / 2u;
  let strand = strands[index];
  let fade = fadeOf(index, strand);
  let head = worldOf(strand.place.xyz);
  let drift = tree.east.xyz * strand.motion.x + tree.up.xyz * strand.motion.y + tree.north.xyz * strand.motion.z;
  let streak = drift * strand.motion.w / STRANDS_PER_FILAMENT * STREAK_OVERLAP;
  let reach = max(length(streak), 1e-3);
  let along = streak / reach * clamp(reach, 0.05, LONGEST_STREAK);
  let pixel = distance(frame.camera.xyz, head) * 1.15 / frame.screen.y * GLOW_PIXELS;
  let place = head - along * f32(vertex % 2u);
  let thinned = min(1.0, STRAND_WIDTH / pixel);
  var out: StrandOut;
  out.clip = select(vec4f(2.0, 2.0, 2.0, 1.0), frame.viewProjection * vec4f(place, 1.0), fade > 0.0 && !cutAway(head));
  out.light = TINTS[filamentOf(index) % 3u] * BRIGHTNESS * tree.up.w * rageOf(filamentOf(index), tree.base.w) * fade * thinned * (0.6 + 0.8 * unit(filamentOf(index), 4u));
  return out;
}

@fragment
fn fragmentMain(in: StrandOut) -> @location(0) vec4f {
  let behind = textureLoad(sceneDepth, vec2i(in.clip.xy * ${GLOW_DOWNSCALE}.0), 0);
  if (in.clip.z < behind) {
    discard;
    return vec4f(0.0);
  }
  return vec4f(in.light, 1.0);
}
`;
}
