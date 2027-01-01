/** @central How the meadow trees are drawn. A small compute step gives each tree its wind and its sunlight once, and every vertex of that tree uses them. The whole tree leans with its height, neighbouring twigs sway together, leaves flutter about their own root and hanging strands trail behind. Wind changes how far a thing moves and never how fast it beats: a beat is the clock times a constant, or a change of wind would throw every leaf to a new place. Pieces shrink into their root when a band of distance ends, when the lens comes too near, or when they would hide the being, so no leaf ever needs a cut-out and no corner is ever thrown out of the picture, which would drag a shard across it. Only trees around the line from the lens to the being may be drawn see-through, by their own fragment entry. It opens trunks before the being, thins green that hangs right before the lens, and never draws the inner side of wood, so a lens that passes through a trunk sees the forest beyond it and not a wall of bark. FOREST_LOOK holds the tunable parts. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { SETTLES_WGSL } from '../../mappings/geometry/index.ts';
import { landPlaceWgsl } from '../../world/land-place.ts';
import { biomeWgsl, broadNormalWgsl } from './biome.wgsl.ts';
import { SKY_FRAME } from '../../world/sky.ts';
import { barkHabit, livingTreeWgsl } from '../../mappings/textures/index.ts';
import { TREE_MATTERS, TREE_VERTEX, type TreeMatter } from '../../mesh/forest/tree-brush.ts';
import { FOREST_PAINT } from '../../world/forest-paint.ts';
import { KINDS, SHOWN_WGSL, TREE_KINDS } from '../../world/forest.ts';
import { SLOPE_WGSL } from '../../world/rooted.ts';
import { TREE_GROUND_WGSL } from '../../world/tree-ground.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { BROKEN_COLOUR_WGSL } from '../../world/broken-colour.ts';
import { PALETTE_BLEND_WGSL } from '../../world/palette-blend.ts';
import { IMPRESSION_REACH } from '../../world/impressionism.ts';
import { STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { THROUGH_LIGHT_WGSL } from '../../techniques/index.ts';
import { makesRoomWgsl } from './plant-motion.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { SIGHT_KEEPS_WGSL } from './sight-veil.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

export const FOREST_WIND = {
  leans: 0.75,
  rocks: 0.12,
  rockSeconds: 4.6,
  sways: 0.1,
  swaySeconds: 2.3,
  flutters: 0.5,
  flutterSeconds: 1.3,
  fluttersUntil: [16, 55],
  turnsSlowlyBelow: 0.8,
  hangs: 0.9,
  trails: 0.22,
  stillest: 0.12,
} as const;

export const FOREST_LOOK = {
  goneByLens: 0.75,
  clearOfLens: 2.1,
  greenGoneByLens: 1.1,
  greenClearOfLens: 2.4,
  clearsBeing: 0.75,
  clearedBy: 1.5,
  looksFor: 30,
  glow: { leaf: 1.15, moss: 0.5, strand: 0.75, frond: 0.8, bloom: 0.6 },
  wraps: 0.38,
  barkGreys: [1.02, 1, 0.93],
  moss: { dims: 0.5, keeps: 0.18 },
  driesLeaves: 0.5,
  eatenDark: 0.25,
  ages: [0.03, 0.28],
  veinDark: 0.2,
  leafShadeWide: 0.3,
  sunBounce: 0.16,
  ownHues: 7.31,
  groundWarmth: [1, 0.86, 0.62],
} as const;

const f = (value: number): string => value.toFixed(4);
const rgb = (colour: readonly number[]): string => `vec3f(${colour.map(f).join(', ')})`;
const listed = <T>(type: string, items: readonly T[], write: (item: T) => string): string => `array<${type}, ${items.length}>(${items.map(write).join(', ')})`;
const FIRST_SECONDS = 2 * Math.PI;

export const INSTANCE_FLOATS = 12;
export const STATE_FLOATS = 12;
export const STATE_GROUP = 64;

export const TREE_PLACEMENT_WGSL = `
${SLOPE_WGSL}
${TREE_GROUND_WGSL}
${SHOWN_WGSL}
${SETTLES_WGSL}
struct TreeInstance {
  foot: vec4f,
  ahead: vec4f,
  look: vec4f,
}

struct TreeIn {
  @location(0) root: vec3f,
  @location(1) offset: vec4f,
  @location(2) normal: vec4f,
  @location(3) paint: vec4f,
  @location(4) traits: vec4u,
}

const WOOD = ${TREE_MATTERS.indexOf('wood')}u;
const STRAND = ${TREE_MATTERS.indexOf('strand')}u;
const LEAF = ${TREE_MATTERS.indexOf('leaf')}u;
const BLOOM = ${TREE_MATTERS.indexOf('bloom')}u;
const MOSS_BLADE = ${TREE_MATTERS.indexOf('moss')}u;
const OFFSET_SPAN = ${f(TREE_VERTEX.offsetSpan)};
const BARK_SPAN = ${f(TREE_VERTEX.barkSpan)};

fn treeTurned(tree: TreeInstance, local: vec3f) -> vec3f {
  let up = normalize(tree.foot.xyz);
  return tree.ahead.xyz * local.x + up * local.y + cross(up, tree.ahead.xyz) * local.z;
}

fn treeScaled(tree: TreeInstance, local: vec3f) -> vec3f {
  return treeTurned(tree, local * vec3f(tree.look.x, 1.0, tree.look.x)) * tree.foot.w;
}

fn treeStands(tree: TreeInstance, local: vec3f) -> vec3f {
  let spot = local * vec3f(tree.look.x, 1.0, tree.look.x) * tree.foot.w;
  return tree.foot.xyz + treeTurned(tree, spot + vec3f(0.0, liftOn(slopeIn(tree.look.w), spot), 0.0));
}

fn treeOffset(tree: TreeInstance, in: TreeIn) -> vec3f {
  let offset = in.offset.xyz * OFFSET_SPAN;
  let matter = in.traits.x;
  return select(offset, sunkInto(offset, in.normal.w, standsIn(tree.look.y)), matter == WOOD);
}

fn bandSize(matter: u32, own: f32, share: f32) -> f32 {
  return select(smoothstep(own * 0.6, own * 0.6 + 0.4, share), step(0.5, share), matter == WOOD);
}
`;

const STATE_WGSL = `
struct TreeState {
  wind: vec4f,
  light: vec4f,
  place: vec4f,
}
`;

export function forestStateWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${biomeWgsl(plan)}
${broadNormalWgsl(plan.recipe)}
${landPlaceWgsl(plan, { alone: true })}
${STANDING_SHADOW_WGSL}
${WIND_WGSL}
${TREE_PLACEMENT_WGSL}
${STATE_WGSL}
@group(1) @binding(0) var<storage, read> trees: array<TreeInstance>;
@group(1) @binding(1) var<storage, read_write> states: array<TreeState>;
@group(1) @binding(2) var<uniform> counted: vec4u;

const TALL = ${listed('f32', TREE_KINDS, (kind) => f(KINDS[kind].tall))};

@compute @workgroup_size(${STATE_GROUP})
fn stateOfTrees(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= counted.x) {
    return;
  }
  let tree = trees[id.x];
  let up = normalize(tree.foot.xyz);
  let blown = blownAt(tree.foot.xyz, up, tree.ahead.xyz * ${f(FOREST_WIND.turnsSlowlyBelow)}, ${f(FOREST_WIND.stillest)});
  let top = TALL[u32(tree.look.z)] * tree.foot.w;
  let low = groundVisibility(tree.foot.xyz + up * 1.0, frame.sun.xyz, SHADOW_STEPS_FAR);
  let high = groundVisibility(tree.foot.xyz + up * top, frame.sun.xyz, SHADOW_STEPS_FAR);
  let land = landPlaceAt(up);
  states[id.x] = TreeState(vec4f(blown.toward, blown.bend), vec4f(low, high, 1.0 / top, 0.0), vec4f(land.damp, land.shaded, land.aged, 0.0));
}
`;
}

export function forestDrawWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SUN_VISIBILITY_WGSL}
${PALETTE_BLEND_WGSL}
${BROKEN_COLOUR_WGSL}
${INTERLEAVED_WGSL}
${SIGHT_KEEPS_WGSL}
${THROUGH_LIGHT_WGSL}
${livingTreeWgsl()}
${TREE_PLACEMENT_WGSL}
${STATE_WGSL}
@group(1) @binding(0) var<storage, read> trees: array<TreeInstance>;
@group(1) @binding(1) var<storage, read> states: array<TreeState>;
@group(1) @binding(2) var grit: texture_3d<f32>;
@group(1) @binding(3) var gritSampler: sampler;

const BARK_LIT = ${listed('vec3f', TREE_KINDS, (kind) => rgb(FOREST_PAINT[kind].bark[0]))};
const BARK_DEEP = ${listed('vec3f', TREE_KINDS, (kind) => rgb(FOREST_PAINT[kind].bark[1]))};
const MOSS_PAINT = ${listed('vec3f', TREE_KINDS, (kind) => rgb(FOREST_PAINT[kind].moss))};
const HABIT = ${listed('u32', TREE_KINDS, (kind) => barkHabit(FOREST_PAINT[kind].habit))};
const GLOW = ${listed('f32', TREE_MATTERS, (matter: TreeMatter) => f(matter === 'wood' ? 0 : FOREST_LOOK.glow[matter]))};
const GROUND_WARMTH = ${rgb(FOREST_LOOK.groundWarmth)};
const TINT_REACH = ${f(IMPRESSION_REACH.groundAwayFromSnow)};

struct TreeOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) paint: vec4f,
  @location(3) sunLight: vec3f,
  @location(4) local: vec3f,
  @location(5) traits: vec4f,
  @location(6) @interpolate(flat) kinds: vec2u,
  @location(7) aside: f32,
  @location(8) @interpolate(flat) land: vec3f,
}

fn swayOf(root: vec3f, tree: TreeInstance, state: TreeState) -> vec3f {
  let up = normalize(tree.foot.xyz);
  let share = clamp(root.y * tree.foot.w * state.light.z, 0.0, 1.3);
  let time = frame.camera.w;
  let phase = tree.ahead.w * 40.0 + dot(tree.foot.xyz, vec3f(0.11, 0.07, 0.13));
  let rock = sin(time * ${f(FIRST_SECONDS / FOREST_WIND.rockSeconds)} + phase) + 0.4 * sin(time * ${f((FIRST_SECONDS / FOREST_WIND.rockSeconds) * 2.3)} + phase * 1.7);
  let lean = state.wind.xyz * (state.wind.w * ${f(FOREST_WIND.leans)} * (1.0 + 0.35 * rock));
  let beat = time * ${f(FIRST_SECONDS / FOREST_WIND.swaySeconds)} + dot(root, vec3f(0.9, 0.5, 0.7)) + phase;
  let aside = cross(up, state.wind.xyz);
  let sway = (aside * sin(beat) + up * 0.45 * sin(beat * 1.37 + 1.0) + state.wind.xyz * cos(beat * 0.81)) * ${f(FOREST_WIND.sways)} * (0.3 + state.wind.w);
  return (lean + aside * rock * ${f(FOREST_WIND.rocks)} * state.wind.w) * share * share + sway * share * smoothstep(0.25, 1.0, share + 0.2 * length(root.xz) * 0.3);
}

fn flutterOf(offset: vec3f, own: f32, matter: u32, away: f32, state: TreeState) -> vec3f {
  if (matter == WOOD || matter == MOSS_BLADE) {
    return offset;
  }
  let calm = 1.0 - smoothstep(${f(FOREST_WIND.fluttersUntil[0])}, ${f(FOREST_WIND.fluttersUntil[1])}, away);
  let beat = frame.camera.w * ${f(FIRST_SECONDS / FOREST_WIND.flutterSeconds)};
  let turn = ${f(FOREST_WIND.flutters)} * state.wind.w * calm * (sin(beat + own * 47.0) + 0.45 * sin(beat * 1.71 + own * 83.0));
  let axis = normalize(vec3f(sin(own * 31.0), 0.4, cos(own * 53.0)));
  return offset + cross(axis, offset) * turn;
}

fn hangOf(swing: f32, along: f32, own: f32, state: TreeState, up: vec3f) -> vec3f {
  let beat = frame.camera.w * 1.9 - along * 2.4 + own * 6.3;
  let pushed = state.wind.xyz * (state.wind.w * (0.55 + 0.45 * sin(beat)));
  let trailing = cross(up, state.wind.xyz) * sin(beat * 0.73 + own * 9.0) * ${f(FOREST_WIND.trails)};
  return (pushed + trailing * (0.3 + state.wind.w)) * swing * sqrt(swing) * ${f(FOREST_WIND.hangs)} * 2.0;
}

${makesRoomWgsl(FOREST_LOOK)}
fn keptFromSight(root: vec3f, matter: u32) -> f32 {
  if (matter == WOOD) {
    return 1.0;
  }
  return roomLeftAt(root, frame.camera.xyz, frame.walker.xyz + normalize(frame.walker.xyz) * 0.9);
}

@vertex
fn treeVertex(in: TreeIn, @builtin(instance_index) index: u32) -> TreeOut {
  var tree = trees[index];
  let state = states[index];
  let matter = in.traits.x;
  let own = in.paint.a;
  let up = normalize(tree.foot.xyz);
  let rest = treeStands(tree, in.root);
  let root = rest + swayOf(in.root, tree, state);
  let offset = treeScaled(tree, flutterOf(treeOffset(tree, in), fract(own + tree.ahead.w), matter, distance(rest, frame.camera.xyz), state)) + hangOf(select(in.offset.w, 0.0, matter == WOOD), f32(in.traits.z) / 255.0, own, state, up);
  let size = bandSize(matter, own, shareIn(tree.look.y)) * keptFromSight(root, matter) * select(1.0, 0.0, cutAway(root));
  let world = root + offset * size;
  var out: TreeOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  out.world = world;
  out.normal = treeTurned(tree, in.normal.xyz);
  out.local = in.root + in.offset.xyz * OFFSET_SPAN + vec3f(tree.ahead.w * 60.0);
  out.traits = vec4f(vec3f(in.traits.yzw) / 255.0, own);
  out.aside = in.normal.w;
  out.land = state.place.xyz;
  out.kinds = vec2u(matter, u32(tree.look.z));
  let open = mix(state.light.x, state.light.y, clamp(in.root.y * tree.foot.w * state.light.z, 0.0, 1.0));
  let leafLit = select(treeShadeWithin(rest + frame.sun.xyz * 0.35, ${f(FOREST_LOOK.leafShadeWide)}), 1.0, matter == WOOD);
  out.sunLight = sunLightAt(root, frame.sun.xyz, frame.sun.w) * open * leafLit * cloudShade(root) * mix(vec3f(1.0), frame.lightTint.rgb, TINT_REACH);
  let paint = in.paint.rgb * in.paint.rgb;
  out.paint = vec4f(select(brokenInstance(paint, fract(own + tree.ahead.w), fract(tree.ahead.w * ${f(FOREST_LOOK.ownHues)}) * 8.0), vec3f((in.paint.rg * 2.0 - 1.0) * in.paint.b, in.offset.w * BARK_SPAN), matter == WOOD), (in.root.y + in.offset.y * OFFSET_SPAN) * tree.foot.w);
  return out;
}

@diagnostic(off, derivative_uniformity)
fn barkOf(in: TreeOut, up: vec3f) -> LivingWood {
  let kind = in.kinds.y;
  let n = normalize(in.normal);
  let spot = limbSpot(in.paint.xyz + in.traits.w * 90.0, 1.0);
  let grey = vec3f(dot(BARK_LIT[kind], vec3f(0.3, 0.6, 0.1))) * ${rgb(FOREST_LOOK.barkGreys)};
  return livingWood(spot, WoodPaint(BARK_DEEP[kind], BARK_LIT[kind], grey, MOSS_PAINT[kind] * ${f(FOREST_LOOK.moss.dims)}, in.traits.z * ${f(FOREST_LOOK.moss.keeps)}, HABIT[kind]), Stance(n, dpdxFine(in.world), dpdyFine(in.world), dot(n, up), in.paint.w, 1.0, in.land.x, shadedSide(n, up, ${rgb(SKY_FRAME.axis)}, in.land.y), smoothstep(${FOREST_LOOK.ages.map(f).join(', ')}, length(in.paint.xy))));
}

@diagnostic(off, derivative_uniformity)
fn leafWorn(in: TreeOut) -> LivingLeaf {
  let age = leafAge(in.traits.w, 0.2 + 0.4 * in.land.z + ${f(FOREST_LOOK.driesLeaves)} * max(-in.land.x, 0.0));
  let place = leafPlaceOf(vec2f(in.aside, in.traits.y), in.world, normalize(in.normal), in.traits.w);
  if (in.kinds.x == BLOOM) {
    return livingPetal(place, 0.5 * age);
  }
  if (in.kinds.x == LEAF) {
    return livingLeaf(place, age);
  }
  return livingNeedle(place, 0.6 * age);
}

fn litTree(in: TreeOut) -> vec4f {
  let up = normalize(in.world);
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - in.world);
  let open = in.traits.x;
  let ambient = skyFacing(normalize(in.normal), up, sun) * mix(vec3f(1.0), frame.shadeTint.rgb, TINT_REACH) * open;
  let bounced = in.sunLight * ${f(FOREST_LOOK.sunBounce)} * max(dot(up, sun), 0.0) * open;
  if (in.kinds.x == WOOD) {
    let skin = barkOf(in, up);
    let n = skin.normal;
    let shade = treeShade(in.world + normalize(in.normal) * 0.06) * passingShade(in.world, sun);
    let lit = in.sunLight * shade * (clamp((dot(n, sun) + 0.12) / 1.12, 0.0, 1.0) + barkRim(skin, view, sun));
    return vec4f(skin.paint * (lit + ambient * skin.open * (0.65 + 0.45 * dot(n, up)) + bounced * GROUND_WARMTH * (0.6 - 0.4 * dot(n, up))), 1.0);
  }
  let worn = leafWorn(in);
  let n = worn.normal;
  let wrap = clamp((dot(n, sun) + ${f(FOREST_LOOK.wraps)}) / ${f(1 + FOREST_LOOK.wraps)}, 0.0, 1.0);
  let through = shinesThrough(dot(-view, sun), 4.0) * GLOW[in.kinds.x];
  let color = wornPaint(worn, in.paint.rgb) * select(1.0, ${f(FOREST_LOOK.eatenDark)}, worn.aged.isEaten) * (1.0 - ${f(FOREST_LOOK.veinDark)} * (1.0 - in.traits.y));
  let glowing = color * vec3f(1.12, 1.08, 0.6);
  return vec4f(color * (in.sunLight * wrap + ambient * (0.75 + 0.35 * dot(n, up)) + bounced) + glowing * in.sunLight * through, 1.0);
}

fn veilAt(world: vec3f) -> f32 {
  return sightKeeps(world, frame.camera.xyz, frame.walker.xyz, normalize(frame.walker.xyz));
}

fn greenAt(world: vec3f) -> f32 {
  return smoothstep(${f(FOREST_LOOK.greenGoneByLens)}, ${f(FOREST_LOOK.greenClearOfLens)}, distance(world, frame.camera.xyz));
}

@fragment
fn treeFragment(in: TreeOut) -> @location(0) vec4f {
  return litTree(in);
}

@diagnostic(off, derivative_uniformity)
@fragment
fn veilFragment(in: TreeOut, @builtin(front_facing) isInnerSide: bool) -> @location(0) vec4f {
  let isWood = in.kinds.x == WOOD;
  let kept = select(greenAt(in.world), veilAt(in.world), isWood);
  if ((isWood && isInnerSide) || kept < interleaved(in.clip.xy, frame.screen.z % 64.0)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  return litTree(in);
}
`;
}
