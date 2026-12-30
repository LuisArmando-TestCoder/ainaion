/** @central The look of every puff: smoke and dust are round clouds, dust in the colour its puff brings, lit by the sun from their own side, torn at the rim by noise that climbs with them; flames and engine jets are long tongues of light; vapour is a thread of air lit by the sky around it; sparks, streaks and vapour are never thinner than a pixel. Colour is already weighed by cover, so smoke hides what is behind it and light only adds. `scatters` is how much light each cloud hands on inside itself: soot none, while dust keeps enough on its far side to stay a little greyer than fresh snow. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { PUFF_KINDS, type PuffKind } from '../../life/plumes.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { PIXEL_ANGLE_WGSL } from '../../techniques/index.ts';
import { f, vec3 } from './wgsl-values.ts';

export const PLUME_LOOK = {
  smoke: [0.075, 0.068, 0.064],
  steam: [0.75, 0.8, 0.85],
  fire: [9, 2.6, 0.42],
  fireCore: [16, 9, 3.4],
  spark: [26, 9.5, 2],
  glow: [1.5, 0.42, 0.09],
  jet: [0.5, 2.6, 7],
  jetCore: [7, 11, 14],
  streak: [0.7, 0.85, 1],
  vapour: [0.92, 0.96, 1],
  scatters: { smoke: 0, dust: 0.25, steam: 0 },
  softMetres: 1.4,
  clearsEye: [0.8, 5],
} as const;

export const PUFF_FLOATS = 16;
const isKind = (kind: PuffKind): string => `kind == ${PUFF_KINDS.indexOf(kind)}u`;
const L = PLUME_LOOK;

export function plumeWgsl(plan: PlanetPlan, near: number): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${PIXEL_ANGLE_WGSL}
struct Puff {
  at: vec4f,
  along: vec4f,
  traits: vec4f,
  colour: vec4f,
}
@group(1) @binding(0) var<storage, read> puffs: array<Puff>;
@group(1) @binding(1) var sceneDepth: texture_depth_2d;

struct PuffOut {
  @builtin(position) clip: vec4f,
  @location(0) at: vec2f,
  @location(1) @interpolate(flat) kind: u32,
  @location(2) @interpolate(flat) traits: vec4f,
  @location(3) @interpolate(flat) light: vec3f,
  @location(4) @interpolate(flat) air: vec3f,
  @location(5) @interpolate(flat) toSun: vec3f,
  @location(6) @interpolate(flat) dust: vec3f,
}

@vertex
fn puffVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> PuffOut {
  let puff = puffs[index];
  let kind = u32(puff.along.w);
  let corner = vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0;
  let centre = puff.at.xyz;
  let far = distance(centre, frame.camera.xyz);
  let toEye = (frame.camera.xyz - centre) / max(far, 1e-4);
  let up = normalize(centre);
  let pixel = far * pixelAngle();
  let wide = max(puff.at.w, pixel * 0.9);
  let isLong = dot(puff.along.xyz, puff.along.xyz) > 1e-6;
  let across = normalize(cross(select(up, puff.along.xyz, isLong), toEye) + vec3f(1e-6, 0.0, 0.0));
  let over = select(cross(toEye, across) * wide, puff.along.xyz, isLong);
  let world = centre + across * corner.x * wide + over * corner.y;
  var out: PuffOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  if (cutAway(centre)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  let isCloud = ${isKind('smoke')} || ${isKind('dust')} || ${isKind('steam')};
  let clear = select(1.0, smoothstep(${f(L.clearsEye[0])}, ${f(L.clearsEye[1])}, far), isCloud || ${isKind('glow')} || ${isKind('vapour')});
  out.at = corner;
  out.kind = kind;
  out.dust = puff.colour.rgb;
  out.traits = vec4f(puff.traits.x * clear * min(puff.at.w / wide, 1.0), puff.traits.y, puff.traits.z, wide);
  out.light = sunLightAt(centre, frame.sun.xyz, frame.sun.w);
  out.air = skyAmbient(up, frame.sun.xyz);
  let rise = select(cross(toEye, across), normalize(puff.along.xyz + vec3f(0.0, 1e-6, 0.0)), isLong);
  out.toSun = vec3f(dot(frame.sun.xyz, across), dot(frame.sun.xyz, rise), dot(frame.sun.xyz, toEye));
  return out;
}

fn softened(clip: vec4f, reach: f32) -> f32 {
  let behind = ${near.toFixed(5)} / max(textureLoad(sceneDepth, vec2i(clip.xy), 0), 1e-7);
  let here = ${near.toFixed(5)} / max(clip.z, 1e-7);
  return clamp((behind - here) / reach, 0.0, 1.0);
}

fn cloudPuff(in: PuffOut, body: vec3f, scatters: f32) -> vec4f {
  let r = length(in.at);
  let own = in.traits.z * 61.0;
  let seconds = frame.camera.w;
  let place = vec3f(in.at * 1.25 + own, own * 1.7 + seconds * 0.16);
  let torn = gradientNoise3(place, SEED + 411u) + 0.5 * gradientNoise3(place * 2.3 + 5.0, SEED + 412u) + 0.25 * gradientNoise3(place * 5.1 + 9.0, SEED + 413u);
  let thick = smoothstep(0.0, 0.75, 1.0 - r + torn * 0.75) * (1.0 - smoothstep(0.75, 1.0, r));
  let cover = clamp(thick * in.traits.x, 0.0, 1.0) * softened(in.clip, min(${f(L.softMetres)}, in.traits.w));
  let bulge = normalize(vec3f(in.at + torn * 0.45, sqrt(max(1.0 - r * r, 0.05))));
  let lit = clamp(0.5 + 0.5 * dot(bulge, in.toSun) - 0.25 * thick + 0.3 * torn, 0.03, 1.0);
  let through = pow(max(-in.toSun.z, 0.0), 6.0) * (1.0 - thick) * 1.4;
  let color = body * (in.light * (mix(lit * lit, 1.0, scatters) + through) + in.air * (0.7 + 0.3 * bulge.y));
  let hot = in.traits.y * in.traits.y;
  let inner = mix(${vec3(L.fire)}, ${vec3(L.fireCore)}, smoothstep(0.35, 0.95, in.traits.y) * thick) * hot * smoothstep(-0.2, 0.45, torn + thick - 0.35);
  return vec4f((color + inner) * cover, cover * (1.0 - 0.45 * hot));
}

fn tongue(in: PuffOut) -> vec4f {
  let own = in.traits.z * 37.0;
  let seconds = frame.camera.w;
  let high = in.at.y * 0.5 + 0.5;
  let lick = gradientNoise3(vec3f(in.at.x * 1.3 + own, high * 2.6 - seconds * 2.7, own + seconds * 0.7), SEED + 414u) + 0.5 * gradientNoise3(vec3f(in.at.x * 3.1, high * 6.0 - seconds * 5.2, own * 1.3), SEED + 415u);
  let sway = lick * 0.75 * high;
  let width = 0.62 * sqrt(max(high, 0.0) * 4.0 + 0.12) * pow(max(1.0 - high, 0.0), 0.8);
  let inside = width - abs(in.at.x + sway);
  let body = smoothstep(0.0, 0.3, inside + lick * 0.22) * smoothstep(0.0, 0.1, high) * (1.0 - smoothstep(0.7, 1.0, high));
  let core = smoothstep(0.12, 0.5, inside) * (1.0 - smoothstep(0.1, 0.7, high));
  let shown = in.traits.x * softened(in.clip, 0.5);
  return vec4f((${vec3(L.fire)} * body + ${vec3(L.fireCore)} * core) * shown, 0.35 * body * shown);
}

fn jet(in: PuffOut) -> vec4f {
  let gone = 1.0 - (in.at.y * 0.5 + 0.5);
  let seconds = frame.camera.w;
  let beat = 1.0 + 0.1 * sin(seconds * 83.0 + in.traits.z * 40.0) + 0.07 * sin(seconds * 131.0 + in.traits.z * 90.0);
  let narrow = mix(0.5, 0.12, sqrt(max(gone, 0.0)));
  let r = abs(in.at.x) / narrow;
  let fade = pow(max(1.0 - gone, 0.0), 1.8) * smoothstep(0.0, 0.04, 1.0 - abs(in.at.y));
  let sheath = exp(-r * r) * fade;
  let shocks = 0.75 + 0.25 * cos(gone * 42.0);
  let core = exp(-r * r * 7.0) * pow(max(1.0 - gone, 0.0), 3.2) * shocks;
  return vec4f((${vec3(L.jet)} * sheath + ${vec3(L.jetCore)} * core) * in.traits.x * beat, 0.0);
}

@fragment
fn puffFragment(in: PuffOut) -> @location(0) vec4f {
  let kind = in.kind;
  if (${isKind('smoke')}) {
    return cloudPuff(in, ${vec3(L.smoke)}, ${f(L.scatters.smoke)});
  }
  if (${isKind('dust')}) {
    return cloudPuff(in, in.dust, ${f(L.scatters.dust)});
  }
  if (${isKind('steam')}) {
    return cloudPuff(in, ${vec3(L.steam)}, ${f(L.scatters.steam)});
  }
  if (${isKind('fire')}) {
    return tongue(in);
  }
  if (${isKind('jet')}) {
    return jet(in);
  }
  let r = length(in.at);
  let bell = exp(-r * r * 4.5) * (1.0 - smoothstep(0.7, 1.0, r));
  if (${isKind('spark')}) {
    return vec4f(mix(${vec3(L.spark)} * vec3f(1.0, 0.35, 0.15), ${vec3(L.spark)}, in.traits.y) * bell * in.traits.x, 0.0);
  }
  if (${isKind('streak')}) {
    let line = exp(-in.at.x * in.at.x * 5.0) * (1.0 - in.at.y * in.at.y);
    let tint = select(mix(${vec3(L.streak)}, ${vec3(L.glow)} * 1.6, max(in.traits.y, 0.0)), ${vec3(L.jet)} * 0.45 + ${vec3(L.streak)} * 0.25, in.traits.y < -0.5);
    return vec4f(tint * line * in.traits.x, 0.0);
  }
  if (${isKind('vapour')}) {
    let cover = exp(-in.at.x * in.at.x * 4.0) * (1.0 - in.at.y * in.at.y * in.traits.y) * clamp(in.traits.x, 0.0, 1.0);
    return vec4f(${vec3(L.vapour)} * (in.light + in.air) * cover, cover);
  }
  let hue = select(mix(${vec3(L.jetCore)} * 0.35, ${vec3(L.glow)}, in.traits.y), ${vec3(L.jet)} * 0.35, in.traits.y < -0.5);
  return vec4f(hue * bell * in.traits.x * softened(in.clip, in.traits.w * 0.6), 0.0);
}
`;
}
