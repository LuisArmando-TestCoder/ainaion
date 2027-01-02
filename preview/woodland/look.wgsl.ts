/** @central All the light of the wood study. One low sun, a cool sky and small lamps fall on leaves that let light through; mist gathers them in the air; a lens blurs what is out of focus, glows and grades the picture. Leaves, sparks and mist all drift on the same divergence-free eddies. */
import { BROKEN_GROUND_WGSL } from '../../src/engine/world/broken-colour.ts';
import { PALETTE_BLEND_WGSL } from '../../src/engine/world/palette-blend.ts';
import { WORLD_WGSL } from '../../src/engine/world/world.wgsl.ts';
import { surfWgsl } from '../../src/engine/gpu/shaders/surf.wgsl.ts';
import { COAST } from './coast-land.ts';
import { barkHabit, livingTreeWgsl } from '../../src/engine/mappings/textures/index.ts';
import { GIRTH_SPAN } from '../../src/engine/mesh/woodland/parts.ts';
import { WOOD_PAINT } from '../../src/engine/gpu/shaders/wood-plants.wgsl.ts';
import { SPRIG_WGSL } from '../../src/engine/gpu/shaders/sprig.wgsl.ts';
import { WATERFALL_WGSL } from '../../src/engine/techniques/index.ts';
import { f, vec3 } from '../../src/engine/gpu/shaders/wgsl-values.ts';
import { WOODLAND_WGSL } from '../../src/engine/gpu/shaders/woodland.wgsl.ts';

export const LAMPS = 40;

const MEADOW = `
${WORLD_WGSL}
${PALETTE_BLEND_WGSL}
${WOODLAND_WGSL}
${BROKEN_GROUND_WGSL.replaceAll('frame.', 'scene.')}
`;

const SCENE = `
struct Scene {
  toClip: mat4x4f,
  fromClip: mat4x4f,
  toSun: mat4x4f,
  eye: vec4f,
  sunWay: vec4f,
  sun: vec4f,
  skyHigh: vec4f,
  skyLow: vec4f,
  mist: vec4f,
  lens: vec4f,
  shadeTone: vec4f,
  midTone: vec4f,
  lightTone: vec4f,
  finish: vec4f,
  wind: vec4f,
  lamp: vec4f,
  lightTint: vec4f,
  shadeTint: vec4f,
  spray: vec4f,
  sprayLook: vec4f,
  bank: vec4f,
  landing: vec4f,
  lamps: array<vec4f, ${LAMPS}>,
}
@group(0) @binding(0) var<uniform> scene: Scene;

fn airPaint(toward: f32, open: f32) -> vec3f {
  let away = mix(scene.skyHigh.rgb, scene.skyLow.rgb, 0.45);
  let beside = scene.skyLow.rgb + scene.sun.rgb * vec3f(0.03, 0.022, 0.028);
  let lit = scene.sun.rgb * (0.045 + 0.075 * pow(max(toward, 0.0), 3.0));
  return mix(away, beside, 0.35 + 0.65 * open) + lit * open;
}

fn hash(p: vec3f) -> f32 {
  let q = fract(p * vec3f(0.1031, 0.11369, 0.13787));
  let r = q + dot(q, q.yzx + 19.19);
  return fract((r.x + r.y) * r.z);
}

fn noise(p: vec3f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3f(1, 0, 0)), u.x), mix(hash(i + vec3f(0, 1, 0)), hash(i + vec3f(1, 1, 0)), u.x), u.y), mix(mix(hash(i + vec3f(0, 0, 1)), hash(i + vec3f(1, 0, 1)), u.x), mix(hash(i + vec3f(0, 1, 1)), hash(i + vec3f(1, 1, 1)), u.x), u.y), u.z);
}


${WATERFALL_WGSL}
${surfWgsl((at) => `noise(${at})`)}

fn eddies(p: vec3f, seconds: f32) -> vec2f {
  let waves = array<vec4f, 4>(vec4f(0.35, 0.21, 0.5, 1.0), vec4f(-0.62, 0.71, 0.83, 0.6), vec4f(1.31, 0.94, -1.27, 0.4), vec4f(-1.9, 2.3, 1.9, 0.25));
  var flow = vec2f(0.0);
  for (var i = 0; i < 4; i++) {
    let wave = waves[i];
    let slope = cos(dot(p.xz, wave.xy) + p.y * 0.17 * f32(i + 1) + seconds * wave.z) * wave.w;
    flow += slope * vec2f(wave.y, -wave.x) / length(wave.xy);
  }
  return flow;
}
`;

