/** @central How the woods of a planet are drawn. Leaves have no mesh: each is one small folded blade that the vertex step bends out of a stored row. A plant far away shows only the first of its leaves, each made larger, so it keeps its shape and its colour while it costs little. A small compute step gives every plant its wind and its sunlight once. The painting is the meadow's, from woodland.wgsl.ts, and an old tree's crown is bent to the room that its neighbours leave it. */
import { landPlaceWgsl } from '../../world/land-place.ts';
import { biomeWgsl, broadNormalWgsl } from './biome.wgsl.ts';
import { SKY_FRAME } from '../../world/sky.ts';
import { barkHabit, livingTreeWgsl } from '../../mappings/textures/index.ts';
import { GIRTH_SPAN, MATTER, ROUND_SINKS, SHAPE, WOOD_BARKS } from '../../mesh/woodland/parts.ts';
import { PALETTE_BLEND_WGSL } from '../../world/palette-blend.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { WIND_WAVES } from '../../world/wind-params.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { CROWN_DRAWS_IN, CROWN_ROOM, OLD_TREE } from '../../world/woodland/index.ts';
import { SIGHT_VEIL_WGSL } from './sight-veil.wgsl.ts';
import { STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { BOW_WGSL, partingWgsl, PLANT_GAITS } from './plant-motion.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { SUN_CAST_WGSL } from './sun-cast.wgsl.ts';
import { skyLeftWgsl } from './tree-shade.wgsl.ts';
import { LEAF_OUTLINE_WGSL, LEAF_POINTS } from './leaf-outline.wgsl.ts';
import { SPRIG, SPRIG_WGSL } from './sprig.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';
import { WOODLAND_WGSL } from './woodland.wgsl.ts';

export const WOOD_STEPS = { perHalving: 2, coarseFrom: 4, sinksFrom: 1.8 } as const;
const COARSE_SHARE = 2 ** -((WOOD_STEPS.coarseFrom - 1) / WOOD_STEPS.perHalving);

export const WOOD_PAINT = {
  rocks: 0.45, flutters: 0.16, droops: 0.22, folds: 0.35, stillest: 0.12, comesOver: 0.2, casts: 0.7, castsSlim: 0.75, fewerGrow: 0.52, tallest: 12,
  mossy: { bark: 0.14, stone: 0.42, stalk: { lacks: 1.4, until: [0.05, 0.12] } }, moss: [0.104, 0.12, 0.018], bark: { deep: [0.3, 0.27, 0.25], lit: [2.05, 1.85, 1.6], grey: [1.75, 1.7, 1.54], moss: [0.08, 0.1, 0.018], apart: 57 }, stoneRelief: 0.075, detailUntil: 26,
  warms: { leaf: [1.45, 1.3, 0.4], petal: [1.1, 0.95, 0.9] }, behind: 0.42, peach: [0, 0.3, 0.18], openSky: [0.16, 0.84], deepSun: 0.4,
 parts: { least: 0.3, byLimber: 0.7, widest: 1.3 }, shadeWide: 0.12, driesLeaves: 0.5, ages: [0.03, 0.3], cap: { gritPerMetre: 9, zones: 46, root: [0.05, 0.034, 0.022] },
} as const;

export const WOOD_INSTANCE_FLOATS = 16;
export const WOOD_STATE_FLOATS = 24;
export const CROWNLESS = { firm: -1, yields: -2 } as const;
export const WOOD_STATE_GROUP = 64;
export const CROWN_FLOATS = CROWN_ROOM.sectors;

const P = WOOD_PAINT;

const INSTANCE_WGSL = `
struct WoodPlant {
  foot: vec4f,
  ahead: vec4f,
  look: vec4f,
  build: vec4f,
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
  let ahead = plant.ahead.xyz;
  let side = normalize(cross(plant.foot.xyz, ahead));
  return ahead * local.x + cross(ahead, side) * local.y + side * local.z;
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
  let far = length(local.xz);
  if (far <= ${f(CROWN_DRAWS_IN.from)}) {
    return local;
  }
  let draws = max(${f(CROWN_DRAWS_IN.least)}, (crownReach(crown, atan2(local.z, local.x)) * ${f(OLD_TREE.crown)} - ${f(CROWN_DRAWS_IN.from)}) / ${f(OLD_TREE.crown - CROWN_DRAWS_IN.from)});
  let squeezed = (${f(CROWN_DRAWS_IN.from)} + (far - ${f(CROWN_DRAWS_IN.from)}) * mix(1.0, draws, smoothstep(${f(CROWN_DRAWS_IN.high[0])}, ${f(CROWN_DRAWS_IN.high[1])}, local.y))) / far;
  return vec3f(local.x * squeezed, local.y, local.z * squeezed);
}

fn restOf(plant: WoodPlant, local: vec3f) -> vec3f {
  return plant.foot.xyz + woodTurned(plant, withinCrown(plant, local) * vec3f(plant.build.x, 1.0, plant.build.x)) * plant.foot.w;
}

override LEAF_POINTS: u32 = ${LEAF_POINTS.near}u;
${LEAF_OUTLINE_WGSL}
fn leafCorner(corner: u32, shape: u32) -> vec2f {
  if (LEAF_POINTS == ${LEAF_POINTS.close}u) {
    return closeCorner(corner, shape);
  }
  if (LEAF_POINTS == ${LEAF_POINTS.far}u) {
    return farCorner(corner, shape);
  }
  let order = array<u32, 12>(0u, 1u, 5u, 1u, 2u, 5u, 5u, 2u, 4u, 2u, 3u, 4u);
  var rim = array<vec2f, 6>(vec2f(-0.12, 0.0), vec2f(0.28, 0.54), vec2f(0.68, 0.4), vec2f(1.0, 0.0), vec2f(0.68, -0.4), vec2f(0.28, -0.54));
  if (shape == ${SHAPE.blade}u) {
    rim = array<vec2f, 6>(vec2f(0.0, 0.4), vec2f(0.35, 0.5), vec2f(0.75, 0.32), vec2f(1.0, 0.0), vec2f(0.75, -0.32), vec2f(0.35, -0.5));
  }
  if (shape == ${SHAPE.sprig}u) {
    rim = array<vec2f, 6>(vec2f(0.0, 0.3), vec2f(0.3, 0.5), vec2f(0.8, 0.4), vec2f(1.0, 0.0), vec2f(0.8, -0.4), vec2f(0.3, -0.5));
  }
  if (shape == ${SHAPE.petal}u) {
    rim = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(0.45, 0.5), vec2f(0.82, 0.52), vec2f(1.1, 0.0), vec2f(0.82, -0.52), vec2f(0.45, -0.5));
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
  bent: vec4f,
  light: vec4f,
  sunLight: vec4f,
  bend: vec4f,
  place: vec4f,
}
`;

export function woodStateWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${biomeWgsl(plan)}
${broadNormalWgsl(plan.recipe)}
${landPlaceWgsl(plan, { alone: true })}
${STANDING_SHADOW_WGSL}
${WIND_WGSL}
${INSTANCE_WGSL}
${BENDING_WGSL}
${partingWgsl(PLANT_GAITS.bush)}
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
  let land = landPlaceAt(up);
  let blown = blownAt(foot, up, plants[id.x].ahead.xyz, ${f(P.stillest)});
  let toward = blown.toward;
  let build = plants[id.x].build;
  let seconds = frame.camera.w;
  let wave = windWave(foot, seconds);
  let strength = blown.bend * (${f(WIND_WAVES.stills)} + ${f(WIND_WAVES.carries)} * wave);
  let phase = plants[id.x].ahead.w * 40.0 + wave * 2.0;
  let swing = sin(seconds * build.z * 2.0 * PI + phase) + 0.4 * sin(seconds * build.z * 4.6 * PI + phase * 1.7);
  let bent = (toward * (1.0 + ${f(P.rocks)} * swing) + cross(up, toward) * 0.3 * swing) * strength * build.y;
  var bend = vec3f(0.0);
  if (plants[id.x].look.y == ${f(CROWNLESS.yields)}) {
    bend = partOver(frame.walker.xyz, foot, up, clamp(${f(P.parts.least)} + ${f(P.parts.byLimber)} * build.w, 0.0, ${f(P.parts.widest)}));
  }
  let low = groundVisibility(foot + up * 0.4, frame.sun.xyz, SHADOW_STEPS_FAR);
  let high = groundVisibility(foot + up * ${f(P.tallest)}, frame.sun.xyz, SHADOW_STEPS_FAR);
  states[id.x] = PlantState(vec4f(toward, strength), vec4f(bent, build.w), vec4f(low, high, 0.0, 0.0), vec4f(sunLightAt(foot + up * ${f(P.tallest / 2)}, frame.sun.xyz, frame.sun.w) * frame.lightTint.rgb, 0.0), vec4f(bend, 0.0), vec4f(land.damp, land.shaded, land.aged, 0.0));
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
${SIGHT_VEIL_WGSL}
${BOW_WGSL}
@group(1) @binding(0) var<storage, read> plants: array<WoodPlant>;
@group(1) @binding(1) var<storage, read> states: array<PlantState>;
@group(1) @binding(2) var<storage, read> crowns: array<f32>;
@group(1) @binding(3) var<storage, read> leaves: array<Leaf>;
@group(1) @binding(4) var grit: texture_3d<f32>;
@group(1) @binding(5) var gritSampler: sampler;
${PLACED_WGSL}
${BENDING_WGSL}

struct LeafOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) part: vec2f,
  @location(3) sunLight: vec3f,
  @location(4) @interpolate(flat) paint: vec4f,
  @location(5) @interpolate(flat) own: vec2f,
}

