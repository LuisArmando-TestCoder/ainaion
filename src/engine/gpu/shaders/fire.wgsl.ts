/** @central Draws everything that burns, from a wick to a burning body: each flame as the box it stands in, through which mappings/fire walks a ray as far as the first solid thing, then the sparks it throws, and the light of what burns and moves on the surfaces round it. A flame smaller than a pixel is drawn a pixel wide and that much fainter, so a far fire keeps its strength and never flickers out. Light is added and a large flame hides a little of what is behind it; the mark of the being in the picture stays as it was. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { FIRE_COLOURS, FLAME, FLAME_WGSL, SMALL_FIRE_WGSL, SPARKS } from '../../mappings/fire/index.ts';
import { FLAME_LIGHT_WGSL, PIXEL_ANGLE_WGSL } from '../../techniques/index.ts';
import { LAMP_LIGHT_REACH as R } from '../../world/lamp-lights.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { INTERLEAVED_WGSL, UNPROJECT_WGSL } from './screen.wgsl.ts';
import { THROWN_LIGHT_WGSL } from './thrown-light.wgsl.ts';
import { f, LUMA, vec3 } from './wgsl-values.ts';

export const FIRE_LOOK = {
  grain: 0.25,
  wavers: 0.13,
  breathes: 0.07,
  clearsEye: [0.12, 0.5],
  thinsAtEye: 3,
  wavesHeat: 0.5,
  light: { gain: 0.7, reach: 9, outdoors: R.surfaceShare },
} as const;

export const BOX_CORNERS = 14;
export const FIRES_COUNTED = 256;
export const FIRE_LIGHT_FLOATS = 8;
const L = FIRE_LOOK;

export const fireWgsl = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${PIXEL_ANGLE_WGSL}
${INTERLEAVED_WGSL}
${UNPROJECT_WGSL}
${FLAME_LIGHT_WGSL}
struct BurnLight {
  at: vec4f,
  traits: vec4f,
}

@group(1) @binding(0) var<storage, read> flames: array<Flame>;
@group(1) @binding(1) var<storage, read> burnLights: array<BurnLight>;
@group(1) @binding(2) var sceneDepth: texture_depth_2d;
@group(1) @binding(3) var gritVolume: texture_3d<f32>;
@group(1) @binding(4) var gritSampler: sampler;

@group(1) @binding(5) var<storage, read> fires: array<FireBody>;
@group(2) @binding(0) var smallFire: texture_2d<f32>;

fn flameNoise4(at: vec3f, smoothed: f32) -> vec4f {
  return textureSampleLevel(gritVolume, gritSampler, at * ${f(L.grain)}, smoothed) * vec4f(vec3f(0.45), 1.7);
}
${FLAME_WGSL}
${SMALL_FIRE_WGSL}
${THROWN_LIGHT_WGSL}

struct FlameOut {
  @builtin(position) clip: vec4f,
  @location(0) @interpolate(flat) nth: u32,
  @location(1) @interpolate(flat) pixel: f32,
  @location(2) @interpolate(flat) strength: f32,
  @location(3) @interpolate(flat) grown: vec2f,
  @location(4) at: vec3f,
  @location(5) @interpolate(flat) divisor: f32,
}

fn grownBy(body: FireBody, pixel: f32) -> vec2f {
  let size = vec2f(body.half.w, body.made.z);
  let breathes = 1.0 + ${f(L.breathes)} * sin(frame.camera.w * 1.7 + body.middle.w * 31.0);
  return max(size * vec2f(1.0, breathes), vec2f(pixel * 0.75, pixel * 1.6)) / size;
}

fn wavering(own: f32) -> f32 {
  return flameWavers(${f(L.wavers)}, frame.camera.w * 7.1 + own * 31.0, frame.camera.w * 3.7 + own * 17.0) * flameWavers(${f(L.wavers * 0.6)}, frame.camera.w * 17.3 + own * 47.0, frame.camera.w * 5.9);
}

@vertex
fn flameVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> FlameOut {
  let nth = instance % ${FIRES_COUNTED}u;
  let body = fires[nth];
  let pixel = distance(body.middle.xyz, frame.camera.xyz) * pixelAngle();
  let grown = grownBy(body, pixel);
  let rises = normalize(body.middle.xyz);
  let along = fireAlong(rises);
  let bit = 1u << vertex;
  let corner = vec3f(f32((0x287au & bit) != 0u), f32((0x02afu & bit) != 0u), f32((0x31e3u & bit) != 0u)) * 2.0 - 1.0;
  let half = body.half.xyz * max(grown.x, grown.y);
  let world = body.middle.xyz + along * corner.x * half.x + rises * corner.y * half.y + cross(along, rises) * corner.z * half.z;
  var out: FlameOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  if (cutAway(body.middle.xyz)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.nth = nth;
  out.pixel = pixel;
  out.strength = min(1.0, 1.0 / (grown.x * max(grown.y, 1.0))) * wavering(body.middle.w);
  out.grown = grown;
  out.at = world;
  out.divisor = f32(instance / ${FIRES_COUNTED}u);
  return out;
}

struct FireRay {
  body: FireBody,
  rises: vec3f,
  way: vec3f,
  span: FireSpan,
  solid: f32,
  clears: f32,
}

fn rayInto(in: FlameOut, pixel: vec2f) -> FireRay {
  let ndc = vec2f(pixel.x / frame.screen.x * 2.0 - 1.0, 1.0 - pixel.y / frame.screen.y * 2.0);
  var body = fires[in.nth];
  fireGrown = in.grown;
  body.half = vec4f(body.half.xyz * max(in.grown.x, in.grown.y), body.half.w);
  let rises = normalize(body.middle.xyz);
  let way = normalize(in.at - frame.camera.xyz);
  let solid = metresTo(vec2i(pixel), ndc);
  let span = fireSpan(body, rises, frame.camera.xyz, way);
  return FireRay(body, rises, way, span, solid, smoothstep(${f(L.clearsEye[0])}, ${f(L.clearsEye[1])}, min(span.far, solid)));
}

@fragment
fn flameFragment(in: FlameOut) -> @location(0) vec4f {
  let ray = rayInto(in, in.clip.xy);
  if (min(ray.span.far, ray.solid) <= ray.span.near) {
    return vec4f(0.0);
  }
  let seen = fireSeen(ray.body, ray.rises, frame.camera.xyz, ray.way, ray.span, ray.solid, in.pixel, frame.camera.w);
  return vec4f(seen.rgb * in.strength, seen.a * min(in.strength, 1.0)) * ray.clears;
}

@fragment
fn smallFragment(in: FlameOut) -> @location(0) vec4f {
  let ray = rayInto(in, in.clip.xy * in.divisor);
  if (min(ray.span.far, ray.solid) <= ray.span.near) {
    return vec4f(vec2f(${f(FLAME.coldest)}), 0.0, ray.solid);
  }
  var felt = fireFelt(ray.body, ray.rises, frame.camera.xyz, ray.way, ray.span, ray.solid, in.pixel * in.divisor, frame.camera.w);
  felt.full -= (1.0 - ray.clears) * ${f(L.thinsAtEye)};
  felt.hot += (in.strength - 1.0) * ${f(L.wavesHeat)};
  return packedFire(felt, ray.solid);
}

struct EnlargeOut {
  @builtin(position) clip: vec4f,
  @location(0) @interpolate(flat) divisor: f32,
}

@vertex
fn enlargeVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) divisor: u32) -> EnlargeOut {
  return EnlargeOut(vec4f(vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0, 0.5, 1.0), f32(divisor));
}

@fragment
fn enlargeFragment(in: EnlargeOut) -> @location(0) vec4f {
  let small = in.clip.xy / in.divisor - 0.5;
  let corner = floor(small);
  let last = vec2i(ceil(frame.screen.xy / in.divisor)) - 1;
  var near: array<vec4f, 4>;
  var fullest = ${f(FLAME.coldest)};
  for (var nth = 0; nth < 4; nth++) {
    near[nth] = textureLoad(smallFire, clamp(vec2i(corner) + vec2i(nth & 1, nth >> 1u), vec2i(0), last), 0);
    fullest = max(fullest, near[nth].x);
  }
  if (fullest < ${f(FLAME.coldBelow)}) {
    return vec4f(0.0);
  }
  let ndc = vec2f(in.clip.x / frame.screen.x * 2.0 - 1.0, 1.0 - in.clip.y / frame.screen.y * 2.0);
  return fireBetween(near, small - corner, metresTo(vec2i(in.clip.xy), ndc));
}

struct SparkOut {
  @builtin(position) clip: vec4f,
  @location(0) on: vec2f,
  @location(1) @interpolate(flat) light: vec3f,
}

@vertex
fn sparkVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> SparkOut {
  let flame = flames[instance / ${SPARKS.each}u];
  let nth = f32(instance % ${SPARKS.each}u);
  let turn = frame.camera.w / ${f(SPARKS.seconds)} + nth * 0.618034 + flame.traits.x * 7.0;
  let life = fract(turn);
  let dice = fract(sin(vec3f(floor(turn) + nth * 17.0) * vec3f(12.9898, 78.233, 37.719) + flame.traits.x * 91.0) * 43758.5453);
  let up = normalize(flame.root.xyz);
  let east = eastOf(up);
  let angle = dice.z * 6.2831853 + life * (3.0 + 6.0 * dice.x);
  let strays = (east * cos(angle) + cross(up, east) * sin(angle)) * life * ${f(SPARKS.strays)} * flame.tip.w;
  let centre = mix(flame.root.xyz, flame.tip.xyz, dice.x) + (up + mix(flame.lean.xyz, flame.traits.yzw, life) * 0.6) * flame.tip.w * (0.1 + life * ${f(SPARKS.climbs)} * (0.5 + 0.5 * dice.y)) + strays;
  let pixel = distance(centre, frame.camera.xyz) * pixelAngle();
  let wide = max(${f(SPARKS.wide)}, pixel * 0.8);
  let corner = vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0;
  let toward = normalize(centre - frame.camera.xyz);
  let across = normalize(cross(toward, up) + vec3f(1e-6, 0.0, 0.0));
  let flies = step(0.45, dice.y) * step(${f(SPARKS.fromTall)}, flame.tip.w) * flame.lean.w;
  var out: SparkOut;
  out.clip = frame.viewProjection * vec4f(centre + (across * corner.x + cross(across, toward) * corner.y) * wide, 1.0);
  if (flies <= 0.0 || cutAway(centre)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.on = corner;
  out.light = mix(${vec3(FIRE_COLOURS.core)}, ${vec3(FIRE_COLOURS.tip)}, life) * ${f(SPARKS.gain)} * flies * (1.0 - life) * smoothstep(0.0, 0.08, life) * (${f(SPARKS.wide ** 2)} / (wide * wide)) * (1.0 - flame.traits.y);
  return out;
}

@fragment
fn sparkFragment(in: SparkOut) -> @location(0) vec4f {
  let depth = textureLoad(sceneDepth, vec2i(in.clip.xy), 0);
  let square = dot(in.on, in.on);
  return vec4f(in.light * exp(-square * 3.0) * step(depth, in.clip.z) * step(square, 1.0), 0.0);
}

struct BurnLightOut {
  @builtin(position) clip: vec4f,
  @location(0) @interpolate(flat) at: vec4f,
  @location(1) @interpolate(flat) traits: vec4f,
}

@vertex
fn burnLightVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) nth: u32) -> BurnLightOut {
  let light = burnLights[nth];
  var out: BurnLightOut;
  out.clip = coveringCorner(light.at.xyz, light.traits.x, vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0);
  if (cutAway(light.at.xyz)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.at = vec4f(light.at.xyz, light.at.w * wavering(0.37));
  out.traits = light.traits;
  return out;
}

@fragment
fn burnLightFragment(in: BurnLightOut) -> @location(0) vec4f {
  let seen = seenThrough(in.clip);
  let p = frame.camera.xyz + seen.direction * seen.limit;
  let facet = cross(dpdx(p), dpdy(p));
  let open = dot(skyAmbient(normalize(p), frame.sun.xyz), ${LUMA}) * ${f(L.light.outdoors)};
  let around = select(open, in.traits.z, in.traits.z > 0.0);
  let lit = surfaceLit(seen, p, facet, in.at.xyz, in.traits.x, in.traits.y, interleaved(in.clip.xy, frame.screen.z));
  return vec4f(brightened(${vec3(FIRE_COLOURS.body.map((channel, nth) => (channel + FIRE_COLOURS.core[nth]!) / 2))} * in.at.w * ${f(L.light.gain)} * lit, around), 0.0);
}
`;