const SHADED = `
@group(0) @binding(1) var sunDepth: texture_depth_2d;
@group(0) @binding(2) var sunSampler: sampler_comparison;

fn sunReaches(world: vec3f, soft: f32) -> f32 {
  let at = scene.toSun * vec4f(world, 1.0);
  let uv = at.xy * vec2f(0.5, -0.5) + 0.5;
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) {
    return 1.0;
  }
  let texel = soft / f32(textureDimensions(sunDepth).x);
  var open = 0.0;
  for (var i = 0; i < 6; i++) {
    let turn = f32(i) * 2.399963;
    open += textureSampleCompareLevel(sunDepth, sunSampler, uv + vec2f(cos(turn), sin(turn)) * sqrt(f32(i) + 0.4) * texel, at.z - 0.0012);
  }
  return open / 6.0;
}
`;

const LEAF_SHAPE = `
struct LeafIn {
  @builtin(vertex_index) corner: u32,
  @location(0) at: vec4f,
  @location(1) along: vec4f,
  @location(2) normal: vec4f,
  @location(3) paint: vec4f,
}

struct LeafAt {
  world: vec3f,
  normal: vec3f,
  part: vec2f,
}

fn leafAt(in: LeafIn) -> LeafAt {
  let order = array<u32, 12>(0u, 1u, 5u, 1u, 2u, 5u, 5u, 2u, 4u, 2u, 3u, 4u);
  let kind = u32(in.paint.a);
  var rim = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(0.3, 0.5), vec2f(0.68, 0.38), vec2f(1.0, 0.0), vec2f(0.68, -0.38), vec2f(0.3, -0.5));
  if (kind == 1u) {
    rim = array<vec2f, 6>(vec2f(0.0, 0.4), vec2f(0.35, 0.5), vec2f(0.75, 0.32), vec2f(1.0, 0.0), vec2f(0.75, -0.32), vec2f(0.35, -0.5));
  }
  if (kind == 2u) {
    rim = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(0.45, 0.4), vec2f(0.8, 0.45), vec2f(1.0, 0.0), vec2f(0.8, -0.45), vec2f(0.45, -0.4));
  }
  let part = rim[order[in.corner]];
  if (kind == 3u) {
    let turn = f32(order[in.corner]) / 6.0 * 6.2832;
    let beat = scene.eye.w * 0.35 + in.at.x * 3.1 + in.at.z * 1.7;
    let flow = eddies(in.at.xyz * 0.6, scene.eye.w * 0.4 + in.at.y);
    let place = in.at.xyz + vec3f(flow.x, sin(beat) * 0.7, flow.y) * fract(in.normal.w);
    let view = normalize(place - scene.eye.xyz);
    let right = normalize(cross(view, vec3f(0.0, 1.0, 0.0)));
    let size = max(in.at.w, distance(place, scene.eye.xyz) * 0.0011);
    return LeafAt(place + (right * cos(turn) + cross(right, view) * sin(turn)) * size, -view, vec2f(0.0));
  }
  let side = normalize(cross(in.normal.xyz, in.along.xyz));
  let flow = eddies(in.at.xyz, scene.eye.w) * fract(in.normal.w) * scene.wind.x;
  let flutter = sin(scene.eye.w * 5.0 + dot(in.at.xyz, vec3f(7.0, 9.0, 5.0))) * 0.05 * fract(in.normal.w) * scene.wind.x;
  let blown = vec3f(flow.x, flutter - 0.2 * dot(flow, flow), flow.y) * (0.35 + 0.65 * part.x) * 0.16;
  let droop = -0.22 * part.x * part.x * in.at.w * select(1.0, 0.6, kind == 1u);
  let world = in.at.xyz + in.along.xyz * part.x * in.at.w + side * part.y * in.along.w + in.normal.xyz * (abs(part.y) * in.along.w * 0.35) + vec3f(0.0, droop, 0.0) + blown;
  return LeafAt(world, normalize(in.normal.xyz - side * part.y * 0.9 + in.along.xyz * (part.x - 0.4) * 0.45), part);
}
`;

export const SUN_VIEW_WGSL = `
${SCENE}
${LEAF_SHAPE}
@vertex fn leaf(in: LeafIn) -> @builtin(position) vec4f {
  return select(scene.toSun * vec4f(leafAt(in).world, 1.0), vec4f(0.0, 0.0, 2.0, 1.0), in.paint.a >= 3.0);
}
@vertex fn solid(@location(0) at: vec4f) -> @builtin(position) vec4f {
  return scene.toSun * vec4f(at.xyz, 1.0);
}
`;