struct SolidOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) paint: vec3f,
  @location(3) grown: vec3f,
  @location(4) sunLight: vec3f,
  @location(5) @interpolate(flat) matter: u32,
  @location(6) stands: vec3f,
  @location(7) @interpolate(flat) land: vec2f,
}

fn bentBy(state: PlantState, plant: WoodPlant, metresUp: f32) -> vec3f {
  let up = normalize(plant.foot.xyz);
  let over = state.bent.xyz * metresUp * metresUp / (metresUp + state.bent.w);
  return over - up * dot(over, over) / (2.0 * max(metresUp, 0.05));
}

fn yearsOf(plant: WoodPlant, land: vec4f) -> f32 {
  let chance = fract(plant.ahead.w * 3.71 + 0.13);
  return clamp(chance * chance + 0.4 * land.z, 0.0, 1.0);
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
  let along = turnedAt(woodTurned(plant, leaf.along.xyz), state.bend.xyz, up, state.bent.w, metresUp);
  let normal = turnedAt(woodTurned(plant, leaf.normal.xyz), state.bend.xyz, up, state.bent.w, metresUp);
  let side = normalize(cross(normal, along));
  let root = plant.foot.xyz + bowAt(restOf(plant, leaf.at.xyz) + bentBy(state, plant, metresUp) - plant.foot.xyz, state.bend.xyz, up, state.bent.w);
  let grown = leafSize(plant, index / LEAF_POINTS);
  let size = plant.foot.w * grown * select(1.0, 0.0, cutAway(root));
  let slims = select(1.0, pow(max(grown, 1.0), ${f(-SPRIG.slims)}), shape == ${SHAPE.sprig}u);
  let reach = vec2f(leaf.at.w, leaf.along.w * slims) * size;
  let beat = frame.camera.w * 4.6 + dot(leaf.at.xyz, vec3f(7.0, 9.0, 5.0)) + plant.ahead.w * 60.0;
  let blown = (state.wind.xyz * (0.6 + 0.4 * sin(beat * 0.5)) + normal * sin(beat)) * ${f(P.flutters)} * leaf.normal.w * state.wind.w * part.x * reach.x;
  let world = root + along * part.x * reach.x + side * part.y * reach.y + normal * abs(part.y) * reach.y * ${f(P.folds)} + normal * leafRipple(part, plant.ahead.w * 60.0 + leaf.at.x * 40.0, shape) * reach.y - up * ${f(P.droops)} * part.x * part.x * reach.x + blown;
  let paint = brokenInstance(leaf.paint.rgb, fract(plant.ahead.w * 7.31 + leaf.at.x * 3.7 + leaf.at.z * 5.3), 0.0);
  return LeafOut(frame.viewProjection * vec4f(world, 1.0), world, normalize(normal - side * part.y * 0.9 + along * (part.x - 0.4) * 0.45), part, lightOn(state, metresUp), vec4f(paint, leaf.paint.a), vec2f(fract(plant.ahead.w * 5.17 + dot(leaf.at.xyz, vec3f(13.7, 9.1, 17.3))), clamp(yearsOf(plant, state.place) + ${f(P.driesLeaves)} * max(-state.place.x, 0.0), 0.0, 1.0)));
}

