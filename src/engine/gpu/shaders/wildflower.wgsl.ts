/** @central Sows and draws the little flowers of wildflowers.ts on the open land. The scatter pass asks each cell whether it holds a flower, wherever silky grass grows, and picks its kind from the bouquet of its ground; the draw pass shapes it by flower-shape.wgsl.ts, lights them with the sun that reaches them, and lets them glow where a ray falls into shade. */
import { THROUGH_LIGHT_WGSL } from '../../techniques/index.ts';
import { TURF } from '../../world/meadow-paint.ts';
import { FLOWER_PART } from '../../mesh/flower-mesh.ts';
import { bouquetSpans, SURFACE_KINDS } from '../../world/bouquets.ts';
import { gardenWgsl } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassLayout } from '../../world/grass-field.ts';
import { isOpenWgsl, type PlanetPlan } from '../../world/planet-recipe.ts';
import { SILK, SILK_WGSL } from '../../world/silk.ts';
import { BLOOMS_AROUND, REVEALED, SMALLEST_DOT, SUN_TOUCH, WILDFLOWER_FIELD } from '../../world/wildflowers.ts';
import { WILD_TURF_WGSL } from '../../world/wild-turf.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { SOLID_ARGS } from '../scattered-pass.ts';
import { biomeWgsl, broadNormalWgsl } from './biome.wgsl.ts';
import { STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { FLOWER_SHAPE_WGSL, flowerKindsWgsl, REVEALED_WGSL } from './flower-shape.wgsl.ts';
import { groundMapWgsl } from './ground-map.wgsl.ts';
import { PASSING_SHADE_WGSL } from './passing-shade.wgsl.ts';
import { PLANT_GAITS, plantMotionWgsl } from './plant-motion.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { TREE_SHADE_WGSL } from './tree-shade.wgsl.ts';
import { f } from './wgsl-values.ts';

export const WILDFLOWER_FLOATS = 12;
const OFFSET_ALIGNMENT = 256;
const F = WILDFLOWER_FIELD;
const T = SUN_TOUCH;
const changingHeight = ({ from, by, times }: typeof F.overClumps | typeof F.onBareLand): string => `mix(1.0, ${f(times)}, smoothstep(${f(from)}, ${f(by)}, fromWalker))`;

export const roomForFlowers = ({ maxBlades }: Pick<GrassLayout, 'maxBlades'>): number => Math.ceil((maxBlades * F.densest * F.roomToSpare) / OFFSET_ALIGNMENT) * OFFSET_ALIGNMENT;

const FLOWER_STRUCT = `
struct Flower {
  root: vec4f,
  ground: vec4f,
  look: vec4f,
}

struct FlowerParams {
  patches: array<vec4i, ${GRASS.maxPatches}>,
  reference: vec4f,
}

${flowerKindsWgsl(SURFACE_KINDS)}
`;

const BOUQUET_WGSL = `
fn bouquetOf(meadow: f32, wild: vec3f, drawn: f32) -> vec2u {
  let at = drawn * (meadow + wild.x + wild.y + wild.z);
  let ground = select(select(select(3u, 2u, at < meadow + wild.x + wild.y), 1u, at < meadow + wild.x), 0u, at < meadow);
  return array<vec2u, 4>(${bouquetSpans().map(({ first, kinds }) => `vec2u(${first}u, ${kinds}u)`).join(', ')})[ground];
}
`;

export function wildflowerScatterWgsl(plan: PlanetPlan, layout: GrassLayout, meshes: number): string {
  const { recipe } = plan;
  const room = roomForFlowers(layout);
  const [roots, grown] = TURF.rootsIn;
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${STANDING_SHADOW_WGSL}
${biomeWgsl(plan)}
${broadNormalWgsl(recipe)}
${gardenWgsl(recipe)}
${SCATTER_HELPERS_WGSL}
${groundMapWgsl(plan)}
${SILK_WGSL}
${WILD_TURF_WGSL}
${BOUQUET_WGSL}
${FLOWER_STRUCT}
@group(1) @binding(0) var<uniform> params: FlowerParams;
@group(1) @binding(1) var<storage, read_write> flowers: array<Flower, ${room * meshes}>;
@group(1) @binding(2) var<storage, read_write> drawArgs: array<atomic<u32>, ${SOLID_ARGS * meshes}>;

const PATCH_SIDE: u32 = ${layout.patchSide}u;
const CELL_UV = ${layout.cellUv};
const REACH = ${f(layout.reachMetres)};
const INNER = ${f(layout.innerMetres)};
const ROOM: u32 = ${room}u;
${REVEALED_WGSL}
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
  let traits = hash3(vec3i(cell, tile.x), SEED + ${F.salt}u);
  let chance = unitOf(traits);
  if (chance > ${f(F.densest)}) {
    return;
  }
  let h = hash3(vec3i(cell, tile.x), SEED + ${F.salt + 1}u);
  let s = (f32(cell.x) + unitOf(h)) * CELL_UV - 1.0;
  let t = (f32(cell.y) + unitOf(h >> 16u)) * CELL_UV - 1.0;
  let direction = faceDirection(face, s, t);
  let flat = direction * PLANET_RADIUS;
  let drift = smoothstep(${F.drift.map(f).join(', ')}, gradientNoise3(flat * ${f(1 / F.driftMetres)}, SEED + ${F.salt + 2}u) + 0.25);
  let share = mix(${f(F.sparsest)}, ${f(F.densest)}, drift * drift);
  if (chance > share || dominantFace(direction) != face || gardenAt(flat).x != GARDEN_OUTSIDE) {
    return;
  }
  let root = groundPoint(direction);
  let away = distance(root, params.reference.xyz);
  let rank = unitOf(traits >> 16u);
  let nearest = max(away - ${f(layout.snapMetres * Math.SQRT2)}, 0.0);
  if (away > REACH || away < INNER || rank > revealedShare(nearest) * ${f(REVEALED.fadesOver)} || length(root) - PLANET_RADIUS < SEA_LEVEL + ${f(recipe.growsOverSea)}${isOpenWgsl(plan, 'direction')}) {
    return;
  }
  let broad = broadNormal(root);
  let biome = biomeAt(root, broad);
  let wild = wildTurfOn(direction, biome.rock - biome.kept, biome.snow, biome.sand, 1.0 - dot(broad, direction), length(root) - PLANET_RADIUS) * smoothstep(0.05, 0.5, groundMapAt(direction).y);
  let turf = biome.meadow + wildShare(wild);
  let grows = smoothstep(${f(roots)}, ${f(grown)}, turf) * bladesOn(untrodden(direction, pathMetresAt(direction, away)));
  if (chance > share * grows) {
    return;
  }
  let looks = hash3(vec3i(cell, tile.x), SEED + ${F.salt + 3}u);
  let company = gradientNoise3(flat * ${f(1 / F.companyMetres)}, SEED + ${F.salt + 4}u) * 0.8 + 0.5;
  let species = fract(select(unitOf(looks), company + 0.12 * unitOf(looks), unitOf(looks >> 8u) < ${f(F.keepsCompany)}) + 1.0);
  let bouquet = bouquetOf(biome.meadow, wild, unitOf(looks >> 4u));
  let kind = bouquet.x + min(u32(species * f32(bouquet.y)), bouquet.y - 1u);
  let size = mix(${F.sizes.map(f).join(', ')}, unitOf(looks >> 16u));
  let mound = silkMound(flat);
  let stem = mix(KINDS[kind].form.z, KINDS[kind].form.w, unitOf(h >> 8u)) * wildTallness(wild, turf) * mix(${F.followsMound.map(f).join(', ')}, mound)${recipe.clearings ? ` * mix(1.0, ${f(F.tallerInClearings)}, ${recipe.clearings.called}(direction))` : ''} + mound * ${f(SILK.heaps)};
  var lit = 0.0;
  if (dot(broad, frame.sun.xyz) > -0.1) {
    lit = standingVisibility(root + direction * stem, frame.sun.xyz, SHADOW_STEPS_NEAR);
  }
  let mesh = ${meshes > 1 ? `select(1u, 0u, nearest < ${f(BLOOMS_AROUND)})` : '0u'};
  let counter = mesh * ${SOLID_ARGS}u + 1u;
  let index = atomicAdd(&drawArgs[counter], 1u);
  if (index >= ROOM) {
    atomicSub(&drawArgs[counter], 1u);
    return;
  }
  flowers[mesh * ROOM + index] = Flower(vec4f(root, stem), vec4f(broad, unitOf(looks >> 12u) * 2.0 * PI), vec4f(f32(kind), size, lit, rank));
}
`;
}

const rayWgsl = `
fn cloudsAround(p: vec3f) -> f32 {
  let across = frame.sunRight.xyz * ${f(T.cloudsApart)};
  let over = frame.sunOver.xyz * ${f(T.cloudsApart)};
  return 0.25 * (cloudShade(p + across) + cloudShade(p - across) + cloudShade(p + over) + cloudShade(p - over));
}

fn rayTouching(p: vec3f, up: vec3f, standing: f32) -> f32 {
  let sunUp = smoothstep(${f(T.sunFrom)}, ${f(T.sunBy)}, dot(up, frame.sun.xyz));
  let clouds = cloudShade(p);
  let here = smoothstep(${T.lit.map(f).join(', ')}, treeShade(p) * clouds * standing);
  if (here * sunUp <= 0.0) {
    return 0.0;
  }
  let amongTrees = smoothstep(${T.shadedAround.map(f).join(', ')}, 1.0 - openAround(p, ${f(T.around)}));
  let amongClouds = smoothstep(${T.cloudShade.map(f).join(', ')}, clouds - cloudsAround(p));
  return here * sunUp * max(amongTrees, amongClouds);
}
`;

export function wildflowerDrawWgsl(plan: PlanetPlan, layout: GrassLayout): string {
  const { layer } = layout;
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${PASSING_SHADE_WGSL}
${THROUGH_LIGHT_WGSL}
${TREE_SHADE_WGSL}
${FLOWER_STRUCT}
${WIND_WGSL}
@group(1) @binding(0) var<storage, read> flowers: array<Flower, ${roomForFlowers(layout)}>;

const STEM_WIDTH = ${f(layer.width)};
const STEM_GREEN = vec3f(0.12, 0.2, 0.05);
const GROUND_LIGHT = ${f(layer.groundLight)};

struct FlowerOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) ground: vec3f,
  @location(3) petal: vec3f,
  @location(4) heart: vec3f,
  @location(5) leaf: vec4f,
  @location(6) light: vec4f,
}

${plantMotionWgsl(PLANT_GAITS.flower)}
${REVEALED_WGSL}
${FLOWER_SHAPE_WGSL}
${rayWgsl}
@vertex
fn flowerVertex(@location(0) place: vec4f, @builtin(instance_index) instance: u32) -> FlowerOut {
  let flower = flowers[instance];
  let kind = KINDS[u32(flower.look.x)];
  let press = giantPress(flower.root.xyz);
  let up = normalize(flower.root.xyz);
  let root = flower.root.xyz + up * press;
  let fromWalker = distance(root, frame.centre.xyz);
  let away = distance(root, frame.camera.xyz);
  let there = (1.0 - smoothstep(${f(layer.fadeStart)}, ${f(layer.fadeEnd)}, fromWalker))${layer.growsFrom > 0 ? ` * smoothstep(${f(layer.growsFrom)}, ${f(layer.grownBy)}, fromWalker)` : ''} * (1.0 - smoothstep(${f(layer.cameraFadeStart)}, ${f(layer.cameraFadeEnd)}, away));
  let stands = 1.0 - smoothstep(1.0, ${f(REVEALED.fadesOver)}, flower.look.w / revealedShare(max(fromWalker, away)));
  let grown = there * stands * select(1.0, 0.0, openedAt(root));
  let lens = vec3f(frame.viewProjection[0].y, frame.viewProjection[1].y, frame.viewProjection[2].y);
  let pixel = 2.0 * away / (length(lens) * frame.screen.y);
  let head = headOf(kind) * flower.look.y;
  let seenLarger = clamp(pixel * ${f(SMALLEST_DOT.pixels)} / head, 1.0, ${f(SMALLEST_DOT.grows)});
  let size = flower.look.y * seenLarger * grown;
  let amongGrass = ${changingHeight(F.overClumps)} * ${changingHeight(F.onBareLand)};
  let tall = flower.root.w * amongGrass * grown * keptUnderGiant(press);
  let seed = fract(flower.ground.w * 7.31);
  let bend = leanInWind(tangentPart(windOver(root), up), frame.camera.w, flower.ground.w, windWave(root, frame.camera.w)) + partFrom(frame.walker.xyz, root, up);
  let shortening = 1.0 / (1.0 + 0.5 * dot(bend, bend));
  let top = root + (up + bend) * tall * shortening;
  let axis = normalize(up + bend * 2.0 + vec3f(cos(flower.ground.w), sin(flower.ground.w * 1.7), sin(flower.ground.w)) * 0.28);
  let ray = rayTouching(top, up, flower.look.z);
  let breath = 1.0 + ${f(T.breathes)} * sin(frame.camera.w * ${f((2 * Math.PI) / T.breathSeconds)} + flower.ground.w * 5.0);
  let broad = head * seenLarger * grown * (1.0 + ${f(T.swells)} * ray);
  let stand = Stand(root, up, bend, top, axis, flower.ground.w, seed, tall * shortening, size, broad);
  let part = bloomPart(place, kind, stand, frame.camera.xyz, STEM_WIDTH * grown);
  let leaf = part.leaf;
  var out: FlowerOut;
  out.ground = flower.ground.xyz;
  out.petal = part.petal;
  out.heart = kind.heart.rgb;
  out.leaf = vec4f(place.y, place.z, part.which, seed);
  out.world = leaf.world;
  out.normal = leaf.normal;
  out.clip = clipOf(leaf.world);
  if (grown < 0.02 || leaf.shown < 0.5) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.light = vec4f(flower.look.z * passingShade(top, frame.sun.xyz), ray * breath, place.y, select(1.0, 0.0, kind.form.y == OPEN_FLOWER));
  return out;
}

@fragment
fn flowerFragment(in: FlowerOut, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let seen = 1.0 - smoothstep(0.15, 0.6, max(fwidth(in.leaf.x), fwidth(in.leaf.y)));
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - in.world);
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * in.light.x;
  let ambient = skyAmbient(in.ground, sun);
  if (in.leaf.z == ${f(FLOWER_PART.stem)}) {
    let rise = in.light.z;
    return vec4f(STEM_GREEN * (sunLight * 0.6 * rise + ambient * (0.3 + 0.5 * rise)), 1.0);
  }
  let bloom = bloomPaint(in.leaf, in.petal, in.heart, in.light.w, seen);
  let paint = bloom.paint;
  let thin = bloom.thin;
  let faced = select(-in.normal, in.normal, front);
  let n = normalize(mix(faced, in.ground, GROUND_LIGHT));
  let wrap = clamp((dot(n, sun) + 0.35) / 1.35, 0.0, 1.0);
  let through = (0.25 + 0.75 * shinesThrough(dot(-view, sun), 3.0)) * 0.45 * thin;
  let satin = pow(max(dot(n, normalize(sun + view)), 0.0), 22.0) * 0.14 * thin;
  let glow = mix(paint, vec3f(1.0), ${f(T.whitens)}) * in.light.y * ${f(T.glow)};
  return vec4f(paint * (sunLight * (wrap + through) + ambient * 0.8) + sunLight * satin + glow, 1.0);
}
`;
}
