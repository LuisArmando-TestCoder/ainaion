/** @central How the tree of light is painted. Its field lines stand still and are worked out once, in world/glow-tree.ts; here they only tremble a little, turn slowly round the trunk, and carry beats of light outward from the ground. */
import { CUT_WGSL } from './cut.wgsl.ts';
import { GLOW_TREE as TREE, SAMPLES_PER_LINE } from '../../world/glow-tree.ts';
import { FRAME } from '../frame-layout.ts';

export const GLOW_DOWNSCALE = 2;
export const POINTS_PER_FILAMENT = TREE.segments * 2;

const f = (value: number): string => value.toFixed(4);

export function glowTreeDrawWgsl(): string {
  return `
${FRAME.wgsl}
${CUT_WGSL}

struct Tree {
  base: vec4f,
  east: vec4f,
  up: vec4f,
  north: vec4f,
}

struct StrandOut {
  @builtin(position) clip: vec4f,
  @location(0) light: vec3f,
}

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<uniform> tree: Tree;
@group(0) @binding(2) var<storage, read> lines: array<vec4f>;
@group(0) @binding(3) var<storage, read> filaments: array<vec4f>;
@group(0) @binding(4) var sceneDepth: texture_depth_2d;

const TINTS = array<vec3f, 3>(vec3f(1.0, 0.22, 0.5), vec3f(0.3, 1.0, 0.55), vec3f(0.32, 0.55, 1.0));

fn rageOf(own: f32, seconds: f32) -> f32 {
  let beat = sin(seconds * mix(5.0, 17.0, own) + own * 97.0);
  return 1.0 + tree.north.w * (${f(TREE.rageLight)} + ${f(TREE.rageFlicker)} * beat);
}

fn trembling(p: vec3f, own: f32, seconds: f32) -> vec3f {
  let q = p * ${f(TREE.trembleScale)} * 0.2 + vec3f(own * 6.2831853, seconds * ${f(TREE.trembleSpeed)}, own * 2.4);
  let wildness = 1.0 + ${f(TREE.rageTremble)} * tree.north.w * exp(-max(p.y, 0.0) / 40.0);
  return ${f(TREE.tremble)} * wildness * (sin(q.yzx * vec3f(1.0, 1.3, 0.8)) + 0.5 * sin(q.zxy * vec3f(2.3, 1.9, 2.7)));
}

fn beatAt(beats: f32, own: f32) -> f32 {
  let phase = fract(beats - tree.east.w + own);
  let swell = phase * phase * phase * (1.0 - smoothstep(0.9, 1.0, phase));
  return ${f(TREE.beatRest)} + 2.4 * (1.0 - ${f(TREE.beatRest)}) * swell;
}

fn placeOf(filament: vec4f, point: vec4f, seconds: f32) -> vec3f {
  let angle = filament.y + seconds * ${f(TREE.turnSpeed)};
  let still = vec3f(point.x * cos(angle), point.y, point.x * sin(angle));
  let local = still + trembling(still, filament.z, seconds);
  return tree.base.xyz + tree.east.xyz * local.x + tree.up.xyz * local.y + tree.north.xyz * local.z;
}

@vertex
fn vertexMain(@builtin(vertex_index) vertex: u32) -> StrandOut {
  let filament = filaments[vertex / ${POINTS_PER_FILAMENT}u];
  let within = vertex % ${POINTS_PER_FILAMENT}u;
  let start = u32(filament.x) * ${SAMPLES_PER_LINE}u + within / 2u;
  let point = lines[start + within % 2u];
  let seconds = tree.base.w;
  let foot = placeOf(filament, lines[start], seconds);
  let place = placeOf(filament, point, seconds);
  let pixel = distance(frame.camera.xyz, place) * 1.15 / frame.screen.y * ${f(GLOW_DOWNSCALE)};
  let thinned = min(1.0, ${f(TREE.strandWidth)} / max(pixel, 1e-4));
  var out: StrandOut;
  out.clip = select(vec4f(2.0, 2.0, 2.0, 1.0), frame.viewProjection * vec4f(place, 1.0), !cutAway(foot));
  out.light = TINTS[u32(filament.w)] * ${f(TREE.brightness)} * tree.up.w * rageOf(filament.z, seconds) * beatAt(point.z, filament.z) * point.w * thinned * (0.6 + 0.8 * filament.z);
  return out;
}

@fragment
fn fragmentMain(in: StrandOut) -> @location(0) vec4f {
  let behind = textureLoad(sceneDepth, vec2i(in.clip.xy * ${f(GLOW_DOWNSCALE)}), 0);
  if (in.clip.z < behind) {
    discard;
    return vec4f(0.0);
  }
  return vec4f(in.light, 1.0);
}
`;
}