@vertex
fn solidVertex(@location(0) at: vec4f, @location(1) normal: vec4f, @location(2) paint: vec4f, @builtin(instance_index) instance: u32) -> SolidOut {
  let plant = plants[instance];
  let state = states[instance];
  let metresUp = max(at.y, 0.0) * plant.foot.w;
  let matter = u32(at.w);
  let sinks = select(0.0, floor(normal.w / ${f(ROUND_SINKS.room)}) / ${f(ROUND_SINKS.perMetre)}, matter == ${MATTER.bark}u || (matter >= ${Math.min(...WOOD_BARKS.map((bark) => MATTER[bark]))}u && matter <= ${Math.max(...WOOD_BARKS.map((bark) => MATTER[bark]))}u));
  let reliefLeft = smoothstep(${f(COARSE_SHARE)}, ${f(COARSE_SHARE * WOOD_STEPS.sinksFrom)}, plant.look.x);
  var world = restOf(plant, at.xyz - normal.xyz * sinks * (1.0 - reliefLeft));
  var normalTurned = woodTurned(plant, normal.xyz);
  if (matter != ${MATTER.stone}u) {
    let up = normalize(plant.foot.xyz);
    world = plant.foot.xyz + bowAt(world + bentBy(state, plant, metresUp) - plant.foot.xyz, state.bend.xyz, up, state.bent.w);
    normalTurned = turnedAt(normalTurned, state.bend.xyz, up, state.bent.w, metresUp);
  }
  let turn = normal.w * 2.0 * PI;
  let grown = vec3f(vec2f(cos(turn), sin(turn)) * fract(at.w) * ${f(GIRTH_SPAN)}, paint.w) + plant.ahead.w * ${f(P.bark.apart)};
  return SolidOut(frame.viewProjection * vec4f(world, 1.0), world, normalTurned, paint.rgb, grown, lightOn(state, metresUp), matter, select(vec3f(metresUp, fract(at.w) * ${f(GIRTH_SPAN)}, yearsOf(plant, state.place)), vec3f(metresUp, normal.w, paint.w), matter == ${MATTER.cap}u), state.place.xy);
}