export const SURFACE_WGSL = `
${SCENE}
${MEADOW}
${SHADED}
${LEAF_SHAPE}
struct LeafOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) part: vec2f,
  @location(3) @interpolate(flat) paint: vec4f,
}

fn skyOn(n: vec3f) -> vec3f {
  return mix(scene.skyLow.rgb, scene.skyHigh.rgb, n.y * 0.5 + 0.5);
}

fn lampsOn(world: vec3f, n: vec3f, wrap: f32) -> vec3f {
  var sum = 0.0;
  for (var i = 0; i < i32(scene.wind.y); i++) {
    let to = scene.lamps[i].xyz - world;
    let square = dot(to, to);
    sum += max(dot(n, to) / sqrt(square + 0.01) * (1.0 - wrap) + wrap, 0.0) * scene.lamps[i].w / (square + 0.35) * exp(-square * 0.012);
  }
  return scene.lamp.rgb * sum;
}

@vertex fn leaf(in: LeafIn) -> LeafOut {
  let leaf = leafAt(in);
  let painted = select(brokenInstance(in.paint.rgb, hash(in.at.xyz), 0.0), in.paint.rgb, in.paint.a >= 3.0);
  return LeafOut(scene.toClip * vec4f(leaf.world, 1.0), leaf.world, leaf.normal, leaf.part, vec4f(painted, in.paint.a));
}

@fragment fn leafLight(in: LeafOut) -> @location(0) vec4f {
  let isGap = isBetweenNeedles(in.part, fwidth(in.part));
  if (isGap && u32(in.paint.a) == 4u) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let kind = u32(in.paint.a);
  let own = fract(in.paint.a);
  if (kind == 3u) {
    return vec4f(in.paint.rgb * own * 40.0, 1.0);
  }
  let toEye = normalize(scene.eye.xyz - in.world);
  var n = normalize(in.normal);
  n = select(-n, n, dot(n, toEye) >= 0.0);
  let s = scene.sunWay.xyz;
  let reaches = sunReaches(in.world, 1.6);
  let vein = 1.0 - 0.16 * smoothstep(0.32, 0.5, abs(fract(in.part.x * 7.0 - abs(in.part.y) * 3.0) - 0.5)) - 0.12 * smoothstep(0.06, 0.0, abs(in.part.y));
  let isBlade = kind == 1u;
  let paint = select(in.paint.rgb * vein, bladePaint(in.paint.rgb, in.part.x), isBlade);
  let isPetal = kind == 2u;
  let warmed = select(paint * vec3f(1.75, 1.3, 0.35), paint * vec3f(1.1, 0.95, 0.9), isPetal);
  let front = wrapped(dot(n, s));
  let behind = max(dot(-n, s), 0.0) * 0.75 + 0.25;
  let againstSun = max(dot(-toEye, s), 0.0);
  let through = select(throughLeaf(againstSun), throughBlade(againstSun, windWave(in.world, scene.eye.w), in.part.x), isBlade);
  let sheen = pow(max(dot(n, normalize(s + toEye)), 0.0), 24.0) * 0.05;
  let shade = own * own;
  let sun = scene.sun.rgb * reaches * mix(0.35, 1.0, own);
  let light = sun * (paint * front + warmed * behind * 0.42 + paint * through + sheen + paint * bouncedLight(n.y, s.y)) + skyOn(n) * paint * (0.12 + 0.88 * shade) + lampsOn(in.world, n, 0.4) * paint;
  return vec4f(light, 1.0);
}

struct SolidOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) paint: vec3f,
  @location(3) grain: vec2f,
  @location(4) @interpolate(flat) matter: u32,
  @location(5) grown: vec3f,
}

@vertex fn solid(@location(0) at: vec4f, @location(1) normal: vec4f, @location(2) paint: vec4f) -> SolidOut {
  let isSurf = u32(at.w) == 7u && normal.w > -${COAST.runsUp.toFixed(1)};
  let lift = select(0.0, surfAt(normal.w, at.x, ${COAST.slope}, scene.eye.w).height, isSurf);
  let world = at.xyz + vec3f(0.0, lift, 0.0);
  return SolidOut(scene.toClip * vec4f(world, 1.0), world, normal.xyz, paint.rgb, vec2f(normal.w, paint.w), u32(at.w), vec3f(vec2f(cos(normal.w * 6.2831853), sin(normal.w * 6.2831853)) * fract(at.w) * ${GIRTH_SPAN}.0, paint.w));
}

${SPRIG_WGSL}
@group(0) @binding(3) var grit: texture_3d<f32>;
@group(0) @binding(4) var gritSampler: sampler;
${livingTreeWgsl()}
@diagnostic(off, derivative_uniformity)
@fragment fn solidLight(in: SolidOut) -> @location(0) vec4f {
  var n = normalize(in.normal);
  let toEye = normalize(scene.eye.xyz - in.world);
  let away = distance(scene.eye.xyz, in.world);
  var paint = in.paint;
  var rough = 0.0;
  var hollow = 1.0;
  var rimmed = vec3f(0.0);
  if (in.matter == 0u) {
    let skin = livingWood(limbSpot(in.grown, 1.0), WoodPaint(paint * ${vec3(WOOD_PAINT.bark.deep)}, paint * ${vec3(WOOD_PAINT.bark.lit)}, paint * ${vec3(WOOD_PAINT.bark.grey)}, ${vec3(WOOD_PAINT.bark.moss)}, ${f(WOOD_PAINT.mossy.bark)}, ${barkHabit('ridged')}), Stance(n, dpdx(in.world), dpdy(in.world), n.y, in.world.y, 1.0, 0.0, 0.5, 1.0));
    hollow = skin.open;
    paint = skin.paint;
    n = skin.normal;
    rimmed = barkRim(skin, toEye, scene.sunWay.xyz);
  } else {
    rough = noise(in.world * 3.1) * 0.55 + noise(in.world * 11.0) * 0.3 + noise(in.world * 34.0) * 0.15;
    paint *= 0.55 + 0.9 * rough;
  }
  if (in.matter == 4u) {
    let drift = eddies(in.world * 0.5, scene.eye.w * 0.6);
    let wave = vec3f(noise(vec3f(in.world.xz * 1.3 + drift, scene.eye.w * 0.5)) - 0.5, 0.0, noise(vec3f(in.world.zx * 1.3 - drift, scene.eye.w * 0.4)) - 0.5);
    n = normalize(n + wave * 0.22);
  }
  let slopeX = dpdx(in.world);
  let slopeY = dpdy(in.world);
  let bump = 0.03 * smoothstep(40.0, 3.0, away);
  let crossX = cross(slopeY, n);
  let crossY = cross(n, slopeX);
  let area = dot(slopeX, crossX);
  let uneven = n * abs(area) - sign(area) * bump * (dpdx(rough) * crossX + dpdy(rough) * crossY);
  n = normalize(select(n, uneven, in.matter > 0u && in.matter < 3u && dot(uneven, uneven) > 0.0));
  if (in.matter == 1u) {
    let moss = mossOver(in.world, in.normal.y, 1.0, 0.42, smoothstep(14.0, 4.0, away), vec3f(0.135, 0.125, 0.016));
    paint = mix(paint, moss.paint, moss.share);
  }
  let reaches = sunReaches(in.world + n * 0.03, 1.8);
  let glow = select(0.0, in.grain.x, in.matter == 3u);
  let near = 0.35 + 0.65 * smoothstep(0.0, 1.6, in.world.y + 2.0);
  if (in.matter == 5u) {
    let mirroredAt = fract(in.grain.x / 1000.0) * 1000.0 - 100.0;
    let flow = fallFlow(mirroredAt, floor(in.grain.x / 1000.0) / 10.0, in.grain.y, scene.eye.w);
    let glows = veilGlow(dot(-toEye, scene.sunWay.xyz));
    let shine = scene.sun.rgb * (reaches * (0.12 + 0.3 * wrapped(dot(n, scene.sunWay.xyz))) + glows * (0.35 + 0.65 * flow.white)) * 0.42 + skyOn(n) * 1.5;
    return vec4f(mix(vec3f(0.34, 0.38, 0.42), vec3f(0.86, 0.87, 0.9), flow.white) * shine, clamp(flow.covers + (hash(vec3f(in.clip.xy, 1.0)) - 0.5) * 0.24, 0.0, 1.0));
  }
  if (in.matter == 6u) {
    let waves = poolWaves(in.grain.x, scene.eye.w, in.world.xz);
    let outward = normalize(in.world.xz - (scene.landing.xy + scene.landing.zw) * 0.5);
    let tilt = outward * (poolWaves(in.grain.x + 0.3, scene.eye.w, in.world.xz + outward * 0.3) - waves) * 1.6;
    let up = normalize(vec3f(-tilt.x, 1.0, -tilt.y));
    let foam = poolWhite(in.grain.x, in.grain.y, scene.eye.w, in.world.xz);
    let bounced = reflect(-toEye, up);
    let glance = 0.04 + 0.96 * pow(1.0 - max(dot(up, toEye), 0.0), 5.0);
    let mirrored = mix(scene.skyLow.rgb * 2.0, scene.skyHigh.rgb * 2.2, max(bounced.y, 0.0));
    let shine = scene.sun.rgb * reaches * 0.26 + skyOn(up) * 1.5;
    return vec4f(mix(mix(vec3f(0.03, 0.09, 0.1) * shine * 2.0, mirrored, glance), vec3f(0.86, 0.88, 0.9) * shine, foam), 1.0);
  }
  if (in.matter == 7u) {
    let out = in.grain.x;
    let surf = surfAt(out, in.world.x, ${COAST.slope}, scene.eye.w);
    let steep = (surfAt(out + 0.25, in.world.x, ${COAST.slope}, scene.eye.w).height - surfAt(max(out - 0.25, 0.01), in.world.x, ${COAST.slope}, scene.eye.w).height) / 0.5 * smoothstep(0.0, 4.0, out);
    let drift = eddies(in.world * 0.5, scene.eye.w * 0.6);
    let ripple = vec3f(noise(vec3f(in.world.xz * 1.3 + drift, scene.eye.w * 0.5)) - 0.5, 0.0, noise(vec3f(in.world.zx * 1.3 - drift, scene.eye.w * 0.4)) - 0.5);
    let up = normalize(vec3f(0.0, 1.0, steep) + ripple * mix(0.04, 0.22, clamp(out * 0.2, 0.0, 1.0)));
    let bounced = reflect(-toEye, up);
    let glance = 0.03 + 0.97 * pow(1.0 - max(dot(up, toEye), 0.0), 5.0);
    let glint = pow(max(dot(bounced, scene.sunWay.xyz), 0.0), 160.0) * 3.0;
    let mirrored = mix(scene.skyLow.rgb * 2.2 + scene.sun.rgb * 0.05, scene.skyHigh.rgb * 2.2, max(bounced.y, 0.0));
    let soaked = max(surf.covers, surf.wet);
    let tints = groundTints(in.world, away, 0.0);
    let sandLight = scene.sun.rgb * tints.light * reaches * max(scene.sunWay.y, 0.0) + skyOn(vec3f(0.0, 1.0, 0.0)) * tints.shade * near * 0.62;
    let sand = vec3f(0.25, 0.21, 0.16) * (0.55 + 0.9 * rough) * mix(1.0, 0.42, soaked) * sandLight;
    let under = mix(sand, in.paint, smoothstep(0.0, 7.0, out));
    let mirrors = clamp(glance + 0.12, 0.0, 1.0) * select(max(surf.covers, 0.7 * surf.wet), 1.0, out > 0.0);
    let sea = mix(under, mirrored, mirrors) + scene.sun.rgb * glint * reaches * 0.6 * soaked;
    let white = vec3f(0.84, 0.86, 0.88) * (scene.sun.rgb * reaches * 0.4 + skyOn(up) * 4.2);
    return vec4f(mix(sea, white, surf.foam * max(surf.covers, step(0.0, out))), 1.0);
  }
  if (in.matter == 4u) {
    let bounced = reflect(-toEye, n);
    let glance = 0.03 + 0.97 * pow(1.0 - max(dot(n, toEye), 0.0), 5.0);
    let glint = pow(max(dot(bounced, scene.sunWay.xyz), 0.0), 160.0) * 3.0;
    let falls = noise(vec3f(in.world.xz * 3.0, in.world.y * 0.8 + scene.eye.w * 3.0));
    let foam = clamp(in.grain.x * (0.45 + 0.9 * falls), 0.0, 1.0);
    let mirrored = mix(scene.skyLow.rgb * 2.2 + scene.sun.rgb * 0.05, scene.skyHigh.rgb * 2.2, max(bounced.y, 0.0));
    let deep = mix(in.paint, mirrored, clamp(glance + 0.12, 0.0, 1.0)) + scene.sun.rgb * glint * reaches * 0.6;
    let white = vec3f(0.62, 0.6, 0.56) * (scene.sun.rgb * reaches * 0.32 + skyOn(n) * 1.9);
    return vec4f(mix(deep, white, foam), 1.0);
  }
  let tints = groundTints(in.world, away, select(0.0, 1.0, in.matter == 2u));
  let light = scene.sun.rgb * tints.light * reaches * (max(dot(n, scene.sunWay.xyz), 0.0) + rimmed + bouncedLight(n.y, scene.sunWay.y)) * paint * hollow + skyOn(n) * tints.shade * paint * hollow * near * 0.62 + lampsOn(in.world, n, 0.15) * paint + scene.lamp.rgb * glow * 6.0;
  return vec4f(light, 1.0);
}

struct Far { @builtin(position) clip: vec4f, @location(0) at: vec2f }
@vertex fn far(@builtin(vertex_index) index: u32) -> Far {
  let at = vec2f(f32((index << 1u) & 2u), f32(index & 2u)) * 2.0 - 1.0;
  return Far(vec4f(at, 0.0, 1.0), at);
}

@fragment fn skyLight(in: Far) -> @location(0) vec4f {
  let point = scene.fromClip * vec4f(in.at, 0.5, 1.0);
  let way = normalize(point.xyz / point.w - scene.eye.xyz);
  let toward = max(dot(way, scene.sunWay.xyz), 0.0);
  let high = pow(max(way.y, 0.0), 0.5);
  let dome = mix(scene.skyLow.rgb * 1.5 + scene.sun.rgb * 0.055, scene.skyHigh.rgb * 2.4, high);
  let flat = way.xz / max(way.y + 0.12, 0.05);
  let puffs = noise(vec3f(flat * 1.1, 1.0)) * 0.5 + noise(vec3f(flat * 2.6 + 7.0, 3.0)) * 0.3 + noise(vec3f(flat * 6.1, 5.0)) * 0.2;
  let cloud = smoothstep(0.5, 0.72, puffs) * smoothstep(0.0, 0.12, way.y) * scene.skyHigh.w;
  let sunFlat = scene.sunWay.xz / max(scene.sunWay.y + 0.12, 0.05);
  let towardSun = normalize(sunFlat - flat + 1e-4) * 0.35;
  let behind = noise(vec3f((flat + towardSun) * 1.1, 1.0)) * 0.6 + noise(vec3f((flat + towardSun) * 2.6 + 7.0, 3.0)) * 0.4;
  let lining = airPaint(toward, clamp(0.5 + (puffs - behind) * 3.2, 0.0, 1.0)) * 1.15;
  let disc = smoothstep(0.9996, 0.99997, toward) * 60.0;
  return vec4f(mix(dome, lining * 1.4, cloud * 0.85) * scene.skyLow.w + scene.sun.rgb * (pow(toward, 10.0) * 0.09 + pow(toward, 90.0) * 0.35 + disc) * scene.sunWay.w, 1.0);
}
`;

