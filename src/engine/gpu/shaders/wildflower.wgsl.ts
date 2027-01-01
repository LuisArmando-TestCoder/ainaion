/** @central Sows and draws the little flowers of wildflowers.ts on the open land, and by the same rules those of temple-flowers.ts on the floors of the temple. The scatter pass asks each cell whether it holds a flower, wherever silky grass grows, and picks its kind from the bouquet of its ground; the draw pass shapes it by flower-shape.wgsl.ts, lights them with the sun that reaches them, and lets them glow where a ray falls into shade. */
import { landPlaceWgsl } from '../../world/land-place.ts';
import { THROUGH_LIGHT_WGSL, sownCellWgsl } from '../../techniques/index.ts';
import { TURF } from '../../world/meadow-paint.ts';
import { FLOWER_PART } from '../../mesh/flower-mesh.ts';
import { BLOT_PART } from '../../mesh/wildflower-mesh.ts';
import { bouquetSpans, MEADOW_FIELD } from '../../world/bouquets.ts';
import { gardenWgsl } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassLayout } from '../../world/grass-field.ts';
import { isOpenWgsl, type PlanetPlan } from '../../world/planet-recipe.ts';
import { SILK, SILK_WGSL } from '../../world/silk.ts';
import { type FlowerField, SMALLEST_DOT, SUN_TOUCH } from '../../world/wildflowers.ts';
import { TEMPLE_MEADOW } from '../../world/temple-meadow.ts';
import { WILD_TURF_WGSL } from '../../world/wild-turf.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { SOLID_ARGS } from '../scattered-pass.ts';
import { biomeWgsl, broadNormalWgsl } from './biome.wgsl.ts';
import { STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { FLOWER_FELT_WGSL, FLOWER_BODY } from './flower-body.wgsl.ts';
import { FLOWER_SHAPE_WGSL, flowerKindsWgsl, revealedWgsl } from './flower-shape.wgsl.ts';
import { groundMapWgsl } from './ground-map.wgsl.ts';
import { HALL_PLANT_LIGHT_WGSL } from './hall-plant-light.wgsl.ts';
import { PASSING_SHADE_WGSL } from './passing-shade.wgsl.ts';
import { PLANT_GAITS, plantMotionWgsl } from './plant-motion.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { TEMPLE_BED_WGSL } from './temple-bed.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { TREE_SHADE_WGSL } from './tree-shade.wgsl.ts';
import { f } from './wgsl-values.ts';

export const WILDFLOWER_FLOATS = 16;
const OFFSET_ALIGNMENT = 256;
const T = SUN_TOUCH;
const changingHeight = ({ from, by, times }: FlowerField['overClumps']): string => `mix(1.0, ${f(times)}, smoothstep(${f(from)}, ${f(by)}, fromWalker))`;

export const roomForFlowers = ({ maxBlades }: Pick<GrassLayout, 'maxBlades'>, { densest, roomToSpare }: Pick<FlowerField, 'densest' | 'roomToSpare'> = MEADOW_FIELD): number => Math.ceil((maxBlades * densest * roomToSpare) / OFFSET_ALIGNMENT) * OFFSET_ALIGNMENT;

const flowerStructWgsl = ({ kinds }: FlowerField): string => `
struct Flower {
  root: vec4f,
  ground: vec4f,
  look: vec4f,
  felt: vec4f,
}

struct FlowerParams {
  patches: array<vec4i, ${GRASS.maxPatches}>,
  reference: vec4f,
}

${flowerKindsWgsl(kinds)}
`;

const BOUQUET_WGSL = `
fn bouquetOf(meadow: f32, wild: vec3f, drawn: f32) -> vec2u {
  let at = drawn * (meadow + wild.x + wild.y + wild.z);
  let ground = select(select(select(3u, 2u, at < meadow + wild.x + wild.y), 1u, at < meadow + wild.x), 0u, at < meadow);
  return array<vec2u, 4>(${bouquetSpans().map(({ first, kinds }) => `vec2u(${first}u, ${kinds}u)`).join(', ')})[ground];
}
`;

interface Rooting {
  readonly storeys: number;
  readonly bed: string;
  readonly isLeftOut: string;
  readonly root: string;
  readonly under: string;
  readonly ground: string;
  readonly kind: string;
  readonly tallness: string;
  readonly felt: string;
}

function rootingIn(field: FlowerField, plan: PlanetPlan): Rooting {
  const [roots, grown] = TURF.rootsIn;
  if (field.soil === 'temple floors') {
    return {
      storeys: TEMPLE_MEADOW.storeys,
      bed: TEMPLE_BED_WGSL,
      isLeftOut: `  if (chance > share || isOffFace(cell, direction)) {
    return;
  }
  let bed = bedAt(direction, storey, ${f(field.keepsOff)});
  if (bed.x <= 0.0) {
    return;
  }`,
      root: 'direction * bed.x',
      under: '',
      ground: `  let broad = direction;
  let grows = 1.0;`,
      kind: `  let kind = min(u32(species * ${f(field.kinds.length)}), ${field.kinds.length - 1}u);`,
      tallness: 'bed.y',
      felt: 'vec4f(0.0)',
    };
  }
  return {
    storeys: 1,
    bed: `${WILD_TURF_WGSL}
${BOUQUET_WGSL}`,
    isLeftOut: `  if (chance > share || isOffFace(cell, direction) || gardenAt(flat).x != GARDEN_OUTSIDE) {
    return;
  }`,
    root: 'groundPoint(direction)',
    under: ` || length(root) - PLANET_RADIUS < SEA_LEVEL + ${f(plan.recipe.growsOverSea)}${isOpenWgsl(plan, 'direction')}`,
    ground: `  let broad = broadNormal(root);
  let biome = biomeAt(root, broad);
  let wild = wildTurfOn(direction, biome.rock - biome.kept, biome.snow, biome.sand, 1.0 - dot(broad, direction), length(root) - PLANET_RADIUS) * smoothstep(0.05, 0.5, groundMapAt(direction).y);
  let turf = biome.meadow + wildShare(wild);
  let grows = smoothstep(${f(roots)}, ${f(grown)}, turf) * bladesOn(untrodden(direction, pathMetresAt(direction, away)));`,
    kind: `  let bouquet = bouquetOf(biome.meadow, wild, unitOf(looks >> 4u));
  let kind = bouquet.x + min(u32(species * f32(bouquet.y)), bouquet.y - 1u);`,
    tallness: 'wildTallness(wild, turf)',
    felt: 'feltBy(landPlace(root, broad, biome))',
  };
}

export function wildflowerScatterWgsl(plan: PlanetPlan, layout: GrassLayout, meshes: number, field: FlowerField = MEADOW_FIELD): string {
  const { recipe } = plan;
  const F = field;
  const room = roomForFlowers(layout, field);
  const rooting = rootingIn(field, plan);
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${STANDING_SHADOW_WGSL}
${biomeWgsl(plan)}
${landPlaceWgsl(plan)}
${FLOWER_FELT_WGSL}
${broadNormalWgsl(recipe)}
${gardenWgsl(recipe)}
${SCATTER_HELPERS_WGSL}
${groundMapWgsl(plan)}
${SILK_WGSL}
${rooting.bed}
${flowerStructWgsl(field)}
@group(1) @binding(0) var<uniform> params: FlowerParams;
@group(1) @binding(1) var<storage, read_write> flowers: array<Flower, ${room * meshes}>;
@group(1) @binding(2) var<storage, read_write> drawArgs: array<atomic<u32>, ${SOLID_ARGS * meshes}>;

${sownCellWgsl(layout)}
const REACH = ${f(layout.reachMetres)};
const INNER = ${f(layout.innerMetres)};
const ROOM: u32 = ${room}u;
${revealedWgsl(F.revealed)}
fn sow(id: vec3u, storey: u32) {
  let site = sownCell(id.x);
  if (!site.isSown) {
    return;
  }
  let cell = site.at;
  let traits = hash3(cell, SEED + ${F.salt}u);
  let chance = unitOf(traits);
  if (chance > ${f(F.densest)}) {
    return;
  }
  let h = hash3(cell, SEED + ${F.salt + 1}u);
  let direction = placeIn(cell, vec2f(unitOf(h), unitOf(h >> 16u)));
  let flat = direction * PLANET_RADIUS;
  let drift = smoothstep(${F.drift.map(f).join(', ')}, gradientNoise3(flat * ${f(1 / F.driftMetres)}, SEED + ${F.salt + 2}u) + 0.25);
  let share = mix(${f(F.sparsest)}, ${f(F.densest)}, drift * drift);
${rooting.isLeftOut}
  let root = ${rooting.root};
  let away = distance(root, params.reference.xyz);
  let rank = unitOf(traits >> 16u);
  let nearest = max(away - ${f(layout.snapMetres * Math.SQRT2)}, 0.0);
  if (away > REACH || away < INNER || rank > revealedShare(nearest) * ${f(F.revealed.fadesOver)}${rooting.under}) {
    return;
  }
${rooting.ground}
  if (chance > share * grows) {
    return;
  }
  let looks = hash3(cell, SEED + ${F.salt + 3}u);
  let company = gradientNoise3(flat * ${f(1 / F.companyMetres)}, SEED + ${F.salt + 4}u) * 0.8 + 0.5;
  let species = fract(select(unitOf(looks), company + 0.12 * unitOf(looks), unitOf(looks >> 8u) < ${f(F.keepsCompany)}) + 1.0);
${rooting.kind}
  let size = mix(${F.sizes.map(f).join(', ')}, unitOf(looks >> 16u));
  let mound = silkMound(flat);
  let stem = mix(KINDS[kind].form.z, KINDS[kind].form.w, unitOf(h >> 8u)) * ${rooting.tallness} * mix(${F.followsMound.map(f).join(', ')}, mound)${recipe.clearings ? ` * mix(1.0, ${f(F.tallerInClearings)}, ${recipe.clearings.called}(direction))` : ''} + mound * ${f(SILK.heaps)};
  var lit = 0.0;
  if (dot(broad, frame.sun.xyz) > -0.1) {
    lit = standingVisibility(root + direction * stem, frame.sun.xyz, SHADOW_STEPS_NEAR);
  }
  let mesh = ${meshes > 1 ? `select(1u, 0u, nearest < ${f(F.bloomsAround)})` : '0u'};
  let counter = mesh * ${SOLID_ARGS}u + 1u;
  let index = atomicAdd(&drawArgs[counter], 1u);
  if (index >= ROOM) {
    atomicSub(&drawArgs[counter], 1u);
    return;
  }
  flowers[mesh * ROOM + index] = Flower(vec4f(root, stem), vec4f(broad, unitOf(looks >> 12u) * 2.0 * PI), vec4f(f32(kind), size, lit, rank), ${rooting.felt});
}

@compute @workgroup_size(64)
fn scatter(@builtin(global_invocation_id) id: vec3u) {
  for (var storey = 0u; storey < ${rooting.storeys}u; storey++) {
    sow(id, storey);
  }
}
`;
}

const PAINT_WITH_HEART = 'mix(bloom.paint, in.heart, step(0.0, leaf.z) * (1.0 - in.light.w) * smoothstep(0.3, 0.2, leaf.x))';

const petalledBlotWgsl = (petals: number): string => `  let turned = atan2(leaf.y, leaf.x) + leaf.w * 6.2831853;
  if (leaf.z == ${f(BLOT_PART)} && length(leaf.xy) > 0.52 + 0.16 * cos(${f(petals)} * turned)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
`;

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

interface Lighting {
  readonly room: string;
  readonly air: string;
  readonly ray: string;
  readonly carried: string;
  readonly worked: string;
  readonly sun: string;
  readonly sky: string;
  readonly seen: string;
}

const lightingOf = ({ soil }: FlowerField): Lighting => (soil === 'open land'
  ? { room: '', air: 'windOver(root)', ray: 'rayTouching(top, up, flower.look.z)', carried: '', worked: '', sun: 'sunLightAt(in.world, sun, frame.sun.w) * in.light.x', sky: 'skyAmbient(in.ground, sun)', seen: '' }
  : {
    room: `${HALL_PLANT_LIGHT_WGSL}
fn rayOnFlower(top: vec3f, up: vec3f, standing: f32) -> f32 {
  let p = hallPointOf(top);
  if (isIndoors(p)) {
    return rayInRoom(p);
  }
  return rayTouching(top, up, standing);
}

fn sunOnFlower(world: vec3f, standing: f32) -> vec3f {
  let p = hallPointOf(world);
  if (isIndoors(p)) {
    return shaftInRoom(p, world);
  }
  return sunLightAt(world, frame.sun.xyz, frame.sun.w) * standing;
}

fn skyOnFlower(root: vec3f, ground: vec3f) -> vec3f {
  let p = hallPointOf(root);
  if (isIndoors(p)) {
    return roomLight(p);
  }
  return skyAmbient(ground, frame.sun.xyz);
}
`,
    air: 'windOver(root) * breezeAt(root)',
    ray: 'rayOnFlower(top, up, flower.look.z)',
    carried: '\n  @location(7) sunned: vec3f,\n  @location(8) @interpolate(flat) sky: vec3f,\n  @location(9) haze: vec3f,',
    worked: '\n  out.sunned = sunOnFlower(leaf.world, out.light.x);\n  out.sky = skyOnFlower(root, flower.ground.xyz);\n  out.haze = hazeBefore(top, seed);',
    sun: 'in.sunned',
    sky: 'in.sky',
    seen: ' + in.haze',
  });

export function wildflowerDrawWgsl(plan: PlanetPlan, layout: GrassLayout, field: FlowerField = MEADOW_FIELD): string {
  const F = field;
  const lighting = lightingOf(field);
  const { layer } = layout;
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${PASSING_SHADE_WGSL}
${THROUGH_LIGHT_WGSL}
${TREE_SHADE_WGSL}
${flowerStructWgsl(field)}
${WIND_WGSL}
@group(1) @binding(0) var<storage, read> flowers: array<Flower, ${roomForFlowers(layout, field)}>;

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
  @location(5) spot: vec2f,
  @location(6) light: vec4f,${lighting.carried}
  @location(10) sheet: vec4f,
  @location(11) fromLens: vec3f,
  @location(12) @interpolate(flat) grows: vec4f,
  @location(13) @interpolate(flat) habit: vec3f,
}

${plantMotionWgsl(PLANT_GAITS.flower)}
${revealedWgsl(F.revealed)}
${FLOWER_SHAPE_WGSL}
${rayWgsl}
${lighting.room}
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
  let stands = 1.0 - smoothstep(1.0, ${f(F.revealed.fadesOver)}, flower.look.w / revealedShare(max(fromWalker, away)));
  let grown = there * stands * select(1.0, 0.0, openedAt(root));
  let lens = vec3f(frame.viewProjection[0].y, frame.viewProjection[1].y, frame.viewProjection[2].y);
  let pixel = 2.0 * away / (length(lens) * frame.screen.y);
  let head = headOf(kind) * flower.look.y;
  let seenLarger = clamp(pixel * ${f(SMALLEST_DOT.pixels)} / head, 1.0, ${f(SMALLEST_DOT.grows)});
  let size = flower.look.y * seenLarger * grown;
  let amongGrass = ${changingHeight(F.overClumps)} * ${changingHeight(F.onBareLand)};
  let tall = flower.root.w * tallHere(flower.felt) * amongGrass * grown * keptUnderGiant(press);
  let seed = fract(flower.ground.w * 7.31);
  let bend = leanInWind(tangentPart(${lighting.air}, up), frame.camera.w, flower.ground.w, windWave(root, frame.camera.w)) + partFrom(frame.walker.xyz, root, up);
  let shortening = 1.0 / (1.0 + 0.5 * dot(bend, bend));
  let top = root + (up + bend) * tall * shortening;
  let axis = normalize(up + bend * 2.0 + vec3f(cos(flower.ground.w), sin(flower.ground.w * 1.7), sin(flower.ground.w)) * ${f(F.tilts)});
  let ray = ${lighting.ray};
  let breath = 1.0 + ${f(T.breathes)} * sin(frame.camera.w * ${f((2 * Math.PI) / T.breathSeconds)} + flower.ground.w * 5.0);
  let broad = ${f(F.blots.wide)} * head * seenLarger * grown * (1.0 + ${f(T.swells)} * ray);
  let stand = Stand(root, up, bend, top, axis, flower.ground.w, seed, tall * shortening, size, broad, 1.0 - smoothstep(${f(0.65 * F.leavesWithin)}, ${f(F.leavesWithin)}, max(away, fromWalker)), lifeOf(seed, flower.felt.x), greenHere(flower.felt));
  let part = bloomPart(place, kind, stand, frame.camera.xyz, STEM_WIDTH * grown);
  let leaf = part.leaf;
  let isFloret = select(1.0, 0.0, kind.form.y == OPEN_FLOWER);
  var out: FlowerOut;
  out.ground = flower.ground.xyz;
  out.petal = part.petal;
  out.heart = kind.heart.rgb;
  out.spot = place.yz;
  out.world = leaf.world;
  out.normal = leaf.normal;
  out.sheet = leaf.sheet;
  out.habit = vec3f(part.life.opens, part.life.withers, kind.leaf);
  out.grows = vec4f(part.which, fract(seed + place.x * 0.618), kind.shape.w, place.w * isFloret);
  out.fromLens = leaf.world - frame.camera.xyz;
  out.clip = clipOf(leaf.world);
  if (grown < 0.02 || leaf.shown < 0.5) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.light = vec4f(flower.look.z * passingShade(top, frame.sun.xyz), ray * breath, part.rise, isFloret);${lighting.worked}
  return out;
}

@fragment
fn flowerFragment(in: FlowerOut, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let leaf = vec4f(in.spot, in.grows.xy);
  let seen = 1.0 - smoothstep(0.15, 0.6, max(fwidth(leaf.x), fwidth(leaf.y)));
  let sheet = bloomSheet(in.sheet, leaf.z, leaf.w, in.light.w);
  let habit = Habit(Life(in.habit.x, in.habit.y), in.habit.z);
  let across = dpdx(in.fromLens);
  let down = dpdy(in.fromLens);
  if (cutAway(in.world) || isOffBloom(leaf, sheet, in.light.w, in.grows.zw, habit)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - in.world);
  let sunLight = ${lighting.sun};
  let ambient = ${lighting.sky};
  if (leaf.z == ${f(FLOWER_PART.stem)} || leaf.z <= ${f(FLOWER_PART.leaf)}) {
    let isLeaf = leaf.z <= ${f(FLOWER_PART.leaf)};
    let rise = select(in.light.z, 0.35 + 0.65 * in.light.z, isLeaf);
    let grown = flowerGrown(leaf.z, sheet);
    let n = flowerNormal(grown, faceForward(normalize(in.normal), -view, in.normal), across, down);
    let wrap = clamp((dot(n, sun) + 0.35) / 1.35, 0.0, 1.0);
    let through = select(0.0, ${f(FLOWER_BODY.lets)} * (0.2 + 0.8 * shinesThrough(dot(-view, sun), 3.0)), isLeaf);
    let gleam = pow(max(dot(n, normalize(sun + view)), 0.0), 28.0) * 0.05;
    return vec4f(select(STEM_GREEN * in.petal, leafInTime(in.petal, sheet, habit.life), isLeaf) * grown.tone * (sunLight * (wrap + through) * rise + ambient * (0.3 + 0.5 * rise)) + sunLight * gleam * rise${lighting.seen}, 1.0);
  }
${F.blots.petals > 0 ? petalledBlotWgsl(F.blots.petals) : ''}  let bloom = bloomPaint(leaf, in.petal, in.heart, in.light.w, seen, sheet, habit.life, select(1.0, 0.0, front));
  let grown = flowerGrown(leaf.z, sheet);
  let paint = grown.tone * ${F.heartsOnPetals ? PAINT_WITH_HEART : 'bloom.paint'};
  let thin = bloom.thin;
  let faced = select(-in.normal, in.normal, front);
  let n = flowerNormal(grown, normalize(mix(faced, in.ground, GROUND_LIGHT)), across, down);
  let wrap = clamp((dot(n, sun) + 0.35) / 1.35, 0.0, 1.0);
  let through = (0.25 + 0.75 * shinesThrough(dot(-view, sun), 3.0)) * thin;
  let satin = pow(max(dot(n, normalize(sun + view)), 0.0), 22.0) * 0.14 * thin;
  let glow = mix(paint, vec3f(1.0), ${f(T.whitens)}) * in.light.y * ${f(T.glow)};
  return vec4f((paint * (sunLight * wrap + ambient * 0.8) + lightThroughPetal(paint, sheet) * (sunLight * through + ambient * 0.35 * thin)) + sunLight * satin + glow${lighting.seen}, 1.0);
}
`;
}
