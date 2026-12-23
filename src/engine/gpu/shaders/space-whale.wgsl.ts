/** @central The skin of a space whale. The vertex stage swims it: a wave runs down the back and grows towards the flukes, while the long fins row. The fragment stage gives light in rgb and cover in alpha: the head and fins are solid and catch the light, the trunk is a dark window onto the stars, and the back and tail dissolve along noisy edges into the gas of whale-nebula.wgsl.ts. */
import { SPACE_WHALE as W } from '../../world/space-whale.ts';
import { f, limb, whaleLightWgsl } from './whale-light.wgsl.ts';

export function spaceWhaleWgsl(seed: number): string {
  return `
${whaleLightWgsl(seed)}
const SKIN_PALE = vec3f(0.1, 0.32, 0.36);
const SKIN_DARK = vec3f(0.006, 0.03, 0.045);
const STAR_WARM = vec3f(1.0, 0.72, 0.36);
const STAR_COOL = vec3f(0.7, 0.92, 1.0);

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
  var lifted = at;
  lifted.y += spineLift(at.z, beat);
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
  let beat = beatOf(whale);
  let ahead = whale.heading.xyz;
  let back = whale.back.xyz;
  let side = cross(back, ahead);
  let at = swum(in.at.xyz, in.at.w, beat);
  let slope = (swum(in.at.xyz + vec3f(0.0, 0.0, 0.01), in.at.w, beat).y - at.y) * 100.0;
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
  if (dot(in.world, frame.clip.xyz) + frame.clip.w < 0.0) {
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

  let head = smoothstep(0.24, 0.46, p.z + 0.1 * (mottle.r - 0.5)) * isBody;
  let pale = clamp(isFin * (0.45 + 0.8 * mottle.g) + head * (0.1 + 0.9 * mottle.b), 0.0, 1.0);
  let ragged = (billow.r * 0.6 + billow.g * 0.4 - 0.5) * 0.22 + (mottle.g - 0.5) * 0.05;
  let intoGas = smoothstep(-0.02, 0.085, p.y + ragged) * smoothstep(0.34, 0.12, p.z + ragged) * (1.0 - isFin);
  let intoTail = smoothstep(-0.2, -0.56, p.z + ragged);
  let cover = mix(0.8, 0.94, pale) * (1.0 - 0.92 * intoGas) * (1.0 - 0.72 * intoTail);

  let light = spaceLightAt(in.world);
  let skin = mix(SKIN_DARK, SKIN_PALE, pale) * mix(vec3f(1.0), hues.main * 2.2, 0.4) * (0.25 + 1.3 * smoothstep(0.25, 0.75, mottle.r * 0.6 + mottle.g * 0.4));
  let lit = skin * (light.sun * towardLight(n, frame.sun.xyz) + light.saturn * towardLight(n, WHALE_TO_SATURN) + light.hole * towardLight(n, WHALE_TO_HOLE) + STARLIGHT * 2.0 + hues.main * 0.16);
  let edge = pow(1.0 - max(dot(n, view), 0.0), 3.0);
  let through = pow(max(dot(-view, frame.sun.xyz), 0.0), 6.0) * light.sun * 0.12;
  let rim = edge * (hues.main * 0.35 + through + light.saturn * 0.3 * towardLight(-view, WHALE_TO_SATURN) + light.hole * 0.4 * towardLight(-view, WHALE_TO_HOLE));
  let throat = smoothstep(0.0, -0.05, p.y) * smoothstep(-0.02, 0.1, p.z) * smoothstep(0.47, 0.38, p.z) * isBody;
  let groove = pow(0.5 + 0.5 * cos(p.x * 330.0), 6.0) * throat * smoothstep(0.012, 0.003, pixel);
  let points = skinStars(p, ${f(W.starsPerLength)}, pixel, 251u) + 0.6 * skinStars(p, ${f(W.starsPerLength * 2.3)}, pixel, 252u);
  let travelled = fract(frame.camera.w / ${f(W.pulseSeconds)} + in.phase) * 1.7 - 0.2;
  let apart = 0.6 - p.z - travelled;
  let pulse = exp(-apart * apart * 30.0);
  let glow = rim + hues.main * groove * 0.25 + points * ${f(W.starLight)} * (1.0 - 0.7 * pale) * (0.6 + 1.2 * pulse);
  return vec4f((lit + glow) * cover, cover);
}
`;
}