const COVER = `
@vertex fn cover(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  return vec4f(vec2f(f32((index << 1u) & 2u), f32(index & 2u)) * 2.0 - 1.0, 0.0, 1.0);
}
fn dither(at: vec2f) -> f32 {
  return fract(52.9829189 * fract(dot(floor(at), vec2f(0.06711056, 0.00583715))));
}
`;

export const AIR_STEPS = 26;
export const BANK_STEPS = 72;

export const AIR_WGSL = `
${SCENE}
${SHADED}
${COVER}
@group(1) @binding(0) var depths: texture_depth_multisampled_2d;

fn bankTop(p: vec3f) -> f32 {
  let at = vec3f(p.x + scene.eye.w * 0.6, 0.0, p.z) / scene.bank.w;
  let rolls = noise(at) * 0.55 + noise(at * 2.7 + 9.0) * 0.28 + noise(vec3f(at.x * 7.1, p.y / 14.0, at.z * 7.1)) * 0.17;
  return scene.bank.y + (rolls * 2.0 - 1.0) * scene.bank.z * 1.6;
}

fn bankAt(p: vec3f, top: f32, billow: f32) -> f32 {
  let under = top - p.y;
  let rags = smoothstep(0.12, 0.62, billow + 0.3 * clamp(under / scene.bank.y, 0.0, 1.0));
  return scene.bank.x * smoothstep(-scene.sprayLook.w, scene.sprayLook.w, under) * rags;
}

@fragment fn air(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(depths));
  let pixel = clip.xy * 2.0;
  let depth = textureLoad(depths, vec2i(min(pixel, size - 1.0)), 0);
  let ndc = pixel / size * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0);
  let point = scene.fromClip * vec4f(ndc, max(depth, 1e-5), 1.0);
  let ray = point.xyz / point.w - scene.eye.xyz;
  let way = normalize(ray);
  let reach = min(length(ray), scene.mist.z);
  let toward = dot(way, scene.sunWay.xyz);
  let g = 0.72;
  let phase = 0.35 + (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * toward, 1.5) * 0.28;
  let hasBank = scene.bank.x > 0.0;
  let steps = select(${AIR_STEPS}, ${BANK_STEPS}, hasBank || scene.sprayLook.x > 0.0);
  let bend = select(1.0, 2.0, hasBank || scene.sprayLook.x > 0.0);
  var light = vec3f(0.0);
  var clear = 1.0;
  let fromBow = (degrees(acos(clamp(-toward, -1.0, 1.0))) - 40.4) / 2.0;
  let bow = max(vec3f(0.0), 1.0 - abs(vec3f(fromBow) - vec3f(0.9, 0.5, 0.1)) * vec3f(2.2, 2.4, 2.2)) * scene.sprayLook.y;
  let start = dither(clip.xy);
  for (var i = 0; i < steps; i++) {
    let share = (f32(i) + start) / f32(steps);
    let stride = reach * bend * pow(share, bend - 1.0) / f32(steps);
    let p = scene.eye.xyz + way * reach * pow(share, bend);
    let drift = eddies(p * 0.25, scene.eye.w * 0.3) * 0.9;
    let billow = noise(vec3f(p.x + drift.x, p.y * 1.6 - scene.eye.w * 0.05, p.z + drift.y) * scene.lens.w);
    var sprayed = 0.0;
    if (scene.sprayLook.x > 0.0 && toLanding(p, scene.landing) < scene.spray.w * 3.0 && p.y < scene.sprayLook.z * 1.1) {
      sprayed = scene.sprayLook.x * (thrownSpray(p, scene.landing, scene.spray.w, scene.eye.w) + 2.4 * heavyMist(p, scene.landing, scene.spray.w, scene.eye.w) + veilMist(p, scene.landing, scene.sprayLook.z, scene.eye.w));
    }
    let top = select(-1e4, bankTop(p), hasBank);
    let bank = select(0.0, bankAt(p, top, billow), hasBank);
    let buried = exp(-max(top - p.y, 0.0) / max(scene.sunWay.y, 0.12) * scene.bank.x * 0.35);
    let thick = bank + sprayed + scene.mist.x * (exp(-max(p.y, 0.0) / scene.mist.y) + scene.mist.w) * (0.35 + 1.3 * billow);
    let loses = exp(-thick * stride);
    light += clear * (1.0 - loses) * (scene.sun.rgb * phase * sunReaches(p, 1.0) * scene.sun.w * buried + scene.sun.rgb * sunReaches(p, 1.0) * bow * sprayed / max(thick, 1e-5) + select(scene.skyLow.rgb * 0.55 + scene.skyHigh.rgb * 0.35, airPaint(toward, buried), hasBank) * (1.0 + 1.1 * sprayed / max(thick, 1e-5)));
    clear *= loses;
  }
  var halo = 0.0;
  for (var i = 0; i < i32(scene.wind.y); i++) {
    let to = scene.lamps[i].xyz - scene.eye.xyz;
    let along = dot(to, way);
    let off = sqrt(max(dot(to, to) - along * along, 0.0004) + 0.02);
    halo += (atan((reach - along) / off) + atan(along / off)) / off * scene.lamps[i].w * exp(-max(along, 0.0) * 0.02);
  }
  return vec4f(light + scene.lamp.rgb * halo * scene.lamp.w, clear);
}
`;

