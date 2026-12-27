/** @central Scatters and draws the white butterflies of the sun's rays. The scatter pass keeps the spots that a ray may reach; the draw pass lets each drift along its ray, beats its wings and lights it by the sun that arrives where it flies. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { GRASS, type GrassLayout } from '../../world/grass-field.ts';
import { SUNWINGS as S } from '../../world/sunwings.ts';
import { biomeWgsl } from './biome.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { TREE_SHADE_WGSL } from './tree-shade.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';
import { WING_CORNERS_WGSL, WING_SHAPE_WGSL } from './wing-shape.wgsl.ts';

const TAU = 2 * Math.PI;

const SUNWING_STRUCT = `
struct Sunwing {
  home: vec4f,
  up: vec4f,
}

struct SunwingParams {
  patches: array<vec4i, ${GRASS.maxPatches}>,
  reference: vec4f,
}
`;

const IN_RAY_WGSL = `
${TREE_SHADE_WGSL}
fn inRay(p: vec3f) -> f32 {
  let lit = smoothstep(${S.ray.lit.map(f).join(', ')}, treeShadeWithin(p, ${f(S.ray.soft)}));
  if (lit <= 0.0) {
    return 0.0;
  }
  return lit * smoothstep(${S.ray.darkAround.map(f).join(', ')}, 1.0 - openAround(p, ${f(S.ray.spread)}));
}
`;

export function sunwingScatterWgsl(plan: PlanetPlan, layout: GrassLayout): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${biomeWgsl(plan)}
${SCATTER_HELPERS_WGSL}
${IN_RAY_WGSL}
${SUNWING_STRUCT}
@group(1) @binding(0) var<uniform> params: SunwingParams;
@group(1) @binding(1) var<storage, read_write> sunwings: array<Sunwing, ${layout.maxBlades}>;
@group(1) @binding(2) var<storage, read_write> drawArgs: array<atomic<u32>, 4>;

const PATCH_SIDE: u32 = ${layout.patchSide}u;
const CELL_UV = ${layout.cellUv};
const MAX_SUNWINGS: u32 = ${layout.maxBlades}u;
const SALT: u32 = ${layout.layer.salt}u;

@compute @workgroup_size(64)
fn scatter(@builtin(global_invocation_id) id: vec3u) {
  let perPatch = PATCH_SIDE * PATCH_SIDE;
  let patchIndex = id.x / perPatch;
  if (patchIndex >= u32(params.reference.w)) {
    return;
  }
  let tile = params.patches[patchIndex];
  let local = id.x % perPatch;
  let face = u32(tile.x);
  let cell = vec2i(tile.y + i32(local % PATCH_SIDE), tile.z + i32(local / PATCH_SIDE));
  let place = hash3(vec3i(cell, tile.x), SEED + 90u + SALT);
  let traits = hash3(vec3i(cell, tile.x), SEED + 91u + SALT);
  let direction = faceDirection(face, (f32(cell.x) + unitOf(place)) * CELL_UV - 1.0, (f32(cell.y) + unitOf(place >> 16u)) * CELL_UV - 1.0);
  if (dominantFace(direction) != face || unitOf(traits) > ${f(S.share)}) {
    return;
  }
  let root = groundPoint(direction);
  if (distance(root, params.reference.xyz) > ${f(layout.reachMetres)} || length(root) - PLANET_RADIUS < SEA_LEVEL) {
    return;
  }
  let home = root + direction * mix(${f(S.lowestMetres)}, ${f(S.highestMetres)}, pow(unitOf(traits >> 16u), ${f(S.staysLow)}));
  if (inRay(home) < ${f(S.ray.keptFrom)} || biomeAt(root, direction).meadow < ${f(S.greenest)}) {
    return;
  }
  let index = atomicAdd(&drawArgs[1], 1u);
  if (index >= MAX_SUNWINGS) {
    atomicSub(&drawArgs[1], 1u);
    return;
  }
  sunwings[index] = Sunwing(vec4f(home, unitOf(traits >> 8u)), vec4f(direction, unitOf(place >> 8u)));
}
`;
}

export function sunwingDrawWgsl(plan: PlanetPlan, layout: GrassLayout): string {
  const { layer } = layout;
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SCATTER_HELPERS_WGSL}
${IN_RAY_WGSL}
${SUNWING_STRUCT}
${WING_CORNERS_WGSL}
${WING_SHAPE_WGSL}
@group(1) @binding(0) var<storage, read> sunwings: array<Sunwing, ${layout.maxBlades}>;

struct SunwingOut {
  @builtin(position) clip: vec4f,
  @location(0) wing: vec2f,
  @location(1) @interpolate(flat) bright: f32,
}

fn flownTo(fly: Sunwing, seconds: f32) -> vec3f {
  let own = vec2f(fly.home.w, fly.up.w);
  let turn = seconds * ${f(TAU / S.drifts.seconds)};
  let sides = tangentBasis(frame.sun.xyz);
  let along = sin(turn * (0.7 + 0.6 * own.x) + own.y * ${f(TAU)}) * ${f(S.drifts.along)};
  let aside = vec2f(sin(turn * (1.7 + own.y) + own.x * ${f(TAU)}), cos(turn * (1.3 + own.x) + own.y * 40.0)) * ${f(S.drifts.aside)};
  let flutter = sin(seconds * (3.1 + 2.0 * own.x) + own.y * 50.0) * ${f(S.drifts.flutter)};
  return fly.home.xyz + frame.sun.xyz * along + sides * aside + fly.up.xyz * flutter;
}

@vertex
fn sunwingVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> SunwingOut {
  var out: SunwingOut;
  out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  let fly = sunwings[instance];
  let up = fly.up.xyz;
  let day = smoothstep(${f(S.showsAboveSun)}, ${f(S.fullAboveSun)}, dot(up, frame.sun.xyz));
  let near = 1.0 - smoothstep(${f(layer.fadeStart)}, ${f(layer.fadeEnd)}, distance(fly.home.xyz, frame.centre.xyz));
  let seconds = frame.camera.w;
  let centre = flownTo(fly, seconds);
  if (day * near <= 0.0 || cutAway(centre)) {
    return out;
  }
  let shown = day * near * inRay(fly.home.xyz);
  if (shown <= 0.0) {
    return out;
  }
  let own = fly.home.w;
  let motion = flownTo(fly, seconds + 0.1) - centre;
  let ahead = normalize(motion - up * dot(motion, up) * 0.6 + tangentBasis(up)[0] * 1e-5);
  let aside = normalize(cross(ahead, up));
  let over = cross(aside, ahead);
  let beat = seconds * ${f(S.flapsPerSecond * TAU)} * (0.8 + 0.4 * own) + own * 50.0;
  let lift = 0.4 + 0.9 * sin(beat);
  let side = select(-1.0, 1.0, vertex >= 6u);
  let corner = CORNERS[vertex % 6u];
  let away = distance(centre, frame.camera.xyz);
  let size = max(1.0, away * ${f(S.leastAngle / S.wingSpan)}) * (0.7 + 0.6 * fly.up.w) * sqrt(shown) * smoothstep(${S.hiddenNearEye.map(f).join(', ')}, away);
  let outward = (aside * side * cos(lift) + over * sin(lift)) * corner.y * ${f(S.wingSpan)};
  let world = centre + (ahead * corner.x * ${f(S.halfLength)} + outward) * size;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  out.wing = corner;
  out.bright = mix(${f(S.outsideRay)}, 1.0, treeShadeWithin(centre, ${f(S.ray.soft)})) * day;
  return out;
}

@fragment
fn sunwingFragment(in: SunwingOut) -> @location(0) vec4f {
  let inside = insideWing(in.wing);
  if (inside < 0.0) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let vein = smoothstep(0.04, 0.2, abs(fract(atan2(in.wing.x, in.wing.y + 0.05) * ${f(S.veins / Math.PI)}) - 0.5));
  let thin = mix(0.3, 1.0, vein) * mix(0.4, 1.0, smoothstep(0.0, 0.35, inside));
  return vec4f(${vec3([...S.light])} * in.bright * thin, 1.0);
}
`;
}
