/** @central How a grove looks from hundreds of metres away: one picture that turns to the eye, on which a few trees of one kind stand side by side. Each has a trunk and a crown, a cone for the pines and a round head for the others, whose edge is torn like leaves. The groves come in as dots where the trees that are grown one by one end, unless those are not grown yet, for then a grove stands in for them however near it is; and they go out as dots at the farthest reach. */
import { PALETTE_BLEND_WGSL } from '../../world/palette-blend.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { FAR_WOODS, WOODS } from '../../world/woodland/index.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { WOOD_PAINT } from './wood-plants.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';
import { WOODLAND_WGSL } from './woodland.wgsl.ts';

export const FAR_WOODS_LOOK = {
  trees: 3, spreads: 4.2, fuller: 1.3, slimmest: 0.15, shortest: 0.62, torn: [0.62, 0.62], leaf: 0.75, clump: 0.3, tiers: 7, sawn: 0.3, trunk: 0.16, bark: [0.05, 0.036, 0.026],
  comesIn: [WOODS.reach.standing - 45, WOODS.reach.standing - 5], goesOut: [FAR_WOODS.within * 0.88, FAR_WOODS.within], deep: 0.45, varies: 0.5,
} as const;

export const GROVE_FLOATS = 12;
export const GROVE_TRAITS = { at: 11, alone: 1, standsIn: 2 } as const;
export const GROVE_POINTS = 6;

const L = FAR_WOODS_LOOK;

export const farWoodsWgsl = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SUN_VISIBILITY_WGSL}
${PALETTE_BLEND_WGSL}
${WOODLAND_WGSL}
${INTERLEAVED_WGSL}

struct Grove {
  foot: vec4f,
  paint: vec4f,
  shape: vec4f,
}

@group(1) @binding(0) var<storage, read> groves: array<Grove>;

struct GroveOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) part: vec2f,
  @location(2) @interpolate(flat) grove: u32,
  @location(3) @interpolate(flat) sunLight: vec3f,
  @location(4) @interpolate(flat) shown: f32,
}

fn isAlone(shape: vec4f) -> f32 {
  return f32(u32(shape.w) & ${GROVE_TRAITS.alone}u);
}

fn standsIn(shape: vec4f) -> f32 {
  return f32((u32(shape.w) & ${GROVE_TRAITS.standsIn}u) / ${GROVE_TRAITS.standsIn}u);
}

fn crownWide(shape: vec4f, tall: f32) -> f32 {
  return max(shape.x, ${f(L.slimmest)} * tall) * ${f(L.fuller)};
}

@vertex
fn groveVertex(@builtin(vertex_index) index: u32, @builtin(instance_index) instance: u32) -> GroveOut {
  let grove = groves[instance];
  let up = normalize(grove.foot.xyz);
  let tall = grove.foot.w;
  let middle = grove.foot.xyz + up * tall * 0.5;
  let toEye = normalize(frame.camera.xyz - middle);
  let right = normalize(cross(up, toEye) + frame.skyAcross.xyz * 1e-4);
  let rise = normalize(cross(toEye, right));
  let level = clamp(dot(rise, up), 0.0, 1.0);
  let wide = crownWide(grove.shape, tall);
  let half = vec2f(${f(L.spreads)} * (1.0 - isAlone(grove.shape)) + wide, 0.5 * tall * level + wide * sqrt(max(1.0 - level * level, 0.0)));
  var corners = array<vec2f, ${GROVE_POINTS}>(vec2f(-1.0, 0.0), vec2f(1.0, 0.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0));
  let corner = corners[index];
  let world = middle + right * corner.x * half.x + rise * (corner.y * 2.0 - 1.0) * half.y;
  let metres = distance(up, normalize(frame.camera.xyz)) * length(grove.foot.xyz);
  let shown = max(standsIn(grove.shape), smoothstep(${f(L.comesIn[0])}, ${f(L.comesIn[1])}, metres)) * (1.0 - smoothstep(${f(L.goesOut[0])}, ${f(L.goesOut[1])}, metres));
  let clip = select(frame.viewProjection * vec4f(world, 1.0), vec4f(0.0, 0.0, 2.0, 1.0), shown <= 0.0);
  return GroveOut(clip, world, vec2f(corner.x * half.x, corner.y), instance, sunLightAt(middle, frame.sun.xyz, frame.sun.w) * frame.lightTint.rgb, shown);
}