export const GATHER_WGSL = `
${SCENE}
${COVER}
@group(1) @binding(0) var depths: texture_depth_multisampled_2d;
@group(1) @binding(1) var picture: texture_2d<f32>;
@group(1) @binding(2) var airs: texture_2d<f32>;
@group(1) @binding(3) var smoothly: sampler;

fn blurAt(depth: f32) -> f32 {
  let metres = 0.05 / max(depth, 1e-5);
  return clamp(scene.lens.y * (1.0 / scene.lens.x - 1.0 / metres), -1.0, 1.0);
}

fn withAir(uv: vec2f, pixel: vec2i) -> vec3f {
  let texel = 1.0 / vec2f(textureDimensions(airs));
  var air = vec4f(0.0);
  for (var y = -1; y <= 2; y++) {
    for (var x = -1; x <= 2; x++) {
      air += textureSampleLevel(airs, smoothly, uv + (vec2f(f32(x), f32(y)) - 0.5) * texel, 0.0);
    }
  }
  air /= 16.0;
  return textureLoad(picture, pixel, 0).rgb * air.a + air.rgb;
}

@fragment fn gather(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(picture));
  let widest = size.y * 0.022;
  let own = blurAt(textureLoad(depths, vec2i(clip.xy), 0)) * widest;
  var sum = withAir(clip.xy / size, vec2i(clip.xy));
  var weights = 1.0;
  if (scene.lens.y > 0.0) {
    let first = dither(clip.xy) * 6.2832;
    for (var i = 1; i < 46; i++) {
      let far = widest * sqrt(f32(i) / 45.0);
      let turn = first + f32(i) * 2.399963;
      let at = clamp(clip.xy + vec2f(cos(turn), sin(turn)) * far, vec2f(0.0), size - 1.0);
      let blur = blurAt(textureLoad(depths, vec2i(at), 0)) * widest;
      let reaches = select(min(abs(blur), abs(own) + 0.5), abs(blur), blur < own);
      let share = smoothstep(far - 1.0, far + 1.0, reaches);
      if (share > 0.0) {
        sum += min(withAir(at / size, vec2i(at)), vec3f(30.0)) * share;
        weights += share;
      }
    }
  }
  return vec4f(sum / weights, 1.0);
}
`;

