/** @central The skin of a space whale. The vertex stage hangs the modelled body on its swimming bones. The fragment stage gives light in rgb and cover in alpha: the model's own picture lit by the lights of space, its cyan marks shining in a pulse that runs from snout to tail, small stars under the skin, and noisy edges on the back, the tail and the fin tips where it dissolves into the gas of whale-nebula.wgsl.ts. */
import { grammarWgsl, litAlongWgsl, MATERIAL_WGSL, surfaceGrownWgsl, WHALE_FIN_GRAMMAR, WHALE_PLEAT_GRAMMAR, WHALE_SKIN_GRAMMAR } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { SPACE_WHALE as W, WHALE_SURFACE as S, WHALES } from '../../world/space-whale.ts';
import { WHALE_BONES, WHALE_LIMBS, WHALE_RIM_REACH, type WhaleLimb } from '../../world/whale-rig.ts';
import { boneThreadsWgsl } from '../bone-threads.ts';
import { f, vec3 } from './wgsl-values.ts';
import { whaleLightWgsl } from './whale-light.wgsl.ts';

const longest = Math.max(...WHALES.map(({ lengthMetres }) => lengthMetres));
const pair = (ends: readonly number[]): string => ends.map(f).join(', ');
const limb = (name: WhaleLimb): string => `${WHALE_LIMBS.indexOf(name)}.0`;

