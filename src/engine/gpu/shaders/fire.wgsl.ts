/** @central Draws everything that burns, from a wick to a burning body: each flame as the box it stands in, through which mappings/fire walks a ray as far as the first solid thing, then the sparks it throws, and the light of what burns and moves on the surfaces round it. A flame smaller than a pixel is drawn a pixel wide and that much fainter, so a far fire keeps its strength and never flickers out. Light is added and a large flame hides a little of what is behind it; the mark of the being in the picture stays as it was. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { FIRE_COLOURS, FLAME_WGSL, SPARKS } from '../../mappings/fire/index.ts';
import { FLAME_LIGHT_WGSL, PIXEL_ANGLE_WGSL } from '../../techniques/index.ts';
import { LAMP_LIGHT_REACH as R } from '../../world/lamp-lights.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { INTERLEAVED_WGSL, UNPROJECT_WGSL } from './screen.wgsl.ts';
import { THROWN_LIGHT_WGSL } from './thrown-light.wgsl.ts';
import { f, LUMA, vec3 } from './wgsl-values.ts';

export const FIRE_LOOK = {
  grain: 0.25,
  wavers: 0.13,
  clearsEye: [0.12, 0.5],
  light: { gain: 0.7, reach: 9, brightest: 9, outdoors: R.surfaceShare },
} as const;

export const BOX_CORNERS = 14;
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

fn flameNoise(at: vec3f) -> f32 {
  return textureSampleLevel(gritVolume, gritSampler, at * ${f(L.grain)}, 0.0).w * 1.7;
}
${FLAME_WGSL}
${THROWN_LIGHT_WGSL}

struct FlameOut {
  @builtin(position) clip: vec4f,
  @location(0) @interpolate(flat) nth: u32,
  @location(1) @interpolate(flat) pixel: f32,
  @location(2) @interpolate(flat) strength: f32,
  @location(3) @interpolate(flat) grown: vec2f,
  @location(4) at: vec3f,
}

fn grownBy(flame: Flame, pixel: f32) -> vec2f {
  return max(vec2f(flame.root.w, flame.tip.w), vec2f(pixel * 0.75, pixel * 1.6));
}

fn grownFlame(flame: Flame, grown: vec2f) -> Flame {
  return Flame(vec4f(flame.root.xyz, grown.x), vec4f(flame.tip.xyz, grown.y), flame.lean, flame.traits);
}

fn wavering(own: f32) -> f32 {
  return flameWavers(${f(L.wavers)}, frame.camera.w * 7.1 + own * 31.0, frame.camera.w * 3.7 + own * 17.0) * flameWavers(${f(L.wavers * 0.6)}, frame.camera.w * 17.3 + own * 47.0, frame.camera.w * 5.9);
}

@vertex
fn flameVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) nth: u32) -> FlameOut {
  let own = flames[nth];
  let far = distance(own.root.xyz, frame.camera.xyz);
  let pixel = far * pixelAngle();
  let grown = grownBy(own, pixel);
  let flame = grownFlame(own, grown);
  let box = flameFrame(flame, flameRises(flame));
  let bit = 1u << vertex;
  let corner = vec3f(f32((0x287au & bit) != 0u), f32((0x02afu & bit) != 0u), f32((0x31e3u & bit) != 0u)) * 2.0 - 1.0;
  let world = box.middle + box.along * corner.x * box.half.x + box.rises * corner.y * box.half.y + box.aside * corner.z * box.half.z;
  var out: FlameOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  if (cutAway(own.root.xyz)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.nth = nth;
  out.pixel = pixel;
  out.strength = own.root.w * own.tip.w / (grown.x * grown.y) * wavering(own.traits.x) * (1.0 - own.traits.y);
  out.grown = grown;
  out.at = world;
  return out;
}

@fragment
fn flameFragment(in: FlameOut) -> @location(0) vec4f {
  let way = normalize(in.at - frame.camera.xyz);
  let ndc = vec2f(in.clip.x / frame.screen.x * 2.0 - 1.0, 1.0 - in.clip.y / frame.screen.y * 2.0);
  let flame = grownFlame(flames[in.nth], in.grown);
  let rises = flameRises(flame);
  var span = flameSpan(flameFrame(flame, rises), frame.camera.xyz, way);
  span.y = min(span.y, metresTo(vec2i(in.clip.xy), ndc));
  if (span.y <= span.x) {
    return vec4f(0.0);
  }
  let seen = flameSeen(flame, rises, frame.camera.xyz, way, span, in.pixel, frame.camera.w, interleaved(in.clip.xy, frame.screen.z));
  return seen * in.strength * smoothstep(${f(L.clearsEye[0])}, ${f(L.clearsEye[1])}, span.y);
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
  let angle = dice.z * 6.2831853 + life * 3.0;
  let strays = (east * cos(angle) + cross(up, east) * sin(angle)) * life * ${f(SPARKS.strays)} * flame.tip.w;
  let centre = mix(flame.root.xyz, flame.tip.xyz, dice.x) + flameRises(flame) * flame.tip.w * (0.1 + life * ${f(SPARKS.climbs)} * (0.5 + 0.5 * dice.y)) + strays;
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
  out.at = vec4f(light.at.xyz, light.at.w * wavering(0.37) * mix(1.0, frame.midnightDark.w, light.traits.w));
  out.traits = light.traits;
  return out;
}

@fragment
fn burnLightFragment(in: BurnLightOut) -> @location(0) vec4f {
  let seen = seenThrough(in.clip);
  let p = frame.camera.xyz + seen.direction * seen.limit;
  let facet = cross(dpdx(p), dpdy(p));
  let open = dot(skyAmbient(normalize(p), frame.sun.xyz), ${LUMA}) * ${f(L.light.outdoors)};
  let around = max(select(open, in.traits.z, in.traits.z > 0.0), ${f(R.leastAmbient)});
  let lit = surfaceLit(seen, p, facet, in.at.xyz, in.traits.x, in.traits.y, around, interleaved(in.clip.xy, frame.screen.z));
  return vec4f(min(${vec3(FIRE_COLOURS.body.map((channel, nth) => (channel + FIRE_COLOURS.core[nth]!) / 2))} * in.at.w * ${f(L.light.gain)} * lit, vec3f(${f(L.light.brightest)})), 0.0);
}
`;