export const GLOW_WGSL = `
${COVER}
@group(0) @binding(0) var picture: texture_2d<f32>;
@group(0) @binding(1) var smoothly: sampler;

fn ringed(uv: vec2f, wide: f32) -> vec3f {
  let texel = wide / vec2f(textureDimensions(picture));
  var sum = textureSampleLevel(picture, smoothly, uv, 0.0).rgb * 4.0;
  for (var i = 0; i < 4; i++) {
    let corner = vec2f(f32(i & 1) * 2.0 - 1.0, f32(i >> 1u) * 2.0 - 1.0);
    sum += textureSampleLevel(picture, smoothly, uv + corner * texel, 0.0).rgb * 2.0;
    sum += textureSampleLevel(picture, smoothly, uv + vec2f(corner.x + corner.y, corner.x - corner.y) * texel, 0.0).rgb;
  }
  return sum / 16.0;
}
@fragment fn bright(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let color = min(ringed(clip.xy * 2.0 / vec2f(textureDimensions(picture)), 1.0), vec3f(24.0));
  let level = max(color.r, max(color.g, color.b));
  return vec4f(color * smoothstep(0.5, 3.0, level), 1.0);
}
@fragment fn down(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  return vec4f(ringed(clip.xy * 2.0 / vec2f(textureDimensions(picture)), 1.0), 1.0);
}
@fragment fn up(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  return vec4f(ringed(clip.xy * 0.5 / vec2f(textureDimensions(picture)), 1.0), 1.0);
}
`;