fn ownOf(own: f32, turn: f32) -> vec3f {
  return fract(vec3f(own * 71.7, own * 37.3, own * 113.9) + turn * vec3f(0.618034, 0.754878, 0.569840));
}

fn crownHalf(shape: vec4f, rise: f32) -> f32 {
  let share = clamp((rise - shape.y) / (1.0 - shape.y), 0.0, 1.0);
  let isCrown = step(shape.y, rise) * step(rise, 1.0);
  let cone = (1.0 - share) * (1.0 - ${f(L.sawn)} * fract(share * ${f(L.tiers)}));
  let head = sqrt(max(4.0 * share * (1.0 - share), 0.0));
  return isCrown * mix(head, cone, shape.z);
}

@fragment
fn groveLight(in: GroveOut) -> @location(0) vec4f {
  let grove = groves[in.grove];
  let own = grove.paint.a;
  let wide = crownWide(grove.shape, grove.foot.w);
  let leafed = vec3f(in.part.x, in.part.y * grove.foot.w, own * 400.0);
  let clumped = gradientNoise3(leafed / max(${f(L.clump)} * wide, ${f(L.leaf)}), 611u);
  let leafy = clamp(0.5 + 0.6 * clumped + 0.4 * gradientNoise3(leafed / ${f(L.leaf)}, 612u), 0.0, 1.0);
  let trees = select(${L.trees}, 1, isAlone(grove.shape) > 0.5);
  var found = vec4f(0.0);
  for (var tree = 0; tree < min(trees, ${L.trees}); tree++) {
    let owns = ownOf(own, f32(tree));
    let rise = in.part.y / mix(${f(L.shortest)}, 1.0, select(owns.x, 1.0, tree == 0));
    let aside = in.part.x - (owns.y * 2.0 - 1.0) * ${f(L.spreads)} * (1.0 - isAlone(grove.shape));
    let reach = crownHalf(grove.shape, rise) * wide * (${f(L.torn[0])} + ${f(L.torn[1])} * leafy);
    if (abs(aside) < reach) {
      found = vec4f(aside / wide, rise, owns.z, 2.0);
      break;
    }
    if (abs(aside) < ${f(L.trunk)} && rise < 0.9 && found.w < 1.0) {
      found = vec4f(aside / ${f(L.trunk)}, rise, owns.z, 1.0);
    }
  }
  if (found.w < 1.0 || cutAway(in.world) || in.shown < interleaved(in.clip.xy, frame.screen.z % 64.0)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let sun = frame.sun.xyz;
  let up = normalize(grove.foot.xyz);
  let toEye = normalize(frame.camera.xyz - in.world);
  let right = normalize(cross(up, toEye) + frame.skyAcross.xyz * 1e-4);
  let round = clamp(found.x, -1.0, 1.0);
  let n = normalize(right * round + toEye * sqrt(max(1.0 - round * round, 0.0)) + up * (0.5 + 0.8 * (leafy - 0.5)));
  let isLeaf = found.w > 1.5;
  let varied = 1.0 + ${f(L.varies)} * (found.z - 0.5);
  let paint = select(${vec3(L.bark)}, grove.paint.rgb * varied, isLeaf);
  let open = mix(${f(L.deep)}, 1.0, leafy * mix(0.5, 1.0, found.y));
  let againstSun = max(dot(-toEye, sun), 0.0);
  let through = select(vec3f(0.0), throughLeaf(againstSun), isLeaf);
  let warmed = paint * select(vec3f(0.0), ${vec3(WOOD_PAINT.warms.leaf)}, isLeaf);
  let behind = max(dot(-n, sun), 0.0) * 0.75 + 0.25;
  let sunLight = in.sunLight * passingShade(in.world, sun) * open;
  let light = sunLight * (paint * wrapped(dot(n, sun)) + warmed * behind * ${f(WOOD_PAINT.behind)} + paint * through + paint * bouncedLight(dot(n, up), dot(up, sun)));
  return vec4f(light + skyFacing(n, up, sun) * frame.shadeTint.rgb * paint * open, 1.0);
}
`;
