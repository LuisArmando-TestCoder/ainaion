/** @central How the woods of a planet are drawn. Leaves have no mesh: each is one small folded blade that the vertex step bends out of a stored row. A plant far away shows only the first of its leaves, each made larger, so it keeps its shape and its colour while it costs little. A small compute step gives every plant its wind and its sunlight once. The painting is the meadow's, from woodland.wgsl.ts, and an old tree's crown is bent to the room that its neighbours leave it. */
import { MATTER, SHAPE } from '../../mesh/woodland/parts.ts';
import { PALETTE_BLEND_WGSL } from '../../world/palette-blend.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { CROWN_ROOM, OLD_TREE } from '../../world/woodland/index.ts';
import { STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { makesRoomWgsl, partingWgsl, PLANT_GAITS } from './plant-motion.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { TREE_SHADE, TREE_SHADE_LENS } from './tree-shade.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';
import { WOODLAND_WGSL } from './woodland.wgsl.ts';

export const WOOD_PAINT = {
  leans: 0.11, rocks: 0.35, flutters: 0.16, droops: 0.22, folds: 0.35, stillest: 0.12, comesOver: 0.2, fewerGrow: 0.6, tallest: 12,
  mossy: { bark: 0.14, stone: 0.42 }, moss: [0.1, 0.115, 0.016], bark: { furrow: 0.55, ridge: 1.1, relief: 0.075 }, detailUntil: 26,
  warms: { leaf: [1.75, 1.3, 0.35], petal: [1.1, 0.95, 0.9] }, behind: 0.42, openSky: [0.16, 0.84], deepSun: 0.4,
  room: { clearsBeing: 0.75, clearedBy: 1.5, goneByLens: 0.25, clearOfLens: 0.8, looksFor: 30 }, parts: { chest: 0.9, fullBy: 1.1, bows: 0.45, limber: 3 }, caneGone: 0.5, shadeWide: 0.3,
} as const;

export const WOOD_INSTANCE_FLOATS = 12;
export const WOOD_STATE_FLOATS = 12;
export const WOOD_STATE_GROUP = 64;
export const CROWN_FLOATS = CROWN_ROOM.sectors;

const P = WOOD_PAINT;

const INSTANCE_WGSL = `
struct WoodPlant {
  foot: vec4f,
  ahead: vec4f,
  look: vec4f,
}
`;

const PLACED_WGSL = `
${INSTANCE_WGSL}
struct Leaf {
  at: vec4f,
  along: vec4f,
  normal: vec4f,
  paint: vec4f,
}

fn woodTurned(plant: WoodPlant, local: vec3f) -> vec3f {
  let up = normalize(plant.foot.xyz);
  return plant.ahead.xyz * local.x + up * local.y + cross(up, plant.ahead.xyz) * local.z;
}

fn crownReach(crown: i32, angle: f32) -> f32 {
  let place = fract(angle / ${f(2 * Math.PI)} + 1.0) * ${f(CROWN_ROOM.sectors)};
  let low = u32(place) % ${CROWN_ROOM.sectors}u;
  let first = u32(crown) * ${CROWN_ROOM.sectors}u;
  return mix(crowns[first + low], crowns[first + (low + 1u) % ${CROWN_ROOM.sectors}u], fract(place)) / ${f(OLD_TREE.crown)};
}

fn withinCrown(plant: WoodPlant, local: vec3f) -> vec3f {
  let crown = i32(plant.look.y);
  if (crown < 0) {
    return local;
  }
  let out = smoothstep(${f(OLD_TREE.tall * OLD_TREE.trunkUntil)}, ${f(OLD_TREE.tall * (OLD_TREE.trunkUntil + 0.12))}, local.y) * smoothstep(0.5, 1.2, length(local.xz));
  let squeezed = mix(1.0, crownReach(crown, atan2(local.z, local.x)), out);
  return vec3f(local.x * squeezed, local.y, local.z * squeezed);
}

fn restOf(plant: WoodPlant, local: vec3f) -> vec3f {
  return plant.foot.xyz + woodTurned(plant, withinCrown(plant, local)) * plant.foot.w;
}

override LEAF_POINTS: u32 = 12u;

fn leafCorner(corner: u32, shape: u32) -> vec2f {
  if (LEAF_POINTS == 6u) {
    let plain = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(0.5, 0.5), vec2f(0.5, -0.5), vec2f(0.5, 0.5), vec2f(1.0, 0.0), vec2f(0.5, -0.5));
    return plain[corner];
  }
  let order = array<u32, 12>(0u, 1u, 5u, 1u, 2u, 5u, 5u, 2u, 4u, 2u, 3u, 4u);
  var rim = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(0.3, 0.5), vec2f(0.68, 0.38), vec2f(1.0, 0.0), vec2f(0.68, -0.38), vec2f(0.3, -0.5));
  if (shape == ${SHAPE.blade}u) {
    rim = array<vec2f, 6>(vec2f(0.0, 0.4), vec2f(0.35, 0.5), vec2f(0.75, 0.32), vec2f(1.0, 0.0), vec2f(0.75, -0.32), vec2f(0.35, -0.5));
  }
  if (shape == ${SHAPE.petal}u) {
    rim = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(0.45, 0.4), vec2f(0.8, 0.45), vec2f(1.0, 0.0), vec2f(0.8, -0.45), vec2f(0.45, -0.4));
  }
  return rim[order[corner]];
}

fn leafSize(plant: WoodPlant, leaf: u32) -> f32 {
  let rank = (f32(leaf) - plant.look.z) / plant.look.w;
  return (1.0 - smoothstep(plant.look.x * ${f(1 - P.comesOver)}, plant.look.x, rank + 1e-5) * step(plant.look.x, 0.999)) * pow(max(plant.look.x, 1e-3), ${f(-P.fewerGrow)});
}
`;

const BENDING_WGSL = `
struct PlantState {
  wind: vec4f,
  light: vec4f,
  sunLight: vec4f,
}
`;

export function woodStateWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${STANDING_SHADOW_WGSL}
${WIND_WGSL}
${INSTANCE_WGSL}
${BENDING_WGSL}
@group(1) @binding(0) var<storage, read> plants: array<WoodPlant>;
@group(1) @binding(1) var<storage, read_write> states: array<PlantState>;
@group(1) @binding(2) var<uniform> counted: vec4u;

@compute @workgroup_size(${WOOD_STATE_GROUP})
fn stateOfPlants(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= counted.x) {
    return;
  }
  let foot = plants[id.x].foot.xyz;
  let up = normalize(foot);
  let flow = windOver(foot);
  let across = flow - up * dot(flow, up);
  let speed = length(across);
  let toward = normalize(across + plants[id.x].ahead.xyz * exp(-speed) + up * 1e-4);
  let low = groundVisibility(foot + up * 0.4, frame.sun.xyz, SHADOW_STEPS_FAR);
  let high = groundVisibility(foot + up * ${f(P.tallest)}, frame.sun.xyz, SHADOW_STEPS_FAR);
  states[id.x] = PlantState(vec4f(toward, max(windBend(speed), ${f(P.stillest)})), vec4f(low, high, 0.0, 0.0), vec4f(sunLightAt(foot + up * ${f(P.tallest / 2)}, frame.sun.xyz, frame.sun.w) * frame.lightTint.rgb, 0.0));
}
`;
}

export function woodDrawWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SUN_VISIBILITY_WGSL}
${PALETTE_BLEND_WGSL}
${WOODLAND_WGSL}
${makesRoomWgsl(P.room)}
${partingWgsl(PLANT_GAITS.bush)}
@group(1) @binding(0) var<storage, read> plants: array<WoodPlant>;
@group(1) @binding(1) var<storage, read> states: array<PlantState>;
@group(1) @binding(2) var<storage, read> crowns: array<f32>;
@group(1) @binding(3) var<storage, read> leaves: array<Leaf>;
${PLACED_WGSL}
${BENDING_WGSL}

struct LeafOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) part: vec2f,
  @location(3) sunLight: vec3f,
  @location(4) @interpolate(flat) paint: vec4f,
}

struct SolidOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) paint: vec3f,
  @location(3) grain: vec3f,
  @location(4) sunLight: vec3f,
  @location(5) @interpolate(flat) matter: u32,
}

fn bentBy(state: PlantState, plant: WoodPlant, metresUp: f32) -> vec3f {
  let rock = sin(frame.camera.w * 1.4 + plant.ahead.w * 40.0) + 0.4 * sin(frame.camera.w * 3.1 + plant.ahead.w * 70.0);
  let up = normalize(plant.foot.xyz);
  let lean = metresUp * metresUp / (metresUp + 3.0) * state.wind.w * ${f(P.leans)};
  return (state.wind.xyz * (1.0 + ${f(P.rocks)} * rock) + cross(up, state.wind.xyz) * 0.3 * rock) * lean;
}

fn asideFor(root: vec3f, up: vec3f, metresUp: f32, sways: f32) -> vec3f {
  let aside = partFrom(frame.walker.xyz + normalize(frame.walker.xyz) * ${f(P.parts.chest)}, root, up);
  return (aside - up * length(aside) * ${f(P.parts.bows)}) * min(sways * ${f(P.parts.limber)}, 1.0) * clamp(metresUp / ${f(P.parts.fullBy)}, 0.0, 1.0);
}

fn lightOn(state: PlantState, metresUp: f32) -> vec3f {
  return state.sunLight.rgb * mix(state.light.x, state.light.y, clamp(metresUp / ${f(P.tallest)}, 0.0, 1.0));
}

@vertex
fn leafVertex(@builtin(vertex_index) index: u32, @builtin(instance_index) instance: u32) -> LeafOut {
  let plant = plants[instance];
  let state = states[instance];
  let leaf = leaves[index / LEAF_POINTS];
  let shape = u32(leaf.paint.a);
  let part = leafCorner(index % LEAF_POINTS, shape);
  let up = normalize(plant.foot.xyz);
  let metresUp = leaf.at.y * plant.foot.w;
  let along = woodTurned(plant, leaf.along.xyz);
  let normal = woodTurned(plant, leaf.normal.xyz);
  let side = normalize(cross(normal, along));
  let still = restOf(plant, leaf.at.xyz) + bentBy(state, plant, metresUp);
  let root = still + asideFor(still, up, metresUp, leaf.normal.w);
  let size = plant.foot.w * leafSize(plant, index / LEAF_POINTS) * roomLeftAt(root, frame.camera.xyz, frame.walker.xyz + normalize(frame.walker.xyz) * 0.9) * select(1.0, 0.0, cutAway(root));
  let reach = vec2f(leaf.at.w, leaf.along.w) * size;
  let beat = frame.camera.w * 4.6 + dot(leaf.at.xyz, vec3f(7.0, 9.0, 5.0)) + plant.ahead.w * 60.0;
  let blown = (state.wind.xyz * (0.6 + 0.4 * sin(beat * 0.5)) + normal * sin(beat)) * ${f(P.flutters)} * leaf.normal.w * state.wind.w * part.x * reach.x;
  let world = root + along * part.x * reach.x + side * part.y * reach.y + normal * abs(part.y) * reach.y * ${f(P.folds)} - up * ${f(P.droops)} * part.x * part.x * reach.x + blown;
  let paint = brokenInstance(leaf.paint.rgb, fract(plant.ahead.w * 7.31 + leaf.at.x * 3.7 + leaf.at.z * 5.3), 0.0);
  return LeafOut(frame.viewProjection * vec4f(world, 1.0), world, normalize(normal - side * part.y * 0.9 + along * (part.x - 0.4) * 0.45), part, lightOn(state, metresUp), vec4f(paint, leaf.paint.a));
}

@vertex
fn solidVertex(@location(0) at: vec4f, @location(1) normal: vec4f, @location(2) paint: vec4f, @builtin(instance_index) instance: u32) -> SolidOut {
  let plant = plants[instance];
  let state = states[instance];
  let metresUp = max(at.y, 0.0) * plant.foot.w;
  let matter = u32(at.w);
  var world = restOf(plant, at.xyz);
  if (matter != ${MATTER.stone}u) {
    world += bentBy(state, plant, metresUp);
  }
  if (matter == ${MATTER.cane}u) {
    world += asideFor(world, normalize(plant.foot.xyz), metresUp, 1.0);
  }
  return SolidOut(frame.viewProjection * vec4f(world, 1.0), world, woodTurned(plant, normal.xyz), paint.rgb, vec3f(normal.w, paint.w, metresUp), lightOn(state, metresUp), matter);
}

fn openSky(n: vec3f, up: vec3f) -> vec3f {
  return skyFacing(n, up, frame.sun.xyz) * frame.shadeTint.rgb;
}

@fragment
fn leafLight(in: LeafOut) -> @location(0) vec4f {
  let sun = frame.sun.xyz;
  let up = normalize(in.world);
  let toEye = normalize(frame.camera.xyz - in.world);
  let own = fract(in.paint.a);
  let shape = u32(in.paint.a);
  var n = normalize(in.normal);
  n = select(-n, n, dot(n, toEye) >= 0.0);
  let vein = 1.0 - 0.16 * smoothstep(0.32, 0.5, abs(fract(in.part.x * 7.0 - abs(in.part.y) * 3.0) - 0.5)) - 0.12 * smoothstep(0.06, 0.0, abs(in.part.y));
  let isBlade = shape == ${SHAPE.blade}u;
  let paint = select(in.paint.rgb * vein, bladePaint(in.paint.rgb, in.part.x), isBlade);
  let warmed = paint * select(${vec3(P.warms.leaf)}, ${vec3(P.warms.petal)}, shape == ${SHAPE.petal}u);
  let againstSun = max(dot(-toEye, sun), 0.0);
  let through = select(throughLeaf(againstSun), throughBlade(againstSun, 0.5, in.part.x), isBlade);
  let behind = max(dot(-n, sun), 0.0) * 0.75 + 0.25;
  let sheen = pow(max(dot(n, normalize(sun + toEye)), 0.0), 24.0) * 0.05;
  let reaches = treeShadeWithin(in.world + sun * 0.2, ${f(P.shadeWide)}) * passingShade(in.world, sun);
  let sunLight = in.sunLight * reaches * mix(${f(P.deepSun)}, 1.0, own);
  let light = sunLight * (paint * wrapped(dot(n, sun)) + warmed * behind * ${f(P.behind)} + paint * through + sheen + paint * bouncedLight(dot(n, up), dot(up, sun)));
  return vec4f(light + openSky(n, up) * paint * (${f(P.openSky[0])} + ${f(P.openSky[1])} * own * own), 1.0);
}

fn gritOf(world: vec3f, near: f32) -> f32 {
  let broad = 0.5 + 0.55 * gradientNoise3(world * 3.1, 93u);
  if (near <= 0.0) {
    return broad;
  }
  return broad + (0.3 * gradientNoise3(world * 11.0, 94u) + 0.15 * gradientNoise3(world * 34.0, 95u)) * near;
}

fn barkHeight(grain: vec3f, near: f32) -> f32 {
  let turn = grain.x * ${f(2 * Math.PI)};
  let ring = vec2f(cos(turn), sin(turn));
  let twist = gradientNoise3(vec3f(ring * 1.5, grain.y * 0.3), 90u) * 1.2;
  let furrow = gradientNoise3(vec3f(ring.x * 7.0 + twist, grain.y * 0.55, ring.y * 7.0 + twist), 91u);
  var fine = 0.0;
  if (near > 0.0) {
    fine = gradientNoise3(vec3f(ring.x * 19.0, grain.y * 2.2, ring.y * 19.0), 92u) * near;
  }
  return clamp(abs(furrow) * 1.5 + (0.5 + fine) * 0.35, 0.0, 1.2);
}

@diagnostic(off, derivative_uniformity)
@fragment
fn solidLight(in: SolidOut) -> @location(0) vec4f {
  if (cutAway(in.world) || (in.matter == ${MATTER.cane}u && roomLeftAt(in.world, frame.camera.xyz, frame.walker.xyz + normalize(frame.walker.xyz) * 0.9) < ${f(P.caneGone)})) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let sun = frame.sun.xyz;
  let up = normalize(in.world);
  let near = 1.0 - smoothstep(${f(P.detailUntil * 0.3)}, ${f(P.detailUntil)}, distance(in.world, frame.camera.xyz));
  let smoothed = normalize(in.normal);
  let isStone = in.matter == ${MATTER.stone}u;
  var rough = 0.0;
  if (isStone) {
    rough = gritOf(in.world, near);
  } else {
    rough = barkHeight(in.grain, near);
  }
  let moss = mossOver(in.world, dot(smoothed, up), in.grain.z, select(${f(P.mossy.bark)}, ${f(P.mossy.stone)}, isStone), near, ${vec3(P.moss)});
  let paint = mix(in.paint * (${f(P.bark.furrow)} + ${f(P.bark.ridge)} * rough), moss.paint, moss.share);
  let across = dpdxFine(in.world);
  let down = dpdyFine(in.world);
  let turnedAcross = cross(down, smoothed);
  let turnedDown = cross(smoothed, across);
  let area = dot(across, turnedAcross);
  let relief = (rough * (1.0 - moss.share) + moss.relief) * ${f(P.bark.relief)} * near;
  let n = normalize(max(abs(area), 1e-9) * smoothed - sign(area) * (dpdxFine(relief) * turnedAcross + dpdyFine(relief) * turnedDown));
  let hollow = select(0.3 + 0.9 * smoothstep(0.05, 0.6, rough), 1.0, isStone);
  let reaches = treeShade(in.world + smoothed * 0.06) * passingShade(in.world, sun);
  let light = in.sunLight * (reaches * clamp((dot(n, sun) + 0.12) / 1.12, 0.0, 1.0) + bouncedLight(dot(n, up), dot(up, sun)));
  return vec4f(paint * (light + openSky(n, up) * hollow * (0.65 + 0.35 * dot(n, up))), 1.0);
}
`;
}