export function spaceWhaleWgsl(plan: PlanetPlan): string {
  return `
${whaleLightWgsl(plan)}
const STAR_WARM = vec3f(1.0, 0.72, 0.36);
const STAR_COOL = vec3f(0.7, 0.92, 1.0);

@group(1) @binding(5) var skinPicture: texture_2d<f32>;
@group(1) @binding(6) var skinSampler: sampler;
@group(2) @binding(0) var grit: texture_3d<f32>;
@group(2) @binding(1) var gritSampler: sampler;
@group(2) @binding(2) var<uniform> boneThreads: BoneThreadTable;
${boneThreadsWgsl(WHALE_BONES)}
${MATERIAL_WGSL}
${surfaceGrownWgsl({ threaded: WHALE_FIN_GRAMMAR, plain: WHALE_SKIN_GRAMMAR })}
${grammarWgsl('pleatsGrown', WHALE_PLEAT_GRAMMAR)}
${litAlongWgsl('pleatsLit', WHALE_PLEAT_GRAMMAR)}
${litAlongWgsl('websLit', WHALE_FIN_GRAMMAR)}

struct WhaleIn {
  @location(0) at: vec4f,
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
  @location(7) fromLens: vec3f,
  @location(8) threads: vec4f,
  @location(10) fromRim: f32,
  @location(9) @interpolate(flat) metres: f32,
}

@vertex
fn whaleVertex(in: WhaleIn, @builtin(instance_index) index: u32) -> WhaleOut {
  let whale = whales[index];
  let ahead = whale.heading.xyz;
  let back = whale.back.xyz;
  let side = cross(back, ahead);
  let held = heldBy(index, in.joints, in.weights);
  let at = turnedBy(held.real, in.at.xyz) + translationOf(held);
  let bent = turnedBy(held.real, in.normal.xyz);
  let world = whale.place.xyz + (side * at.x + back * at.y + ahead * at.z) * whale.place.w;
  var out: WhaleOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  out.world = world;
  out.normal = side * bent.x + back * bent.y + ahead * bent.z;
  out.local = in.at.xyz;
  out.uv = in.uv;
  out.limb = round(in.normal.w * 127.0);
  out.phase = whale.heading.w;
  out.tint = whale.back.w;
  out.fromLens = world - frame.camera.xyz;
  out.threads = vec4f(threadsAt(in.at.xyz, 1.0, in.joints, in.weights), in.normal.y);
  out.fromRim = in.at.w * ${f(WHALE_RIM_REACH)};
  out.metres = whale.place.w;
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

fn crustAt(spot: Spot, fromRim: f32) -> f32 {
  let near = 1.0 - smoothstep(0.0, ${f(S.rimWide)}, fromRim);
  if (near <= 0.0) {
    return 0.0;
  }
  let crumbs = max(0.5 + creased(spot, ${f(S.rimCrumbs)}, 0.0, 1.0).x, 0.0);
  return ${f(S.rimShine)} * near * crumbs * crumbs;
}

fn pleatedShare(p: vec3f, ragged: f32) -> f32 {
  let turn = abs(atan2(p.x - ${f(S.pleats.middle[0])}, ${f(S.pleats.middle[1])} - p.y)) + ragged * ${f(S.pleats.ragged)};
  let ends = p.z + ragged * ${f(S.pleats.ragged * 0.2)};
  return (1.0 - smoothstep(${pair(S.pleats.reaches)}, turn)) * smoothstep(${pair(S.pleats.from)}, ends) * (1.0 - smoothstep(${pair(S.pleats.until)}, p.z));
}

@fragment
fn whaleFragment(in: WhaleOut) -> @location(0) vec4f {
  let pixel = length(fwidth(in.local));
  let painted = textureSample(skinPicture, skinSampler, in.uv).rgb;
  let across = dpdx(in.fromLens);
  let down = dpdy(in.fromLens);
  let size = sqrt(in.metres / ${f(longest)});
  let spot = spotOf(in.local, in.metres / size);
  let threads = threadsOf(in.threads.xy, in.metres / size);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let view = normalize(frame.camera.xyz - in.world);
  let facing = normalize(in.normal);
  let broad = facing * sign(dot(facing, view) + 1e-5);
  let p = in.local;
  let isFin = select(0.0, 1.0, in.limb == ${limb('fin')});
  let isBody = select(0.0, 1.0, in.limb == ${limb('body')});
  let hues = huesOf(in.tint);
  let mottle = textureSampleLevel(wisps, gasSampler, p * vec3f(3.1, 3.1, 1.9), 0.0);
  let billow = textureSampleLevel(billows, gasSampler, p * 0.9 + vec3f(in.phase), 0.0);

  let ofBlade = clamp(in.threads.z, 0.0, 1.0);
  let pleated = pleatedShare(p, mottle.g - 0.5) * (1.0 - ofBlade);
  var grown = surfaceGrown(spot, threads, ofBlade);
  var lines = 0.0;
  if (pleated > 0.0) {
    let round = threadsRound(spot, vec2f(${pair(S.pleats.middle)}) * in.metres / size, ${f(S.pleats.radius)} * in.metres / size);
    grown += pleated * pleatsGrown(spot, round);
    lines += ${f(S.pleatShine)} * pleated * pleatsLit(spot, round);
  }
  if (ofBlade > 0.0) {
    lines += ${f(S.webShine)} * ofBlade * websLit(spot, threads) * smoothstep(${pair(S.webEnds)}, in.fromRim);
  }
  let n = tippedBy(grown.yz * size, broad, across, down);
  let crusted = ofBlade * crustAt(spot, in.fromRim);

  let ragged = (billow.r * 0.6 + billow.g * 0.4 - 0.5) * 0.3 + (mottle.g - 0.5) * 0.08;
  let isRidge = select(0.0, 1.0, in.limb == ${limb('ridge')});
  let intoGas = smoothstep(0.03, 0.14, p.y + ragged) * smoothstep(0.3, 0.05, p.z + ragged) * isBody;
  let isFluke = select(0.0, 1.0, in.limb == ${limb('fluke')});
  let intoTail = smoothstep(0.1, 0.17, abs(p.x) + ragged * 0.3) * isFluke;
  let tipped = smoothstep(0.2, 0.42, length(p.xy) + ragged * 0.6) * isFin;
  let cover = 0.96 * (1.0 - 0.55 * intoGas) * (1.0 - 0.45 * intoTail) * (1.0 - 0.45 * tipped) * (1.0 - 0.2 * isRidge);

  let heart = isFluke * smoothstep(${pair(S.heart.from)}, in.fromRim + (mottle.r - 0.5) * ${f(S.heart.ragged)} + grown.x * ${f(S.heart.ragged)}) * (1.0 - smoothstep(${pair(S.heart.below)}, in.threads.w));
  let coloured = mix(painted, ${vec3(S.heart.pale)}, ${f(S.heart.share)} * heart);
  let shine = smoothstep(${f(W.shineFrom)}, ${f(W.shineFull)}, min(painted.g, painted.b) - painted.r * 0.8);
  let light = spaceLightAt(in.world);
  let skin = coloured * mix(vec3f(1.0), hues.main * 2.4, 0.18) * (0.75 + 0.5 * mottle.r) * max(1.0 + grown.x, 0.0);
  let lit = skin * (light.sun * towardLight(n, frame.sun.xyz) + light.saturn * towardLight(n, SPACE_TO_SATURN) + light.hole * towardLight(n, SPACE_TO_HOLE) + STARLIGHT * 2.0 + hues.main * 0.16 + ${f(W.ownLight)});
  let edge = pow(max(1.0 - max(dot(broad, view), 0.0), 0.0), 3.0);
  let through = pow(max(dot(-view, frame.sun.xyz), 0.0), 6.0) * light.sun * 0.12;
  let rim = edge * (hues.main * 0.35 + through + light.saturn * 0.3 * towardLight(-view, SPACE_TO_SATURN) + light.hole * 0.4 * towardLight(-view, SPACE_TO_HOLE));
  let points = skinStars(p, ${f(W.starsPerLength)}, pixel, 251u) + 0.6 * skinStars(p, ${f(W.starsPerLength * 2.3)}, pixel, 252u);
  let travelled = fract(frame.camera.w / ${f(W.pulseSeconds)} + in.phase) * 1.7 - 0.2;
  let apart = 0.6 - p.z - travelled;
  let pulse = exp(-apart * apart * 30.0);
  let beating = 0.6 + 1.2 * pulse;
  let runs = lines * smoothstep(${pair(S.shinesWhere)}, mottle.g) * (1.0 + grown.x);
  let glow = rim + (mix(hues.main, hues.bright, 0.35 + 0.4 * edge) * runs + hues.bright * crusted) * beating + painted * shine * ${f(W.shine)} * beating + points * ${f(W.starLight)} * (1.0 - shine) * beating;
  return vec4f((lit + glow) * cover, cover);
}
`;
}