fn openSky(n: vec3f, up: vec3f) -> vec3f {
  return skyFacing(n, up, frame.sun.xyz) * frame.shadeTint.rgb;
}
${SPRIG_WGSL}
${livingTreeWgsl()}
fn wornBy(shape: u32, place: LeafPlace, age: f32) -> LivingLeaf {
  if (shape == ${SHAPE.leaf}u) {
    return livingLeaf(place, age);
  }
  if (shape == ${SHAPE.petal}u) {
    return livingPetal(place, 0.5 * age);
  }
  return livingNeedle(place, 0.6 * age);
}

@fragment
fn leafLight(in: LeafOut) -> @location(0) vec4f {
  let pixel = fwidth(in.part);
  let place = leafPlaceOf(vec2f(in.part.y * 2.0, in.part.x), in.world, normalize(in.normal), in.own.x);
  let isGap = isBetweenNeedles(in.part, pixel);
  if ((isGap && u32(in.paint.a) == ${SHAPE.sprig}u) || isOffLeaf(in.part, pixel, u32(in.paint.a)) || hidesBeing(in.world, frame.camera.xyz, frame.walker.xyz, normalize(frame.walker.xyz), in.clip.xy, frame.screen.z)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let sun = frame.sun.xyz;
  let up = normalize(in.world);
  let toEye = normalize(frame.camera.xyz - in.world);
  let own = fract(in.paint.a);
  let shape = u32(in.paint.a);
  let skin = wornBy(shape, place, leafAge(in.own.x, in.own.y));
  if (skin.aged.isEaten) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let n = select(-skin.normal, skin.normal, dot(place.n, toEye) >= 0.0);
  let isBlade = shape == ${SHAPE.blade}u;
  let paint = wornPaint(skin, select(in.paint.rgb, bladePaint(in.paint.rgb, in.part.x), isBlade));
  let warmed = paint * select(${vec3(P.warms.leaf)}, ${vec3(P.warms.petal)}, shape == ${SHAPE.petal}u);
  let againstSun = max(dot(-toEye, sun), 0.0);
  let through = select(throughLeaf(againstSun), throughBlade(againstSun, 0.5, in.part.x), isBlade);
  let glowing = paint + paint.r * againstSun * ${vec3(P.peach)};
  let behind = max(dot(-n, sun), 0.0) * 0.75 + 0.25;
  let sheen = pow(max(dot(n, normalize(sun + toEye)), 0.0), 24.0) * 0.05;
  let reaches = treeShadeWithin(in.world + sun * 0.2, ${f(P.shadeWide)}) * passingShade(in.world, sun);
  let sunLight = in.sunLight * reaches * mix(${f(P.deepSun)}, 1.0, own);
  let light = sunLight * (paint * wrapped(dot(n, sun)) + warmed * behind * ${f(P.behind)} + glowing * through + sheen + paint * bouncedLight(dot(n, up), dot(up, sun)));
  return vec4f(light + openSky(n, up)${skyLeftWgsl(plan.recipe, 'in.world')} * paint * (${f(P.openSky[0])} + ${f(P.openSky[1])} * own * own), 1.0);
}

const STONE = ${MATTER.stone}u;
const CAP = ${MATTER.cap}u;
const SPINS = ${vec3(SKY_FRAME.axis)};
fn roughOf(world: vec3f, near: f32) -> f32 {
  let broad = 0.5 + 0.55 * gradientNoise3(world * 3.1, 93u);
  if (near <= 0.0) {
    return broad;
  }
  return broad + (0.3 * gradientNoise3(world * 11.0, 94u) + 0.15 * gradientNoise3(world * 34.0, 95u)) * near;
}

fn habitOf(matter: u32) -> u32 {
  switch matter {
    ${WOOD_BARKS.map((bark) => `case ${MATTER[bark]}u: {
      return ${barkHabit(bark)};
    }`).join('\n    ')}
    default: {
      return ${barkHabit('ridged')};
    }
  }
}

fn mossyOf(girth: f32) -> f32 {
  return ${f(P.mossy.bark)} - ${f(P.mossy.stalk.lacks)} * (1.0 - smoothstep(${P.mossy.stalk.until.map(f).join(', ')}, girth));
}

fn isLivingWood(matter: u32) -> bool {
  return matter != STONE && matter != CAP;
}

fn woodAge(girth: f32, years: f32) -> f32 {
  return smoothstep(${P.ages.map(f).join(', ')}, girth) * (0.7 + 0.3 * years);
}

@diagnostic(off, derivative_uniformity)
fn capSkin(in: SolidOut, stance: Stance) -> LivingWood {
  let out = in.stands.z;
  let grit = gritOn(Spot(in.world, stance.across, stance.down), ${f(P.cap.gritPerMetre)}).w;
  let pixel = pixelOf(stance.across, stance.down);
  let zones = 0.5 + 0.5 * sin(out * ${f(P.cap.zones)} + 2.5 * grit);
  let isTop = 1.0 - smoothstep(0.52, 0.6, out);
  let holds = 1.0 - smoothstep(0.1, 0.32, min(out, 1.0 - out) * 2.0 + 0.3 * grit);
  let wood = ${vec3(P.cap.root)} * (0.8 + 0.8 * grit);
  let green = isTop * smoothstep(0.05, 0.5, grit + 0.5 * stance.shaded + 0.4 * holds - 0.25);
  let banded = in.paint * (1.0 + isTop * 0.5 * (zones - 0.5)) * (1.0 + 0.6 * grit);
  let paint = mix(mix(banded, ${vec3(P.bark.moss)} * (0.8 + grit), 0.6 * green), wood, holds);
  let relief = (0.0018 * zones * isTop + 0.0025 * grit) * stillSeen(0.01, pixel);
  return LivingWood(paint, tippedBy(vec2f(dpdxFine(relief), dpdyFine(relief)), stance.n, stance.across, stance.down), 1.0, 1.0 - 0.55 * holds, green);
}

@diagnostic(off, derivative_uniformity)
fn skinOf(in: SolidOut, spot: Spot, stance: Stance) -> LivingWood {
  if (isLivingWood(in.matter)) {
    return livingWood(spot, WoodPaint(in.paint * ${vec3(P.bark.deep)}, in.paint * ${vec3(P.bark.lit)}, vec3f(dot(in.paint, vec3f(0.3, 0.6, 0.1))) * ${vec3(P.bark.grey)}, ${vec3(P.bark.moss)}, mossyOf(in.stands.y), habitOf(in.matter)), stance);
  }
  if (in.matter == CAP) {
    return capSkin(in, stance);
  }
  let near = 1.0 - smoothstep(${f(P.detailUntil * 0.3)}, ${f(P.detailUntil)}, distance(in.world, frame.camera.xyz));
  let rough = roughOf(in.world, near);
  let moss = mossOver(in.world, stance.facesUp, in.stands.x, ${f(P.mossy.stone)}, near, ${vec3(P.moss)});
  let share = moss.share;
  let relief = (rough * (1.0 - share) + share * moss.relief) * near * ${f(P.stoneRelief)};
  return LivingWood(mix(in.paint * (0.55 + 1.1 * rough), moss.paint, share), tippedBy(vec2f(dpdxFine(relief), dpdyFine(relief)), stance.n, stance.across, stance.down), rough, 1.0, share);
}

@diagnostic(off, derivative_uniformity)
@fragment
fn solidLight(in: SolidOut) -> @location(0) vec4f {
  if (cutAway(in.world) || hidesBeing(in.world, frame.camera.xyz, frame.walker.xyz, normalize(frame.walker.xyz), in.clip.xy, frame.screen.z)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let sun = frame.sun.xyz;
  let up = normalize(in.world);
  let smoothed = normalize(in.normal);
  let toEye = normalize(frame.camera.xyz - in.world);
  let across = dpdxFine(in.world);
  let down = dpdyFine(in.world);
  let spot = limbSpot(in.grown, 1.0);
  let skin = skinOf(in, spot, Stance(smoothed, across, down, dot(smoothed, up), in.stands.x, 1.0, in.land.x, shadedSide(smoothed, up, SPINS, in.land.y), woodAge(in.stands.y, in.stands.z)));
  let n = skin.normal;
  let rim = select(vec3f(0.0), barkRim(skin, toEye, sun), isLivingWood(in.matter));
  let reaches = treeShade(in.world + smoothed * 0.06) * passingShade(in.world, sun);
  let light = in.sunLight * (reaches * (clamp((dot(n, sun) + 0.12) / 1.12, 0.0, 1.0) + rim) + bouncedLight(dot(n, up), dot(up, sun)));
  return vec4f(skin.paint * (light + openSky(n, up)${skyLeftWgsl(plan.recipe, 'in.world')} * skin.open * (0.65 + 0.35 * dot(n, up))), 1.0);
}
`;
}

export const WOOD_CAST_WGSL = `
${SUN_CAST_WGSL}
@group(0) @binding(1) var<storage, read> plants: array<WoodPlant>;
@group(0) @binding(2) var<storage, read> crowns: array<f32>;
@group(0) @binding(3) var<storage, read> leaves: array<Leaf>;
${PLACED_WGSL}

@vertex
fn leafVertex(@builtin(vertex_index) index: u32, @builtin(instance_index) instance: u32) -> @builtin(position) vec4f {
  let plant = plants[instance];
  let leaf = leaves[index / LEAF_POINTS];
  let part = leafCorner(index % LEAF_POINTS, u32(leaf.paint.a));
  let along = woodTurned(plant, leaf.along.xyz);
  let side = normalize(cross(woodTurned(plant, leaf.normal.xyz), along));
  let reach = vec2f(leaf.at.w, leaf.along.w * ${f(P.castsSlim)}) * plant.foot.w * leafSize(plant, index / LEAF_POINTS) * ${f(P.casts)};
  return seenBySun(restOf(plant, leaf.at.xyz) + along * part.x * reach.x + side * part.y * reach.y);
}

@vertex
fn solidVertex(@location(0) at: vec4f, @builtin(instance_index) instance: u32) -> @builtin(position) vec4f {
  return seenBySun(restOf(plants[instance], at.xyz));
}
`;
