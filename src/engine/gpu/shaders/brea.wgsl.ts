/** @central Brea, painted over the finished picture as pure black, like the main character, so no light, haze or reflection ever touches it. The liquid is projected onto whatever the depth buffer holds near the ground, with a lobed edge that spreads and a noise threshold that eats it as it evaporates. The smoke is a set of tall ribbons per blot: a metre of vapour over the trail, shadows to the sky over the well. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SCREEN_WGSL } from './screen.wgsl.ts';

export const BREA_LOOK = { ribbons: 22, bends: 12, reach: 1.5, drowns: 0.5, edgeHeight: 0.07, climbsPerMetre: 0.3, softMetres: 0.6, blackest: 0.78 } as const;
export const RIBBON_VERTICES = (BREA_LOOK.bends + 1) * 2;

const f = (value: number): string => value.toFixed(3);

export function breaWgsl(plan: PlanetPlan, mostBlots: number): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
@group(1) @binding(0) var<storage, read> blots: array<Blot, ${mostBlots}>;
@group(1) @binding(1) var sceneDepth: texture_depth_2d;
${SCREEN_WGSL}

struct Blot {
  tail: vec4f,
  tip: vec4f,
  state: vec4f,
}

const REACH = ${f(BREA_LOOK.reach)};
const RIBBONS = ${BREA_LOOK.ribbons}u;

struct LiquidOut {
  @builtin(position) clip: vec4f,
  @location(0) @interpolate(flat) which: u32,
}

const CUBE = array<u32, 36>(0u, 1u, 3u, 0u, 3u, 2u, 4u, 6u, 7u, 4u, 7u, 5u, 0u, 4u, 5u, 0u, 5u, 1u, 2u, 3u, 7u, 2u, 7u, 6u, 0u, 2u, 6u, 0u, 6u, 4u, 1u, 5u, 7u, 1u, 7u, 3u);

fn eastOf(up: vec3f) -> vec3f {
  return normalize(cross(select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(up.y) > 0.9), up));
}

@vertex
fn liquidVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) which: u32) -> LiquidOut {
  let blot = blots[which];
  let corner = CUBE[vertex];
  let sign3 = vec3f(f32(corner & 1u), f32((corner >> 1u) & 1u), f32((corner >> 2u) & 1u)) * 2.0 - 1.0;
  let middle = 0.5 * (blot.tail.xyz + blot.tip.xyz);
  let up = normalize(middle);
  let east = eastOf(up);
  let radius = 0.5 * distance(blot.tail.xyz, blot.tip.xyz) + max(blot.tail.w, blot.tip.w) * REACH;
  let world = middle + (east * sign3.x + cross(up, east) * sign3.z) * radius + up * sign3.y * (0.4 + 0.4 * radius);
  return LiquidOut(frame.viewProjection * vec4f(world, 1.0), which);
}

@fragment
fn liquidFragment(in: LiquidOut) -> @location(0) vec4f {
  let depth = textureLoad(sceneDepth, vec2i(in.clip.xy), 0);
  let ndc = vec2f(in.clip.x / frame.screen.x * 2.0 - 1.0, 1.0 - in.clip.y / frame.screen.y * 2.0);
  let p = unproject(ndc, max(depth, 1e-7));
  if (depth <= 0.0 || cutAway(p)) {
    discard;
    return vec4f(0.0);
  }
  let blot = blots[in.which];
  let along = blot.tip.xyz - blot.tail.xyz;
  let share = clamp(dot(p - blot.tail.xyz, along) / max(dot(along, along), 1e-6), 0.0, 1.0);
  let radius = mix(blot.tail.w, blot.tip.w, share);
  let offset = p - (blot.tail.xyz + along * share);
  let up = normalize(p);
  let height = dot(offset, up);
  let away = length(offset - up * height);
  let lobes = 0.55 * gradientNoise3(p * 1.7, 141u) + 0.3 * gradientNoise3(p * 4.3, 142u) + 0.12 * gradientNoise3(p * 11.0, 143u);
  let edge = away - radius * (1.0 + 0.6 * lobes);
  let blur = 0.006 + 0.0012 * distance(p, frame.camera.xyz);
  let liquid = 1.0 - smoothstep(-blur, blur, edge);
  let deep = smoothstep(0.0, 0.7, -edge / max(radius, 0.05));
  let climbs = min(${f(BREA_LOOK.edgeHeight)} + ${f(BREA_LOOK.climbsPerMetre)} * away + deep * radius, ${f(BREA_LOOK.drowns)}) + ${f(BREA_LOOK.climbsPerMetre)} * away * deep;
  let low = 1.0 - smoothstep(climbs * 0.7, climbs, abs(height));
  let grain = 0.5 + 0.5 * (0.75 * gradientNoise3(p * 3.1, 144u) + 0.45 * gradientNoise3(p * 9.7, 145u)) - 0.25 * max(edge / max(radius, 0.01) + 1.0, 0.0);
  let gone = 1.0 - blot.state.x;
  let stays = smoothstep(gone * 1.25 - 0.35, gone * 1.25 - 0.22, grain);
  return vec4f(0.0, 0.0, 0.0, liquid * low * stays);
}

struct SmokeOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) across: vec2f,
  @location(2) @interpolate(flat) seeds: vec2f,
  @location(3) @interpolate(flat) smoke: vec2f,
}

fn unitFrom(which: u32, ribbon: u32, salt: u32) -> f32 {
  return f32(hash3(vec3i(i32(which), i32(ribbon), i32(salt)), 146u) & 0xffffu) / 65535.0;
}

@vertex
fn smokeVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> SmokeOut {
  let which = instance / RIBBONS;
  let ribbon = instance % RIBBONS;
  let blot = blots[which];
  let key = u32(blot.state.w * 4096.0);
  let bearing = unitFrom(key, ribbon, 1u) * 2.0 * PI;
  let out = sqrt(unitFrom(key, ribbon, 2u));
  let size = unitFrom(key, ribbon, 3u);
  let radius = max(blot.tail.w, blot.tip.w);
  let up = normalize(blot.tail.xyz);
  let east = eastOf(up);
  let north = cross(up, east);
  let base = mix(blot.tail.xyz, blot.tip.xyz, unitFrom(key, ribbon, 4u)) + (east * cos(bearing) + north * sin(bearing)) * out * radius * 0.95;
  let rise = f32(vertex / 2u) / ${f(BREA_LOOK.bends)};
  let side = f32(vertex % 2u) * 2.0 - 1.0;
  let tall = blot.state.z * (0.3 + 0.7 * unitFrom(key, ribbon, 5u));
  let seconds = frame.camera.w;
  let sway = vec2f(sin(rise * 4.0 + seconds * 0.45 + bearing), cos(rise * 3.1 - seconds * 0.38 + bearing * 2.0)) * rise * (0.12 * radius + 0.035 * tall);
  let spine = base + up * rise * tall + east * sway.x + north * sway.y;
  let facing = normalize(cross(up, frame.camera.xyz - spine) + east * 1e-4);
  let width = radius * (0.09 + 0.3 * size * size) * (1.0 + 0.9 * rise);
  let world = spine + facing * side * width;
  let clip = select(vec4f(2.0, 2.0, 2.0, 1.0), frame.viewProjection * vec4f(world, 1.0), blot.state.y > 0.003);
  return SmokeOut(clip, world, vec2f(side, rise), vec2f(blot.state.w * 31.0 + f32(ribbon) * 7.3, tall / max(width, 0.01)), blot.state.yz);
}

@fragment
fn smokeFragment(in: SmokeOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let depth = textureLoad(sceneDepth, vec2i(in.clip.xy), 0);
  let ndc = vec2f(in.clip.x / frame.screen.x * 2.0 - 1.0, 1.0 - in.clip.y / frame.screen.y * 2.0);
  var free = 1.0;
  if (depth > 0.0) {
    free = clamp((distance(unproject(ndc, depth), frame.camera.xyz) - distance(in.world, frame.camera.xyz)) / ${f(BREA_LOOK.softMetres)}, 0.0, 1.0);
  }
  let rise = in.across.y;
  let climbing = vec3f(in.across.x * 1.3 + in.seeds.x, rise * min(in.seeds.y, 14.0) * 0.55 - frame.camera.w * 0.42, in.seeds.x * 1.7);
  let strands = gradientNoise3(climbing, 147u) * 0.7 + gradientNoise3(climbing * vec3f(2.7, 1.9, 1.0), 148u) * 0.4;
  let core = 1.0 - in.across.x * in.across.x;
  let shape = smoothstep(0.05, 0.75, core * (1.1 - 0.8 * rise) + strands * 1.1 - 0.2) * core;
  let alpha = shape * (1.0 - rise * rise) * smoothstep(0.0, 0.04, rise + 0.02) * in.smoke.x * free * ${f(BREA_LOOK.blackest)};
  return vec4f(0.0, 0.0, 0.0, alpha);
}
`;
}
