/** @central Scatters and draws the flowers of every biome on the GPU: the scatter pass picks, for each cell near the walker, the ruling biome and one of its flower kinds; the draw pass shapes the flower meshes into a stem, a heart and layered petals or a spire from FLOWER_KINDS, coloured only from that biome's palette. */
import { landPlaceWgsl } from '../../world/land-place.ts';
import { LEAF_FORM_NAMES } from '../../world/flower-habit.ts';
import { THROUGH_LIGHT_WGSL, sownCellWgsl } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { toOklab, type Colour } from '../../world/colour.ts';
import { COMPANIONS, FLOWER_DENSITY, FLOWER_DRIFTS, FLOWER_KINDS, FULL_BLOOM, litColour, MAX_PETALS, shadeHue, SPRAY, type FlowerKind } from '../../world/flora.ts';
import { EMBER_DUSK } from '../../world/ember-dusk.ts';
import { PALETTE_BLEND_WGSL, roleOf } from '../../world/palette-blend.ts';
import { FLORA_BIOMES } from '../../world/palettes.ts';
import { GARDENS } from '../../world/garden-sites.ts';
import { gardenWgsl } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassLayout } from '../../world/grass-field.ts';
import { SAND_WGSL } from '../../world/sand.wgsl.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { SOLID_ARGS } from '../scattered-pass.ts';
import { FLOWER_PART } from '../../mesh/flower-mesh.ts';
import { FLOWER_FELT_WGSL, FLOWER_LEAF_WGSL, FLOWER_SKIN_WGSL } from './flower-body.wgsl.ts';
import { biomeWgsl, broadNormalWgsl } from './biome.wgsl.ts';
import { STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { PASSING_SHADE_WGSL } from './passing-shade.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { groundMapWgsl, TREAD } from './ground-map.wgsl.ts';
import { PLANT_GAITS, plantMotionWgsl } from './plant-motion.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { mossFlowers } from '../../mesh/temple-moss.ts';
import { buildPlanet } from '../../world/planet.ts';
import { templeOn } from '../../world/temple.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

export const FLOWER_FLOATS = 16;
const FLOWER_DETAILS = 2;
const OFFSET_ALIGNMENT = 256;

export const flowersEach = ({ maxBlades }: GrassLayout): number => Math.ceil(maxBlades / OFFSET_ALIGNMENT) * OFFSET_ALIGNMENT;

const f = (value: number): string => value.toFixed(4);
const vec4 = (colour: Colour, last: number): string => `vec4f(${colour.map(f).join(', ')}, ${f(last)})`;

const KINDS_IN_BIOME_ORDER: readonly FlowerKind[] = FLORA_BIOMES.flatMap((biome) => FLOWER_KINDS.filter((kind) => kind.biome === biome));
const firstOf = (biome: string): number => KINDS_IN_BIOME_ORDER.findIndex((kind) => kind.biome === biome);
const countOf = (biome: string): number => KINDS_IN_BIOME_ORDER.filter((kind) => kind.biome === biome).length;
const companion = (which: number): number => KINDS_IN_BIOME_ORDER.findIndex((kind) => kind.name === COMPANIONS[which]);
const DENSEST = Math.max(...FLORA_BIOMES.map((biome) => FLOWER_DENSITY[biome]));

function kindWgsl(kind: FlowerKind): string {
  const shape = `vec4f(${f(kind.petals)}, ${f(kind.petalLength)}, ${f(kind.petalWidth)}, ${f(kind.pointed)})`;
  const form = `vec4f(${f(kind.cup)}, ${f(kind.spire)}, ${f(kind.stem[0])}, ${f(kind.stem[1])})`;
  const lab = (paint: string, last = 0): string => vec4(toOklab(litColour(kind.biome, paint)), last);
  const role = (paint: string): string => f(roleOf(kind.biome, litColour(kind.biome, paint)));
  const roles = `vec4f(${[kind.petal, kind.petalTip, kind.heart, kind.stalk].map(role).join(', ')})`;
  const shade = vec4(toOklab(shadeHue(kind.biome, kind.petal)), FLORA_BIOMES.indexOf(kind.biome));
  return `Kind(${shape}, ${form}, ${lab(kind.petal, kind.frozen ? 1 : 0)}, ${lab(kind.petalTip, kind.layers)}, ${lab(kind.heart, kind.wild)}, ${lab(kind.stalk, kind.spray)}, ${shade}, ${roles}, ${f(LEAF_FORM_NAMES.indexOf(kind.leaf))})`;
}

const FLOWER_STRUCT = `
struct Flower {
  root: vec4f,
  ground: vec4f,
  look: vec4f,
  felt: vec4f,
}

struct Kind {
  shape: vec4f,
  form: vec4f,
  petal: vec4f,
  tip: vec4f,
  heart: vec4f,
  stalk: vec4f,
  shade: vec4f,
  roles: vec4f,
  leaf: f32,
}

struct FlowerParams {
  patches: array<vec4i, ${GRASS.maxPatches}>,
  reference: vec4f,
}

const KIND_COUNT = ${KINDS_IN_BIOME_ORDER.length};
const KINDS = array<Kind, KIND_COUNT>(
  ${KINDS_IN_BIOME_ORDER.map(kindWgsl).join(',\n  ')}
);
const BIOME_FIRST = array<u32, ${FLORA_BIOMES.length}>(${FLORA_BIOMES.map((biome) => `${firstOf(biome)}u`).join(', ')});
const BIOME_KINDS = array<u32, ${FLORA_BIOMES.length}>(${FLORA_BIOMES.map((biome) => `${countOf(biome)}u`).join(', ')});
const BIOME_DENSITY = array<f32, ${FLORA_BIOMES.length}>(${FLORA_BIOMES.map((biome) => f(FLOWER_DENSITY[biome])).join(', ')});
`;

function templeFlowers(seed: number): { readonly count: number; readonly list: string } {
  const temple = templeOn(buildPlanet(seed));
  const flowers = temple ? mossFlowers(temple).map(({ foot, tall }) => `vec4f(${foot.map((value) => value.toFixed(3)).join(', ')}, ${f(tall)})`) : [];
  return { count: flowers.length, list: flowers.length ? flowers.join(', ') : 'vec4f(0.0)' };
}

export function flowerScatterWgsl(plan: PlanetPlan, layout: GrassLayout): string {
  const { layer } = layout;
  const onTemple = templeFlowers(plan.seed);
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${STANDING_SHADOW_WGSL}
${biomeWgsl(plan)}
${landPlaceWgsl(plan)}
${FLOWER_FELT_WGSL}
${broadNormalWgsl(plan.recipe)}
${gardenWgsl(plan.recipe)}
${SCATTER_HELPERS_WGSL}
${groundMapWgsl(plan)}
${FLOWER_STRUCT}
@group(1) @binding(0) var<uniform> params: FlowerParams;
@group(1) @binding(1) var<storage, read_write> flowers: array<Flower, ${flowersEach(layout) * FLOWER_DETAILS}>;
@group(1) @binding(2) var<storage, read_write> drawArgs: array<atomic<u32>, ${SOLID_ARGS * FLOWER_DETAILS}>;

${sownCellWgsl(layout)}
const REACH = ${layout.reachMetres.toFixed(3)};
const MAX_FLOWERS: u32 = ${flowersEach(layout)}u;
const FULL_REACH = ${f(FULL_BLOOM.gone + FULL_BLOOM.slack)};
const SALT: u32 = ${layer.salt}u;
const PROBE = 0.3;
const DRIFT_SCALE = ${f(1 / FLOWER_DRIFTS.metres)};
const SPECIES_SCALE = ${f(1 / FLOWER_DRIFTS.speciesMetres)};
const DENSEST = ${f(DENSEST)};

struct Rulers {
  first: u32,
  second: u32,
  firstShare: f32,
  secondShare: f32,
}

fn rulingBiomes(biome: Biome) -> Rulers {
  let shares = array<f32, 4>(biome.meadow, biome.sand, biome.snow, biome.rock);
  var rulers = Rulers(0u, 0u, -1.0, -1.0);
  for (var index = 0u; index < 4u; index++) {
    if (shares[index] > rulers.firstShare) {
      rulers = Rulers(index, rulers.first, shares[index], rulers.firstShare);
    } else if (shares[index] > rulers.secondShare) {
      rulers.second = index;
      rulers.secondShare = shares[index];
    }
  }
  return rulers;
}

const ON_TEMPLE = array<vec4f, ${Math.max(1, onTemple.count)}>(${onTemple.list});

fn keep(flower: Flower) {
  let fullOne = select(0u, 1u, distance(flower.root.xyz, params.reference.xyz) < FULL_REACH);
  let counter = fullOne * ${SOLID_ARGS}u + 1u;
  let index = atomicAdd(&drawArgs[counter], 1u);
  if (index >= MAX_FLOWERS) {
    atomicSub(&drawArgs[counter], 1u);
    return;
  }
  flowers[fullOne * MAX_FLOWERS + index] = flower;
}

fn keepOnTemple(which: u32) {
  let place = ON_TEMPLE[which];
  if (distance(place.xyz, params.reference.xyz) > REACH) {
    return;
  }
  let up = normalize(place.xyz);
  let looks = hash3(vec3i(i32(which), 3, 1), SEED + 65u);
  let shadow = select(0.0, standingVisibility(place.xyz + up * 0.3, frame.sun.xyz, SHADOW_STEPS_NEAR), dot(up, frame.sun.xyz) > -0.1);
  let kind = BIOME_FIRST[0] + min(u32(unitOf(looks) * f32(BIOME_KINDS[0])), BIOME_KINDS[0] - 1u);
  keep(Flower(place, vec4f(up, unitOf(looks >> 16u) * 2.0 * PI), vec4f(f32(kind), 0.4 * unitOf(looks >> 8u) - 0.6, shadow, 0.0), vec4f(0.0)));
}

@compute @workgroup_size(64)
fn scatter(@builtin(global_invocation_id) id: vec3u) {
  let site = sownCell(id.x);
  if (!site.isSown) {
    return;
  }
  if (id.x < ${onTemple.count}u) {
    keepOnTemple(id.x);
  }
  let cell = site.at;
  let h = hash3(cell, SEED + 60u + SALT);
  let direction = placeIn(cell, vec2f(unitOf(h), unitOf(h >> 16u)));
  if (isOffFace(cell, direction)) {
    return;
  }
  let traits = hash3(cell, SEED + 61u + SALT);
  let chance = unitOf(traits);
  let flat = direction * PLANET_RADIUS;
  let drift = smoothstep(${f(FLOWER_DRIFTS.driftFrom)}, ${f(FLOWER_DRIFTS.driftFull)}, gradientNoise3(flat * DRIFT_SCALE, SEED + 62u));
  let detail = max(${f(FLOWER_DRIFTS.sparsest)}, frame.tree.w);
  let garden = gardenAt(flat);
  let bedded = garden.x == GARDEN_BED;
  if (garden.x != GARDEN_OUTSIDE && !bedded) {
    return;
  }
  let bedShare = ${f(GARDENS.bedDensity)} * detail;
  if (chance > select(drift * DENSEST * detail, bedShare, bedded)) {
    return;
  }
  if (!bedded && pathMetresAt(direction, 0.0) < ${f(TREAD.flowersFrom)}) {
    return;
  }
  let root = groundPoint(direction);
  if (distance(root, params.reference.xyz) > REACH || length(root) - PLANET_RADIUS < SEA_LEVEL + ${f(plan.recipe.growsOverSea)}) {
    return;
  }
  let biome = biomeAt(root, broadNormal(root));
  let rulers = rulingBiomes(biome);
  let biomeIndex = rulers.first;
  if (chance > select(drift * BIOME_DENSITY[biomeIndex] * detail * smoothstep(0.3, 0.75, rulers.firstShare)${plan.recipe.clearings ? ` * (1.0 - ${plan.recipe.clearings.called}(direction))` : ''}, bedShare, bedded)) {
    return;
  }
  let basis = tangentBasis(direction);
  let across = groundPoint(normalize(root + basis[0] * PROBE)) - groundPoint(normalize(root - basis[0] * PROBE));
  let along = groundPoint(normalize(root + basis[1] * PROBE)) - groundPoint(normalize(root - basis[1] * PROBE));
  var ground = normalize(cross(across, along));
  if (dot(ground, direction) < 0.0) {
    ground = -ground;
  }
  var shadow = 0.0;
  if (dot(ground, frame.sun.xyz) > -0.1) {
    shadow = standingVisibility(root + direction * 0.3, frame.sun.xyz, SHADOW_STEPS_NEAR);
  }
  let looks = hash3(cell, SEED + 63u + SALT);
  let wildSpecies = fract(gradientNoise3(flat * SPECIES_SCALE, SEED + 64u) * 1.7 + 0.5 + 0.3 * unitOf(looks));
  let species = select(wildSpecies, garden.y, bedded);
  let ruling = BIOME_FIRST[biomeIndex] + min(u32(species * f32(BIOME_KINDS[biomeIndex])), BIOME_KINDS[biomeIndex] - 1u);
  let isCompanion = !bedded && biomeIndex == ${FLORA_BIOMES.indexOf('meadow')}u && unitOf(looks >> 8u) < ${f(FLOWER_DRIFTS.companyShare)};
  let companion = select(${companion(0)}u, ${companion(1)}u, gradientNoise3(flat * ${f(1 / FLOWER_DRIFTS.companyMetres)}, SEED + 66u) + 0.4 * (unitOf(looks >> 4u) - 0.5) > 0.0);
  let kindIndex = select(ruling, companion, isCompanion);
  let kind = KINDS[kindIndex];
  let height = mix(kind.form.z, kind.form.w, unitOf(traits >> 16u)) * ${f(FLOWER_DRIFTS.stemScale)};
  let facing = unitOf(looks >> 16u) * 2.0 * PI;
  keep(Flower(vec4f(root, height), vec4f(ground, facing), vec4f(f32(kindIndex), unitOf(looks), shadow, f32(rulers.second) + min(rulers.secondShare / (rulers.firstShare + rulers.secondShare), 0.5)), feltBy(landPlace(root, ground, biome))));
}
`;
}

export function flowerDrawWgsl(plan: PlanetPlan, layout: GrassLayout): string {
  const { layer } = layout;
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${PASSING_SHADE_WGSL}
${FLOWER_STRUCT}
${PALETTE_BLEND_WGSL}
${SAND_WGSL}
${WIND_WGSL}
@group(1) @binding(0) var<storage, read> flowers: array<Flower, ${flowersEach(layout)}>;

const STEM_WIDTH = ${f(layer.width)};
const FADE_START = ${layer.fadeStart.toFixed(2)};
const FADE_END = ${layer.fadeEnd.toFixed(2)};
const CAMERA_FADE_START = ${layer.cameraFadeStart.toFixed(1)};
const CAMERA_FADE_END = ${layer.cameraFadeEnd.toFixed(1)};
const GROUND_LIGHT = ${layer.groundLight.toFixed(2)};
const FROST_GLINT = ${f(FLOWER_DRIFTS.frostGlint)};
const GOLDEN_ANGLE = 2.39996;
const BESIDE_LENS = ${f(FLOWER_DRIFTS.goneByLens)};
const CLEAR_OF_LENS = ${f(FLOWER_DRIFTS.clearOfLens)};
const BLOOM = ${f(FLOWER_DRIFTS.bloomScale)};
const SPARKLE = ${f(FLOWER_DRIFTS.crystalSparkle)};
const SPARKLES_PER_METRE = ${f(FLOWER_DRIFTS.sparklesPerMetre)};
const SPARKLE_BLINKS = ${f(FLOWER_DRIFTS.sparkleBlinksPerSecond)};
const STEM = ${f(FLOWER_PART.stem)};
const FULL_WITHIN = ${f(FULL_BLOOM.within)};
const FULL_GONE = ${f(FULL_BLOOM.gone)};
const LAYER_SHRINKS = ${f(FULL_BLOOM.layerShrinks)};
const LAYER_LIFTS = ${f(FULL_BLOOM.layerLifts)};
const CURL = ${f(FULL_BLOOM.curl)};
const HEART_SHARE = ${f(FULL_BLOOM.heartShare)};
const BASE_SHADE = ${f(FULL_BLOOM.baseShade)};
const HEART_SPREADS = ${f(FULL_BLOOM.heartSpreads)};
const PETAL_VARIETY = ${f(FULL_BLOOM.petalVariety)};
const SPIRE_TOP = ${f(FULL_BLOOM.spireTop)};
const EMBER_GROWTH = ${f(EMBER_DUSK.flowersGrow)};

${THROUGH_LIGHT_WGSL}
${FLOWER_SKIN_WGSL}
struct FlowerOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) ground: vec3f,
  @location(3) color: vec3f,
  @location(4) light: vec4f,
  @location(5) shade: vec3f,
  @location(6) sheet: vec4f,
  @location(7) fromLens: vec3f,
  @location(8) @interpolate(flat) grows: vec3f,
  @location(9) @interpolate(flat) outline: vec3f,
  @location(10) @interpolate(flat) life: vec2f,
}

${plantMotionWgsl({ ...PLANT_GAITS.flower, leans: FLOWER_DRIFTS.sway })}
${FLOWER_LEAF_WGSL}
fn ageOf(kind: Kind, seed: f32, damp: f32) -> Life {
  let life = lifeOf(seed, damp);
  return Life(mix(life.opens, 1.0, kind.petal.a), life.withers * (1.0 - kind.petal.a));
}

struct SprayPoint {
  world: vec3f,
  normal: vec3f,
  isBranch: bool,
  sheet: vec4f,
}

fn sprayPoint(place: vec4f, foot: vec3f, top: vec3f, up: vec3f, reach: f32, size: f32, look: f32, fullness: f32) -> SprayPoint {
  let isBranch = place.x >= ${f(SPRAY.blossoms)};
  let which = select(place.x, place.x - ${f(SPRAY.blossoms)}, isBranch);
  let chance = chancesOf(which, look);
  let turn = which * GOLDEN_ANGLE + look * 40.0;
  let east = eastOf(up);
  let outward = east * cos(turn) + cross(up, east) * sin(turn);
  let wide = sqrt(chance.x);
  let away = outward * wide + up * (${f(SPRAY.tall)} * (1.0 - wide * wide) * (0.35 + 0.65 * chance.y) - ${f(SPRAY.hangs)} * wide * chance.z);
  let blossom = top + away * reach;
  let toCamera = normalize(frame.camera.xyz - blossom);
  let across = normalize(cross(toCamera, up) + east * 1e-4);
  if (isBranch) {
    let fork = mix(foot, top, ${f(SPRAY.branchesFrom)} + 0.5 * chance.y);
    let along = mix(fork, blossom, place.y) + up * reach * 0.12 * sin(PI * place.y);
    return SprayPoint(along + across * 0.5 * place.z * STEM_WIDTH * ${f(SPRAY.branchWidth)} * size * fullness, up, true, vec4f(0.0, 0.0, 1.0, 1.0));
  }
  let isExtra = place.x >= ${f(MAX_PETALS)};
  let shown = select(mix(${f(SPRAY.farBlossomScale)}, 1.0, fullness), fullness, isExtra) * (0.7 + 0.6 * chance.z);
  let soft = petalHalf(place.y, 0.5, fullness);
  let broad = shown * ${f(SPRAY.blossomScale)} * BLOOM * size * ${f(SPRAY.blossomLength)};
  let puff = across * place.z * soft * 0.5 + cross(across, toCamera) * (0.5 - place.y);
  return SprayPoint(blossom + puff * broad, normalize(away + up), false, vec4f(place.z * soft * 0.5 * broad, place.y * broad, broad, broad));
}

fn petalAlong(row: f32, widest: f32) -> f32 {
  return select(widest + (1.0 - widest) * (2.0 * row - 1.0), widest * 2.0 * row, row < 0.5);
}

@vertex
fn flowerVertex(@location(0) place: vec4f, @builtin(instance_index) instance: u32) -> FlowerOut {
  let flower = flowers[instance];
  let kind = KINDS[u32(flower.look.x)];
  if (castsNowhere(flower.root.xyz)) {
    return FlowerOut();
  }
  let press = giantPress(flower.root.xyz);
  let up = normalize(flower.root.xyz);
  let root = flower.root.xyz + up * press;
  let nearWalker = 1.0 - smoothstep(FADE_START, FADE_END, distance(root, frame.centre.xyz));
  let nearCamera = 1.0 - smoothstep(CAMERA_FADE_START, CAMERA_FADE_END, distance(root, frame.camera.xyz));
  let offLens = smoothstep(BESIDE_LENS, CLEAR_OF_LENS, distance(root + up * flower.root.w, frame.camera.xyz));
  let grown = nearWalker * nearCamera * offLens * select(1.0, 0.0, openedAt(root));
  let size = grown * (0.8 + 0.45 * flower.look.y) * (1.0 + EMBER_GROWTH * frame.ember.w);
  let height = flower.root.w * tallHere(flower.felt) * size * keptUnderGiant(press);
  let east = eastOf(up);
  let north = cross(up, east);
  let bend = leanInWind(tangentPart(windOver(root), up), frame.camera.w, flower.ground.w, windWave(root, frame.camera.w)) + partFrom(frame.walker.xyz, root, up);
  let shortening = 1.0 / (1.0 + 0.5 * dot(bend, bend));
  var out: FlowerOut;
  var world = root;
  var normal = flower.ground.xyz;
  let home = u32(kind.shade.a);
  let neighbour = u32(flower.look.w);
  let neighbourShare = fract(flower.look.w);
  let states = dayStateShares(frame.sun.xyz, up);
  var color = linearOfOklab(kind.stalk.xyz + paletteStep(home, neighbour, neighbourShare, u32(kind.roles.w), states)) * greenHere(flower.felt);
  var shade = color;
  var rise = 0.0;
  var part = 0.0;
  var sheet = vec4f(0.0);
  var isCut = 0.0;
  let life = ageOf(kind, flower.look.y, flower.felt.x);
  var ages = life;
  var grows = ${f(FLOWER_PART.petal)};
  let fullness = (1.0 - smoothstep(FULL_WITHIN, FULL_GONE, distance(root, frame.centre.xyz))) * (1.0 - smoothstep(${f(FULL_BLOOM.lensWithin)}, ${f(FULL_BLOOM.lensGone)}, distance(flower.root.xyz, frame.camera.xyz)));
  let spired = step(0.01, kind.form.y);
  let varied = 0.85 + 0.3 * fract(flower.look.y * 7.3);
  let heart = kind.heart.xyz + paletteStep(home, neighbour, neighbourShare, u32(kind.roles.z), states);
  if (place.x == STEM) {
    let across = normalize(cross(up, tangentPart(frame.camera.xyz - root, up)) + east * 1e-4);
    world = stemAt(root, up, bend, height * shortening, place.y, flower.ground.w) + across * 0.5 * place.z * STEM_WIDTH * size * stemThickness(place.y) * select(1.0, ${f(SPRAY.stemWidth)}, kind.stalk.a > 0.0);
    normal = normalize(across * place.z + cross(across, up) * 0.7);
    rise = place.y;
    sheet = vec4f(place.z * 0.25 * PI * STEM_WIDTH * size, place.y * height, max(height, 0.05), PI * STEM_WIDTH * size);
    grows = STEM;
  } else if (place.x <= ${f(FLOWER_PART.leaf)}) {
    let leaf = flowerLeafOf(place, root, up, bend, height * shortening, flower.ground.w, flower.look.y, fullness, Habit(life, kind.leaf));
    world = leaf.world;
    normal = leaf.normal;
    sheet = leaf.sheet;
    rise = 0.35 + 0.65 * leaf.rise;
    color = mix(color, LEAF_GREEN * 1.6, 0.6 * (1.0 - kind.petal.a));
    shade = color;
    grows = place.x;
  } else if (place.x < STEM && kind.stalk.a > 0.0) {
    world = root;
  } else if (place.x < STEM) {
    let axis = noddedAxis(normalize(up + bend * 2.0), up, flower.ground.w, life);
    let turn = place.z * 2.0 * PI;
    let radial = normalize(tangentPart(east * cos(turn) + north * sin(turn), axis));
    let slope = place.y * 0.5 * PI;
    let radius = HEART_SHARE * kind.shape.y * size * BLOOM * fullness * (1.0 - spired) * (1.0 - kind.petal.a) * smoothstep(0.45, 1.0, life.opens);
    normal = normalize(radial * cos(slope) + axis * sin(slope));
    world = root + (up + bend) * height * shortening + normal * radius;
    
    sheet = vec4f(vec2f(cos(turn), sin(turn)) * (1.0 - place.y) * 0.5 * PI * radius, vec2f(PI * radius));
    grows = place.x;
    color = linearOfOklab(heart) * varied * mix(0.55, 1.1, place.y);
    shade = color;
    rise = 1.0;
    part = 1.0;
  } else if (kind.stalk.a > 0.0) {
    let top = root + (up + bend) * height * shortening;
    let spray = sprayPoint(place, root, top, normalize(up + bend), kind.stalk.a * size, size, flower.look.y, fullness);
    world = spray.world;
    normal = spray.normal;
    sheet = spray.sheet;
    rise = 1.0;
    if (!spray.isBranch) {
      let blush = fract(place.x * 0.618 + flower.look.y);
      let petalStep = paletteStep(home, neighbour, neighbourShare, u32(kind.roles.x), states);
      let bright = ${f(SPRAY.brightness)} * (0.85 + 0.3 * blush);
      color = bright * linearOfOklab(mix(kind.petal.xyz + petalStep, kind.tip.xyz + petalStep, blush * 0.6));
      shade = bright * linearOfOklab(kind.shade.xyz + petalStep);
      part = 1.0;
    }
  } else {
    let slot = place.x % kind.shape.x;
    let layer = floor(place.x / kind.shape.x);
    let share = (slot + layer / kind.tip.a) / kind.shape.x;
    let level = 1.0 - kind.form.y * share;
    let top = stemAt(root, up, bend, height * shortening, level, flower.ground.w);
    let axis = noddedAxis(normalize(up + bend * 2.0 * level), up, flower.ground.w, Life(mix(life.opens, 1.0, spired), life.withers * (1.0 - 0.7 * spired)));
    let wild = kind.heart.a;
    let chance = chancesOf(place.x, flower.look.y);
    let angle = flower.ground.w + mix(share * 2.0 * PI, place.x * GOLDEN_ANGLE, spired) + wild * (chance.y - 0.5) * 1.5;
    let radial = normalize(tangentPart(east * cos(angle) + north * sin(angle), axis));
    let inner = layer * (1.0 - spired);
    let lifted = kind.form.x + wild * (chance.z - 0.5) * 1.3 + inner * LAYER_LIFTS;
    ages = Life(mix(life.opens, smoothstep(0.0, 0.45, share + 1.25 * life.opens - 1.0), spired), mix(life.withers, smoothstep(0.0, 0.5, 1.6 * life.withers - 0.9 * (1.0 - share)), spired));
    let pose = petalInLife(ages, lifted, chance);
    let reach = normalize(radial * cos(pose.lift) + axis * sin(pose.lift));
    let side = cross(axis, radial);
    let taper = mix(1.0, mix(SPIRE_TOP, 1.15, share), spired * fullness) * (1.0 - inner * LAYER_SHRINKS);
    let opened = taper * select(fullness, 1.0, layer < 0.5) * step(layer + 0.5, kind.tip.a);
    let long = kind.shape.y * size * BLOOM * opened * (1.0 + wild * (chance.x * 1.7 - 0.6)) * pose.long;
    let wide = kind.shape.z * size * BLOOM * opened * (1.0 + wild * (chance.y - 0.5)) * pose.wide;
    let soft = fullness * (1.0 - kind.petal.a);
    let along = petalAlong(place.y, kind.shape.w);
    let aside = place.z * select(petalHalf(along, kind.shape.w, soft), petalRoom(along, kind.shape.w, soft), place.w > 0.0);
    isCut = place.w;
    let droop = 0.25 * (1.0 - min(kind.form.x, 1.0));
    let downward = normalize(cross(side, reach - axis * 2.0 * droop * along));
    world = top + (reach * along - axis * droop * along * along) * long + (side * aside - downward * (CURL * soft * aside * aside + pose.ruffles * soft * along * place.z)) * 0.5 * wide;
    normal = normalize(downward + side * 2.0 * CURL * soft * aside);
    sheet = vec4f(aside * 0.5 * wide, along * long, max(long, 1e-5), max(wide, 1e-5));
    let petalStep = paletteStep(home, neighbour, neighbourShare, u32(kind.roles.x), states);
    let tip = kind.tip.xyz + paletteStep(home, neighbour, neighbourShare, u32(kind.roles.y), states);
    let deep = varied * mix(1.0, mix(BASE_SHADE, 1.0, smoothstep(0.0, 0.7, along)) * (1.0 + PETAL_VARIETY * (chance.x - 0.5)), soft);
    let beyondHeart = smoothstep(0.0, 0.35 + HEART_SPREADS * soft * (1.0 - spired), along);
    color = deep * linearOfOklab(mix(heart, mix(kind.petal.xyz + petalStep, tip, smoothstep(0.5, 1.0, along)), beyondHeart));
    shade = deep * linearOfOklab(mix(heart, kind.shade.xyz + petalStep, beyondHeart));
    rise = 1.0;
    part = 1.0;
  }
  out.clip = clipOf(world);
  if (grown < 0.02) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.world = world;
  out.sheet = sheet;
  out.outline = vec3f(kind.shape.w, fullness * (1.0 - kind.petal.a), isCut);
  out.life = vec2f(ages.opens, ages.withers);
  out.fromLens = world - frame.camera.xyz;
  out.grows = vec3f(grows, fract(flower.look.y * 9.7 + place.x * 0.618), kind.leaf);
  out.normal = normal;
  out.ground = flower.ground.xyz;
  out.color = color;
  out.shade = shade;
  out.light = vec4f(flower.look.z * passingShade(world, frame.sun.xyz), rise, part, kind.petal.a);
  return out;
}

@fragment
fn flowerFragment(in: FlowerOut, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let across = dpdx(in.fromLens);
  let down = dpdy(in.fromLens);
  let facet = normalize(cross(across, down));
  let sheet = flowerSheet(in.sheet, in.grows.y, 1.0);
  let life = Life(in.life.x, in.life.y);
  let isLeaf = in.grows.x <= ${f(FLOWER_PART.leaf)};
  if (cutAway(in.world) || ((isLeaf || in.outline.z > 0.5) && isOffFlower(in.grows.x, sheet, in.outline.x, in.outline.y, Habit(life, in.grows.z)))) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - in.world);
  let frozen = in.light.w * in.light.z;
  let isGreen = in.grows.x == STEM || isLeaf;
  let skin = flowerGrown(in.grows.x, sheet);
  let grown = Grown(mix(skin.tone, vec3f(1.0), 0.6 * frozen), skin.climbs * (1.0 - frozen));
  let smoothNormal = select(select(-in.normal, in.normal, front), faceForward(in.normal, in.fromLens, in.normal), isGreen);
  let faceNormal = normalize(mix(smoothNormal, facet * sign(dot(facet, view) + 1e-5), frozen));
  let n = flowerNormal(grown, normalize(mix(faceNormal, in.ground, GROUND_LIGHT * (1.0 - frozen))), across, down);
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * in.light.x;
  let rise = in.light.y;
  let petal = in.light.z;
  let wrap = clamp((dot(n, sun) + 0.35) / 1.35, 0.0, 1.0);
  let inTheLight = wrap * in.light.x;
  let isPetal = in.grows.x >= 0.0 && in.outline.y > 0.0;
  let painted = mix(in.shade, in.color, inTheLight);
  let aged = select(select(painted, leafInTime(painted, sheet, life), isLeaf), petalInTime(painted, sheet, life, max(select(1.0, 0.0, front), smoothstep(0.2, 0.6, 1.0 - life.opens))), isPetal);
  let albedo = grown.tone * aged * mix(0.45 + 0.4 * rise, 1.0, petal);
  let through = shinesThrough(dot(-view, sun), 3.0) * 0.5 * max(petal, select(0.0, 1.0, isLeaf));
  let ambient = skyAmbient(in.ground, sun) * (0.35 + 0.45 * rise);
  let glint = pow(clamp(dot(faceNormal, normalize(sun + view)), 0.0, 1.0), 48.0) * FROST_GLINT * frozen;
  let rim = pow(max(1.0 - abs(dot(faceNormal, view)), 0.0), 3.0) * 0.5 * frozen;
  let grain = floor(in.world * SPARKLES_PER_METRE);
  let blink = floor(frame.camera.w * SPARKLE_BLINKS + dot(view, vec3f(31.0, 17.0, 23.0)));
  let twinkle = step(0.965, fract(sin(dot(grain, vec3f(12.9898, 78.233, 37.719)) + blink * 4.137) * 43758.5453)) * SPARKLE * frozen;
  let color = albedo * (sunLight * (wrap + through) + ambient * (1.0 + rim)) + sunLight * (glint + twinkle) + ambient * twinkle * 0.3;
  return vec4f(color, 1.0);
}
`;
}
