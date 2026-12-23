/** @central Draws the space whales. The vertex stage swims them: a wave runs down the back and grows towards the flukes, which beat up and down, while the long fins row. The fragment stage makes them shine: a dark body the starlight wraps around, a bright rim, constellations of points in the skin that light up as a pulse of light travels from nose to tail, and glowing throat grooves. */
import { SPACE_WHALE, WHALE_LIMBS, WHALES, type WhaleLimb } from '../../world/space-whale.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';

const f = (value: number): string => value.toFixed(4);
const TAU = 2 * Math.PI;
const limb = (name: WhaleLimb): string => `${WHALE_LIMBS.indexOf(name)}.0`;
const W = SPACE_WHALE;

export function spaceWhaleWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
struct Whale {
  place: vec4f,
  heading: vec4f,
  back: vec4f,
}

@group(1) @binding(0) var<uniform> whales: array<Whale, ${WHALES.length}>;

const SKIN_BACK = vec3f(0.012, 0.022, 0.07);
const SKIN_BELLY = vec3f(0.09, 0.14, 0.26);
const COOL_LIGHT = vec3f(0.16, 0.62, 1.0);
const WARM_LIGHT = vec3f(0.72, 0.3, 1.0);
const STAR_LIGHT = vec3f(1.0, 0.82, 0.52);

struct WhaleIn {
  @location(0) at: vec4f,
  @location(1) normal: vec4f,
}

struct WhaleOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) local: vec3f,
  @location(3) @interpolate(flat) limb: f32,
  @location(4) @interpolate(flat) phase: f32,
  @location(5) @interpolate(flat) tint: f32,
}

fn swum(at: vec3f, part: f32, beat: f32) -> vec3f {
  let behind = max(0.22 - at.z, 0.0);
  let sweep = ${f(W.tailSweep)} * behind * behind;
  var lifted = at;
  lifted.y += sweep * sin(beat - ${f(W.bendsPerLength)} * behind) - 0.006 * sin(beat);
  if (part == ${limb('fin')}) {
    let reach = max(abs(at.x) - 0.08, 0.0);
    lifted.y += ${f(W.finSweep)} * reach * sin(beat * 0.5 - reach * 7.0);
  }
  return lifted;
}

@vertex
fn whaleVertex(in: WhaleIn, @builtin(instance_index) index: u32) -> WhaleOut {
  let whale = whales[index];
  let size = whale.place.w;
  let beat = frame.camera.w * ${f(TAU / W.strokeSeconds)} * sqrt(96.0 / size) + whale.heading.w * ${f(TAU)};
  let ahead = whale.heading.xyz;
  let back = whale.back.xyz;
  let side = cross(back, ahead);
  let at = swum(in.at.xyz, in.at.w, beat);
  let slope = (swum(in.at.xyz + vec3f(0.0, 0.0, 0.01), in.at.w, beat).y - at.y - 0.0) * 100.0;
  let bent = normalize(vec3f(in.normal.x, in.normal.y, in.normal.z - slope * in.normal.y));
  let world = whale.place.xyz + (side * at.x + back * at.y + ahead * at.z) * size;
  var out: WhaleOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  out.world = world;
  out.normal = side * bent.x + back * bent.y + ahead * bent.z;
  out.local = in.at.xyz;
  out.limb = in.at.w;
  out.phase = whale.heading.w;
  out.tint = whale.back.w;
  return out;
}

fn skinStars(local: vec3f, pixel: f32) -> f32 {
  let at = local * ${f(W.starsPerLength)};
  let cell = vec3i(floor(at));
  let found = hash3(cell, 251u);
  if (f32(found & 0xffu) / 255.0 > ${f(W.starShare)}) {
    return 0.0;
  }
  let centre = vec3f(0.3) + 0.4 * vec3f(f32((found >> 8u) & 0xffu), f32((found >> 16u) & 0xffu), f32(found >> 24u)) / 255.0;
  let wide = max(0.1, pixel * ${f(W.starsPerLength)} * 0.8);
  let spread = 0.1 / wide;
  return smoothstep(wide * 2.0, 0.0, distance(fract(at), centre)) * spread * spread;
}

@fragment
fn whaleFragment(in: WhaleOut) -> @location(0) vec4f {
  let pixel = length(fwidth(in.local));
  if (dot(in.world, frame.clip.xyz) + frame.clip.w < 0.0) {
    discard;
  }
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - in.world);
  var n = normalize(in.normal);
  n *= sign(dot(n, view) + 1e-5);
  let shine = mix(COOL_LIGHT, WARM_LIGHT, in.tint);
  let belly = smoothstep(0.02, -0.06, in.local.y);
  let skin = mix(SKIN_BACK, SKIN_BELLY, belly * 0.8);
  let sunlight = sunLightAt(in.world, sun, frame.sun.w);
  let lit = skin * (sunlight * clamp(0.75 * dot(n, sun) + 0.25, 0.0, 1.0) + skyAmbient(normalize(in.world), sun) + shine * 0.5);
  let rim = pow(1.0 - max(dot(n, view), 0.0), 2.0);
  let travelled = fract(frame.camera.w / ${f(W.pulseSeconds)} + in.phase);
  let along = 0.6 - in.local.z;
  let apart = abs(along - travelled * 1.7 + 0.2);
  let pulse = exp(-apart * apart * 42.0);
  let stars = skinStars(in.local, pixel) * (1.0 - belly * 0.35);
  let throat = belly * smoothstep(-0.02, 0.1, in.local.z) * smoothstep(0.47, 0.38, in.local.z) * select(0.0, 1.0, in.limb == ${limb('body')});
  let groove = pow(0.5 + 0.5 * cos(in.local.x * 330.0), 6.0) * throat * smoothstep(0.012, 0.003, pixel);
  let glow = shine * (rim * ${f(W.rimLight)} * (0.7 + 0.9 * pulse) + 0.14 + 0.3 * pulse + groove * ${f(W.grooveLight)} * (0.4 + pulse))
    + mix(STAR_LIGHT, shine, 0.35) * stars * ${f(W.starLight)} * (0.45 + 1.6 * pulse);
  return vec4f(lit + glow, 1.0);
}
`;
}
