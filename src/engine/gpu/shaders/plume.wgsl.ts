/** @central The look of every puff: smoke and dust are round clouds, dust in the colour its puff brings, lit by the sun from their own side, torn at the rim by noise that climbs with them; engine jets are long tongues of light; pieces are small lit stones and clods with broken edges, sprays are single grains while a pixel can tell them apart and a veil beyond that, slivers are leaves and blades that turn; vapour is a thread of air lit by the sky around it; sparks, streaks and vapour are never thinner than a pixel. Colour is already weighed by cover, so smoke hides what is behind it and light only adds. `scatters` is how much light each cloud hands on inside itself: soot none, while dust keeps enough on its far side to stay a little greyer than fresh snow. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { PUFF_KINDS, type PuffKind } from '../../life/plumes.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { FIRE_COLOURS } from '../../mappings/fire/index.ts';
import { PIXEL_ANGLE_WGSL } from '../../techniques/index.ts';
import { clearOfLensWgsl } from '../../mappings/lens/index.ts';
import { f, vec3 } from './wgsl-values.ts';

export const PLUME_LOOK = {
  smoke: [0.075, 0.068, 0.064],
  steam: [0.75, 0.8, 0.85],
  fire: { body: 9, core: 16 },
  spark: [26, 9.5, 2],
  glow: [1.5, 0.42, 0.09],
  jet: [0.5, 2.6, 7],
  jetCore: [7, 11, 14],
  streak: [0.7, 0.85, 1],
  vapour: [0.92, 0.96, 1],
  scatters: { smoke: 0, dust: 0.5, steam: 0, piece: 0.25, sliver: 0.8 },
  piece: { corners: 1.7, fills: 0.74, rough: 0.3 },
  grains: { apart: 7, cells: [3, 90], fills: 0.55, threads: [2.6, 1.1], size: 0.34, mean: 0.85, lit: [0.7, 0.25] },
  softMetres: 1.4,
  clearsEye: [0.8, 5],
  byLens: { gone: 0.12, clear: 0.7 },
} as const;

export const PUFF_FLOATS = 16;
const isKind = (kind: PuffKind): string => `kind == ${PUFF_KINDS.indexOf(kind)}u`;
const L = PLUME_LOOK;

export function plumeWgsl(plan: PlanetPlan, near: number): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${PIXEL_ANGLE_WGSL}
${clearOfLensWgsl(L.byLens)}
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
  @location(6) @interpolate(flat) matter: vec4f,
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
  let isMatter = ${isKind('piece')} || ${isKind('grains')} || ${isKind('sliver')};
  let clear = select(select(1.0, clearOfLens(far), isMatter), smoothstep(${f(L.clearsEye[0])}, ${f(L.clearsEye[1])}, far), isCloud || ${isKind('glow')} || ${isKind('vapour')});
  out.at = corner;
  out.kind = kind;
  out.matter = puff.colour;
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
  let inner = mix(${vec3(FIRE_COLOURS.body)} * ${f(L.fire.body)}, ${vec3(FIRE_COLOURS.core)} * ${f(L.fire.core)}, smoothstep(0.35, 0.95, in.traits.y) * thick) * hot * smoothstep(-0.2, 0.45, torn + thick - 0.35);
  return vec4f((color + inner) * cover, cover * (1.0 - 0.45 * hot));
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

fn litMatter(in: PuffOut, bulge: vec3f, hands: f32) -> vec3f {
  let facing = dot(bulge, in.toSun);
  return in.matter.rgb * (in.light * mix(max(facing, 0.0), 0.5 + 0.5 * facing, hands) + in.air * (0.6 + 0.4 * bulge.y));
}

fn piece(in: PuffOut, soft: f32) -> vec4f {
  let turn = in.traits.y + in.traits.z * 6.3;
  let round = vec2f(in.at.x * cos(turn) - in.at.y * sin(turn), in.at.x * sin(turn) + in.at.y * cos(turn));
  let r = length(in.at);
  let rough = gradientNoise3(vec3f(round * ${f(L.piece.corners)}, in.traits.z * 47.0), SEED + 416u);
  let edge = ${f(L.piece.fills)} + ${f(L.piece.rough)} * rough;
  let cover = (1.0 - smoothstep(edge - soft, edge + soft, r)) * clamp(in.traits.x, 0.0, 1.0);
  let bulge = normalize(vec3f(in.at + rough * ${f(L.piece.rough)}, sqrt(max(1.0 - r * r, 0.04))));
  return vec4f(litMatter(in, bulge, ${f(L.scatters.piece)}) * (0.85 + 0.3 * rough) * cover, cover);
}

fn grainSpray(in: PuffOut, soft: f32) -> vec4f {
  let r = length(in.at);
  let across = clamp(in.traits.w / max(in.matter.w * ${f(L.grains.apart)}, 1e-5), ${L.grains.cells.map(f).join(', ')});
  let straight = in.at * across;
  let place = vec2f(straight.x * 0.8 - straight.y * 0.6, straight.x * 0.6 + straight.y * 0.8) + in.traits.z * 53.0;
  let cell = floor(place);
  let dice = hash3(vec3i(vec2i(cell), i32(in.traits.z * 4096.0)), SEED + 417u);
  let middle = vec2f(f32(dice & 255u), f32((dice >> 8u) & 255u)) / 255.0 * 0.4 + 0.3;
  let size = ${f(L.grains.size)} * (0.5 + f32((dice >> 16u) & 255u) / 255.0);
  let wide = soft * across;
  let speck = 1.0 - smoothstep(size - wide, size + wide, distance(fract(place), middle)) * step(f32(dice >> 24u) / 255.0, ${f(L.grains.fills)});
  let told = 1.0 - smoothstep(0.2, 0.6, wide);
  let drawn = vec3f(in.at * vec2f(${L.grains.threads.map(f).join(', ')}), in.traits.z * 31.0);
  let thin = gradientNoise3(drawn, SEED + 418u) + 0.6 * gradientNoise3(drawn * 2.7 + 5.0, SEED + 419u) + 0.45 * gradientNoise3(drawn * 7.3 + 9.0, SEED + 420u);
  let body = (1.0 - smoothstep(0.15, 1.0, r + 0.9 * thin)) * clamp(0.75 + 1.1 * thin, 0.0, 1.0);
  let cover = clamp(body * in.traits.x * mix(${f(L.grains.mean)}, max(speck, ${f(L.grains.mean)} * 0.5), told), 0.0, 1.0) * softened(in.clip, min(0.15, in.traits.w));
  let lit = ${f(L.grains.lit[0])} + ${f(L.grains.lit[1])} * dot(vec3f(in.at, 1.0), in.toSun) + 0.12 * thin;
  return vec4f(in.matter.rgb * (in.light * lit + in.air) * cover, cover);
}

fn sliver(in: PuffOut, soft: f32) -> vec4f {
  let edge = sqrt(max(1.0 - in.at.y * in.at.y, 0.0)) * (0.35 + 0.6 * abs(cos(in.traits.y)));
  let cover = (1.0 - smoothstep(edge - soft, edge + soft, abs(in.at.x))) * clamp(in.traits.x, 0.0, 1.0);
  let bulge = normalize(vec3f(sin(in.traits.y), 0.4, 0.3 + abs(cos(in.traits.y))));
  return vec4f(litMatter(in, bulge, ${f(L.scatters.sliver)}) * (0.75 + 0.25 * smoothstep(0.0, 0.15, abs(in.at.x))) * cover, cover);
}

@fragment
fn puffFragment(in: PuffOut) -> @location(0) vec4f {
  let kind = in.kind;
  let soft = clamp(fwidth(in.at.x) + fwidth(in.at.y), 0.002, 1.0);
  if (${isKind('smoke')}) {
    return cloudPuff(in, ${vec3(L.smoke)}, ${f(L.scatters.smoke)});
  }
  if (${isKind('dust')}) {
    return cloudPuff(in, in.matter.rgb, ${f(L.scatters.dust)});
  }
  if (${isKind('steam')}) {
    return cloudPuff(in, ${vec3(L.steam)}, ${f(L.scatters.steam)});
  }
  if (${isKind('jet')}) {
    return jet(in);
  }
  if (${isKind('piece')}) {
    return piece(in, soft);
  }
  if (${isKind('grains')}) {
    return grainSpray(in, soft);
  }
  if (${isKind('sliver')}) {
    return sliver(in, soft);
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