export const WOOD_CAST_WGSL = `
${TREE_SHADE_LENS.wgsl}
@group(0) @binding(0) var<uniform> lens: TreeShadeLens;
@group(0) @binding(1) var<storage, read> plants: array<WoodPlant>;
@group(0) @binding(2) var<storage, read> crowns: array<f32>;
@group(0) @binding(3) var<storage, read> leaves: array<Leaf>;
${PLACED_WGSL}
override REACH: f32 = 1.0;

fn seenBySun(world: vec3f) -> vec4f {
  let away = world - lens.middle.xyz;
  return vec4f(dot(away, lens.right.xyz) / REACH, dot(away, lens.over.xyz) / REACH, 0.5 + dot(away, lens.sun.xyz) / ${f(2 * TREE_SHADE.deep)}, 1.0);
}

@vertex
fn leafVertex(@builtin(vertex_index) index: u32, @builtin(instance_index) instance: u32) -> @builtin(position) vec4f {
  let plant = plants[instance];
  let leaf = leaves[index / LEAF_POINTS];
  let part = leafCorner(index % LEAF_POINTS, u32(leaf.paint.a));
  let along = woodTurned(plant, leaf.along.xyz);
  let side = normalize(cross(woodTurned(plant, leaf.normal.xyz), along));
  let reach = vec2f(leaf.at.w, leaf.along.w) * plant.foot.w * leafSize(plant, index / LEAF_POINTS);
  return seenBySun(restOf(plant, leaf.at.xyz) + along * part.x * reach.x + side * part.y * reach.y);
}

@vertex
fn solidVertex(@location(0) at: vec4f, @builtin(instance_index) instance: u32) -> @builtin(position) vec4f {
  return seenBySun(restOf(plants[instance], at.xyz));
}
`;
