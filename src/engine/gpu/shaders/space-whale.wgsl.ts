/** @central The skin of a space whale. The vertex stage hangs the modelled body on its swimming bones. The fragment stage gives light in rgb and cover in alpha: the model's own picture lit by the lights of space, its cyan marks shining in a pulse that runs from snout to tail, small stars under the skin, and noisy edges on the back, the tail and the fin tips where it dissolves into the gas of whale-nebula.wgsl.ts. */
import { SPACE_WHALE as W } from '../../world/space-whale.ts';
import { WHALE_BONES, WHALE_LIMBS, type WhaleLimb } from '../../world/whale-rig.ts';
import { f } from './wgsl-values.ts';
import { whaleLightWgsl } from './whale-light.wgsl.ts';

const limb = (name: WhaleLimb): string => `${WHALE_LIMBS.indexOf(name)}.0`;

export function spaceWhaleWgsl(seed: number): string {
  return `
${whaleLightWgsl(seed)}
const STAR_WARM = vec3f(1.0, 0.72, 0.36);
const STAR_COOL = vec3f(0.7, 0.92, 1.0);

@group(1) @binding(5) var skinPicture: texture_2d<f32>;
@group(1) @binding(6) var skinSampler: sampler;

struct WhaleIn {
  @location(0) at: vec3f,
  @location(1) normal: vec4f,
  @location(2) uv: vec2f,
  @location(3) joints: vec4u,
  @location(4) weights: vec4f,
}

struct WhaleOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) local: vec3f,
  @location(3) uv: vec2f,
  @location(4) @interpolate(flat) limb: f32,
  @location(5) @interpolate(flat) phase: f32,
  @location(6) @interpolate(flat) tint: f32,
}

fn heldBy(which: u32, joints: vec4u, weights: vec4f) -> DualQuaternion {
  let first = which * ${WHALE_BONES}u;
  let pivot = whaleBones[first + joints.x].real;
  var real = vec4f(0.0);
  var dual = vec4f(0.0);
  for (var k = 0u; k < 4u; k++) {
    let bone = whaleBones[first + joints[k]];
    let share = weights[k] * select(1.0, -1.0, dot(bone.real, pivot) < 0.0);
    real += bone.real * share;
    dual += bone.dual * share;
  }
  let size = length(real);
  return DualQuaternion(real / size, dual / size);
}

@vertex
fn whaleVertex(in: WhaleIn, @builtin(instance_index) index: u32) -> WhaleOut {
  let whale = whales[index];
  let ahead = whale.heading.xyz;
  let back = whale.back.xyz;
  let side = cross(back, ahead);
  let held = heldBy(index, in.joints, in.weights);
  let at = rotateBy(held.real, in.at) + translationOf(held);
  let bent = rotateBy(held.real, in.normal.xyz);
  let world = whale.place.xyz + (side * at.x + back * at.y + ahead * at.z) * whale.place.w;
  var out: WhaleOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  out.world = world;
  out.normal = side * bent.x + back * bent.y + ahead * bent.z;
  out.local = in.at;
  out.uv = in.uv;
  out.limb = round(in.normal.w * 127.0);
  out.phase = whale.heading.w;
  out.tint = whale.back.w;
  return out;
}

fn skinStars(local: vec3f, scale: f32, pixel: f32, salt: u32) -> vec3f {
  let at = local * scale;
  let cell = vec3i(floor(at));
  let found = hash3(cell, salt);
  if (f32(found & 0xffu) / 255.0 > ${f(W.starShare)}) {
    return vec3f(0.0);
  }
  let place = vec3f(f32((found >> 8u) & 0xffu), f32((found >> 16u) & 0xffu), f32(found >> 24u)) / 255.0;
  let bright = fract(place.x * 7.0 + place.y * 3.0);
  let own = 0.035 + 0.07 * bright * bright;
  let wide = max(own, pixel * scale * 0.7);
  let away = distance(fract(at), vec3f(0.3) + 0.4 * place);
  let spread = own / wide;
  let point = smoothstep(wide * 1.6, 0.0, away) * spread * spread * (0.1 + bright * bright * bright);
  return mix(STAR_COOL, STAR_WARM, smoothstep(0.55, 0.8, place.z)) * point;
}

@fragment
fn whaleFragment(in: WhaleOut) -> @location(0) vec4f {
  let pixel = length(fwidth(in.local));
  if (cutAway(in.world)) {
    discard;
  }
  let view = normalize(frame.camera.xyz - in.world);
  var n = normalize(in.normal);
  n *= sign(dot(n, view) + 1e-5);
  let p = in.local;
  let isFin = select(0.0, 1.0, in.limb == ${limb('fin')});
  let isBody = select(0.0, 1.0, in.limb == ${limb('body')});
  let hues = huesOf(in.tint);
  let mottle = textureSampleLevel(wisps, gasSampler, p * vec3f(3.1, 3.1, 1.9), 0.0);
  let billow = textureSampleLevel(billows, gasSampler, p * 0.9 + vec3f(in.phase), 0.0);

  let ragged = (billow.r * 0.6 + billow.g * 0.4 - 0.5) * 0.3 + (mottle.g - 0.5) * 0.08;
  let isRidge = select(0.0, 1.0, in.limb == ${limb('ridge')});
  let intoGas = smoothstep(0.03, 0.14, p.y + ragged) * smoothstep(0.3, 0.05, p.z + ragged) * isBody;
  let isFluke = select(0.0, 1.0, in.limb == ${limb('fluke')});
  let intoTail = smoothstep(0.1, 0.17, abs(p.x) + ragged * 0.3) * isFluke;
  let tipped = smoothstep(0.2, 0.42, length(p.xy) + ragged * 0.6) * isFin;
  let cover = 0.96 * (1.0 - 0.55 * intoGas) * (1.0 - 0.45 * intoTail) * (1.0 - 0.45 * tipped) * (1.0 - 0.2 * isRidge);

  let painted = textureSample(skinPicture, skinSampler, in.uv).rgb;
  let shine = smoothstep(${f(W.shineFrom)}, ${f(W.shineFull)}, min(painted.g, painted.b) - painted.r * 0.8);
  let light = spaceLightAt(in.world);
  let skin = painted * mix(vec3f(1.0), hues.main * 2.4, 0.18) * (0.75 + 0.5 * mottle.r);
  let lit = skin * (light.sun * towardLight(n, frame.sun.xyz) + light.saturn * towardLight(n, SPACE_TO_SATURN) + light.hole * towardLight(n, SPACE_TO_HOLE) + STARLIGHT * 2.0 + hues.main * 0.16 + ${f(W.ownLight)});
  let edge = pow(1.0 - max(dot(n, view), 0.0), 3.0);
  let through = pow(max(dot(-view, frame.sun.xyz), 0.0), 6.0) * light.sun * 0.12;
  let rim = edge * (hues.main * 0.35 + through + light.saturn * 0.3 * towardLight(-view, SPACE_TO_SATURN) + light.hole * 0.4 * towardLight(-view, SPACE_TO_HOLE));
  let points = skinStars(p, ${f(W.starsPerLength)}, pixel, 251u) + 0.6 * skinStars(p, ${f(W.starsPerLength * 2.3)}, pixel, 252u);
  let travelled = fract(frame.camera.w / ${f(W.pulseSeconds)} + in.phase) * 1.7 - 0.2;
  let apart = 0.6 - p.z - travelled;
  let pulse = exp(-apart * apart * 30.0);
  let beating = 0.6 + 1.2 * pulse;
  let glow = rim + painted * shine * ${f(W.shine)} * beating + points * ${f(W.starLight)} * (1.0 - shine) * beating;
  return vec4f((lit + glow) * cover, cover);
}
`;
}