export const MIST_SCATTERS = 0.9;

export const GRADE_WGSL = `
${SCENE}
${COVER}
@group(1) @binding(0) var picture: texture_2d<f32>;
@group(1) @binding(1) var glow: texture_2d<f32>;
@group(1) @binding(2) var smoothly: sampler;
@group(1) @binding(3) var airs: texture_2d<f32>;

fn filmic(x: vec3f) -> vec3f {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0));
}

@fragment fn grade(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(picture));
  let uv = clip.xy / size;
  let mistier = 1.0 + ${MIST_SCATTERS.toFixed(1)} * (1.0 - textureSampleLevel(airs, smoothly, uv, 0.0).a);
  let light = textureLoad(picture, vec2i(clip.xy), 0).rgb + textureSampleLevel(glow, smoothly, uv, 0.0).rgb * scene.finish.y * mistier;
  let mapped = filmic(light * scene.finish.x);
  let level = dot(mapped, vec3f(0.2126, 0.7152, 0.0722));
  let tone = mix(mix(scene.shadeTone.rgb, scene.midTone.rgb, smoothstep(0.0, 0.12, level)), scene.lightTone.rgb, smoothstep(0.12, 0.7, level));
  let richer = scene.finish.z * mix(0.75, 1.12, smoothstep(0.0, 0.3, level));
  let graded = max(mix(vec3f(level), mapped, richer), vec3f(0.0)) * tone;
  let corner = (uv - 0.5) * vec2f(1.0, 0.8);
  let shaded = graded * (1.0 - scene.finish.w * smoothstep(0.06, 0.5, dot(corner, corner) * 2.0));
  return vec4f(pow(clamp(shaded, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2)) + (dither(clip.xy) - 0.5) / 160.0, 1.0);
}
`;
