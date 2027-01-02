/** @central Draws the clouds of embers of the ember dusk. Every cloud is a swept, curling streak: its embers are placed by hashing alone, so nothing is simulated or stored, and slow eddies fold them into flames. A wide soft glow behind each cloud is the fog it lights. */
import { FLOATING_LIGHT_WGSL } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const EMBER_LOOK = {
  size: 0.05,
  leastAngle: 0.0021,
  widthShare: 0.22,
  curl: 0.55,
  strayShare: 0.14,
  strayReach: 2.6,
  eddyMetres: 2,
  eddyScale: 0.42,
  eddiesPerSecond: 0.11,
  flickersPerSecond: 0.5,
  light: [22, 5.4, 0.45],
  hotLight: [60, 21, 2.8],
  haze: [0.22, 0.072, 0.01],
  hazeReach: 2,
  dimsWithin: 60,
  appearsFrom: [3, 9],
} as const;

const SCATTERS = 1.8;
const EDDY_SWAYS = 2.5 * Math.sqrt(3);

export function emberReach(halfLength: number): number {
  const { widthShare, strayReach, curl, eddyMetres, hazeReach } = EMBER_LOOK;
  const strays = 1 + curl + 2 * SCATTERS * widthShare * strayReach;
  return Math.max(halfLength * strays + EDDY_SWAYS * eddyMetres, halfLength * hazeReach * Math.SQRT2);
}

export const EMBER_CLOUD_FLOATS = 12;
export const EMBER_VERTICES = 4;

export function emberWgsl(plan: PlanetPlan, mostClouds: number, embersEach: number): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
struct EmberCloud {
  centre: vec4f,
  along: vec4f,
  traits: vec4f,
}

@group(1) @binding(0) var<uniform> clouds: array<EmberCloud, ${mostClouds}>;

struct EmberOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec2f,
  @location(1) light: vec3f,
}

const HIDDEN = vec4f(0.0, 0.0, -1.0, 1.0);

fn cornerOf(vertex: u32) -> vec2f {
  return vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0;
}

fn chances(ember: u32, cloudSeed: f32, salt: u32) -> vec3f {
  let h = hash3(vec3i(i32(ember), i32(cloudSeed * 65535.0), i32(salt)), SEED + 120u);
  return vec3f(f32(h & 0x3ffu), f32((h >> 10u) & 0x3ffu), f32((h >> 20u) & 0x3ffu)) / 1023.0;
}

fn bell(a: vec3f, b: vec3f) -> vec3f {
  return (a + b + fract(a * 7.13 + b * 3.71) - 1.5) * 1.2;
}

fn eddy(p: vec3f, seconds: f32) -> vec3f {
  let t = seconds * ${f(EMBER_LOOK.eddiesPerSecond)} * 6.2831853;
  let q = p * ${f(EMBER_LOOK.eddyScale)};
  let wide = vec3f(sin(q.y + t) + cos(q.z * 1.3), sin(q.z - t * 0.7) + cos(q.x * 1.2), sin(q.x + t * 0.8) + cos(q.y * 1.1));
  let r = q * 2.3 + wide;
  return wide + 0.5 * vec3f(sin(r.y - t), sin(r.z + t), sin(r.x));
}

${FLOATING_LIGHT_WGSL}
fn turnedToEye(centre: vec3f, corner: vec2f, reach: f32) -> vec3f {
  return centre + facingEye(normalize(frame.camera.xyz - centre), normalize(centre), corner) * reach;
}

@vertex
fn emberVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> EmberOut {
  let cloud = clouds[instance / ${embersEach}u];
  let ember = instance % ${embersEach}u;
  let up = normalize(cloud.centre.xyz);
  let along = cloud.along.xyz;
  let side = normalize(cross(along, up));
  let over = cross(side, along);
  let halfLength = cloud.along.w;
  let place = chances(ember, cloud.traits.x, 0u);
  let own = chances(ember, cloud.traits.x, 1u);
  let isStray = own.x < ${f(EMBER_LOOK.strayShare)};
  let share = place.x * 2.0 - 1.0;
  let scatter = bell(place.yzx, own.yzx);
  let width = halfLength * ${f(EMBER_LOOK.widthShare)} * sqrt(max(1.0 - share * share, 0.05)) * select(1.0, ${f(EMBER_LOOK.strayReach)}, isStray);
  let bend = halfLength * ${f(EMBER_LOOK.curl)} * (share * share - 0.33) * (cloud.traits.x * 2.0 - 1.0);
  var centre = cloud.centre.xyz + along * share * halfLength + over * (bend + scatter.x * width) + side * scatter.y * width;
  centre += eddy(centre, frame.camera.w) * ${f(EMBER_LOOK.eddyMetres)};
  let away = distance(centre, frame.camera.xyz);
  let widened = max(${f(EMBER_LOOK.size)} * (0.6 + 0.8 * own.z), away * ${f(EMBER_LOOK.leastAngle)});
  let spread = ${f(EMBER_LOOK.size)} / widened;
  let flicker = 0.6 + 0.4 * sin(frame.camera.w * ${f(EMBER_LOOK.flickersPerSecond)} * 6.2831853 * (0.6 + own.y) + place.y * 40.0);
  let heat = pow(max(own.y, 0.0), 3.0);
  var out: EmberOut;
  out.clip = frame.viewProjection * vec4f(turnedToEye(centre, cornerOf(vertex), widened), 1.0);
  if (cutAway(centre) || length(centre) < SEA_RADIUS) {
    out.clip = HIDDEN;
  }
  out.local = cornerOf(vertex);
  out.light = mix(${vec3(EMBER_LOOK.light)}, ${vec3(EMBER_LOOK.hotLight)}, heat) * (0.35 + heat) * flicker * cloud.centre.w * spread * smoothstep(${EMBER_LOOK.appearsFrom.map(f).join(', ')}, away) * exp(-away / ${f(EMBER_LOOK.dimsWithin)});
  return out;
}

@fragment
fn emberFragment(in: EmberOut) -> @location(0) vec4f {
  let away = length(in.local);
  let core = 1.0 - smoothstep(0.1, 1.0, away);
  return vec4f(in.light * core * core, 0.0);
}

@vertex
fn hazeVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> EmberOut {
  let cloud = clouds[instance];
  let centre = cloud.centre.xyz;
  let away = distance(centre, frame.camera.xyz);
  let reach = cloud.along.w * ${f(EMBER_LOOK.hazeReach)};
  var out: EmberOut;
  out.clip = frame.viewProjection * vec4f(turnedToEye(centre, cornerOf(vertex), reach), 1.0);
  if (cutAway(centre)) {
    out.clip = HIDDEN;
  }
  out.local = cornerOf(vertex);
  out.light = ${vec3(EMBER_LOOK.haze)} * cloud.centre.w * smoothstep(0.5 * reach, 1.5 * reach, away) * exp(-away / ${f(EMBER_LOOK.dimsWithin)});
  return out;
}

@fragment
fn hazeFragment(in: EmberOut) -> @location(0) vec4f {
  let inside = max(1.0 - dot(in.local, in.local), 0.0);
  return vec4f(in.light * inside * inside * inside, 0.0);
}
`;
}
