/** @central Sows and draws the little flowers of wildflowers.ts. The scatter pass asks each cell whether it holds a flower and of which kind; the draw pass shapes the three meshes of wildflower-mesh.ts into its petals, florets or blot, lights them with the sun that reaches them, and lets them glow where a ray falls into shade. */
import { THROUGH_LIGHT_WGSL } from '../../techniques/index.ts';
import { TURF } from '../../world/meadow-paint.ts';
import { BLOT_PART } from '../../mesh/wildflower-mesh.ts';
import { FLOWER_PART } from '../../mesh/flower-mesh.ts';
import { linearOf } from '../../world/colour.ts';
import { gardenWgsl } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassLayout } from '../../world/grass-field.ts';
import { isOpenWgsl, type PlanetPlan } from '../../world/planet-recipe.ts';
import { SILK, SILK_WGSL } from '../../world/silk.ts';
import { BLOOMS_AROUND, FEWEST_PETALS, FLOWER_FORMS, PETAL_TEXTURES, REVEALED, SMALLEST_DOT, SUN_TOUCH, type Wildflower, WILDFLOWER_FIELD, WILDFLOWERS } from '../../world/wildflowers.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { SOLID_ARGS } from '../scattered-pass.ts';
import { biomeWgsl, broadNormalWgsl } from './biome.wgsl.ts';
import { STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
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

const vec4 = (values: readonly number[]): string => `vec4f(${values.map(f).join(', ')})`;
const paint = (hex: string, last: number): string => vec4([...linearOf(hex), last]);

const kindWgsl = ({ petals, long, wide, widestAt, cup, form, stem, petal, texture, tip, layers, heart, heartShare }: Wildflower): string =>
  `Wildflower(${vec4([petals, long, wide, widestAt])}, ${vec4([cup, FLOWER_FORMS.indexOf(form), ...stem])}, ${paint(petal, PETAL_TEXTURES.indexOf(texture))}, ${paint(tip, layers)}, ${paint(heart, heartShare)})`;

const REVEALED_WGSL = `
fn revealedShare(away: f32) -> f32 {
  return min(pow(max(${f(REVEALED.within)} / max(away, ${f(REVEALED.within)}), 0.0), ${f(REVEALED.falls)}), 1.0);
}
`;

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

struct Wildflower {
  shape: vec4f,
  form: vec4f,
  petal: vec4f,
  tip: vec4f,
  heart: vec4f,
}

const KIND_COUNT = ${WILDFLOWERS.length}u;
const KINDS = array<Wildflower, KIND_COUNT>(
  ${WILDFLOWERS.map(kindWgsl).join(',\n  ')}
);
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
  let grows = smoothstep(${f(roots)}, ${f(grown)}, biomeAt(root, broad).meadow) * bladesOn(untrodden(direction, pathMetresAt(direction, away)));
  if (chance > share * grows) {
    return;
  }
  let looks = hash3(vec3i(cell, tile.x), SEED + ${F.salt + 3}u);
  let company = gradientNoise3(flat * ${f(1 / F.companyMetres)}, SEED + ${F.salt + 4}u) * 0.8 + 0.5;
  let species = fract(select(unitOf(looks), company + 0.12 * unitOf(looks), unitOf(looks >> 8u) < ${f(F.keepsCompany)}) + 1.0);
  let kind = min(u32(species * f32(KIND_COUNT)), KIND_COUNT - 1u);
  let size = mix(${F.sizes.map(f).join(', ')}, unitOf(looks >> 16u));
  let mound = silkMound(flat);
  let stem = mix(KINDS[kind].form.z, KINDS[kind].form.w, unitOf(h >> 8u)) * mix(${F.followsMound.map(f).join(', ')}, mound)${recipe.clearings ? ` * mix(1.0, ${f(F.tallerInClearings)}, ${recipe.clearings.called}(direction))` : ''} + mound * ${f(SILK.heaps)};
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

const texturesWgsl = `
fn petalTexture(which: u32, base: vec3f, along: f32, aside: f32, seed: f32, seen: f32) -> vec3f {
  let silk = 0.94 + 0.06 * sin(aside * 34.0 + seed * 40.0) * seen;
  var paint = base * silk * mix(0.72, 1.06, smoothstep(0.0, 0.75, along));
  if (which == ${PETAL_TEXTURES.indexOf('veined')}u) {
    let fan = aside / max(0.25 + 0.75 * along, 0.2);
    let vein = smoothstep(0.24, 0.05, abs(fract(fan * 3.0 + 0.5) - 0.5)) * (1.0 - smoothstep(0.55, 1.0, along));
    paint *= 1.0 - 0.42 * vein * seen;
  } else if (which == ${PETAL_TEXTURES.indexOf('speckled')}u) {
    let spot = vec2f(along * 9.0, aside * 5.0);
    let chance = fract(sin(dot(floor(spot), vec2f(12.9898, 78.233)) + seed * 50.0) * 43758.5453);
    let dot = 1.0 - smoothstep(0.16, 0.36, length(fract(spot) - 0.5));
    paint *= 1.0 - 0.6 * dot * step(0.45, chance) * (1.0 - smoothstep(0.45, 0.85, along)) * seen;
  } else if (which == ${PETAL_TEXTURES.indexOf('ringed')}u) {
    paint *= 1.0 - 0.55 * smoothstep(0.16, 0.26, along) * (1.0 - smoothstep(0.38, 0.52, along));
  }
  return paint;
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

const GOLDEN_ANGLE = 2.39996;
const STEM_WIDTH = ${f(layer.width)};
const STEM_GREEN = vec3f(0.12, 0.2, 0.05);
const GROUND_LIGHT = ${f(layer.groundLight)};
const OPEN_FLOWER = ${f(FLOWER_FORMS.indexOf('open'))};
const SPIKE = ${f(FLOWER_FORMS.indexOf('spike'))};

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
${texturesWgsl}
${rayWgsl}
fn petalWidthAt(along: f32, widest: f32) -> f32 {
  let risen = select(1.0 - 0.5 * (along - widest) / (1.0 - widest), 0.5 * along / widest, along < widest);
  return sqrt(max(sin(PI * select(0.5 + (1.0 - risen), risen, along < widest)), 0.0));
}

struct Leaf {
  world: vec3f,
  normal: vec3f,
  shown: f32,
}

fn petalOf(place: vec4f, kind: Wildflower, top: vec3f, axis: vec3f, spin: f32, seed: f32, size: f32, slots: f32) -> Leaf {
  let across = min(kind.shape.x, slots);
  let ring = floor(place.x / across);
  let slot = place.x - ring * across;
  let shown = step(ring + 0.5, select(1.0, kind.tip.a, place.w > 0.0));
  let chance = fract(sin(vec3f(12.9898, 39.346, 73.156) * (place.x + 1.0) + seed * 78.233) * 43758.5453);
  let angle = spin + (slot + 0.5 * ring + 0.22 * (chance.x - 0.5)) / across * 2.0 * PI;
  let east = normalize(cross(select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(axis.y) > 0.9), axis));
  let radial = east * cos(angle) + cross(axis, east) * sin(angle);
  let side = cross(axis, radial);
  let lift = kind.form.x + 0.35 * ring + 0.25 * (chance.y - 0.5);
  let reach = normalize(radial * cos(lift) + axis * sin(lift));
  let long = kind.shape.y * size * shown * (1.0 - 0.22 * ring) * (0.9 + 0.2 * chance.z);
  let wide = kind.shape.z * size * shown * (1.0 - 0.16 * ring) * max(kind.shape.x / slots, 1.0);
  let over = normalize(cross(side, reach));
  let bowl = 0.3 * place.z * place.z * wide - 0.22 * place.y * place.y * long;
  let world = top + reach * place.y * long + side * place.z * petalWidthAt(place.y, kind.shape.w) * 0.5 * wide - over * bowl;
  return Leaf(world, normalize(-over + side * place.z * 0.6 - reach * place.y * 0.3), shown);
}

fn floretOf(place: vec4f, kind: Wildflower, top: vec3f, foot: vec3f, axis: vec3f, seed: f32, size: f32, slots: f32) -> Leaf {
  let many = min(kind.shape.x, slots);
  let share = (place.x + 0.5) / many;
  let angle = place.x * GOLDEN_ANGLE + seed * 40.0;
  let east = normalize(cross(select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(axis.y) > 0.9), axis));
  let radial = east * cos(angle) + cross(axis, east) * sin(angle);
  let isSpike = kind.form.y == SPIKE;
  let dome = radial * sqrt(share) * kind.shape.z + axis * kind.form.x * kind.shape.z * (1.0 - share) * 0.7;
  let spire = radial * kind.shape.y * mix(0.25, 0.75, share) + normalize(foot - top - axis * 1e-4) * min(distance(foot, top), kind.form.w) * 0.36 * share;
  let middle = top + select(dome * size, spire, isSpike);
  let outward = normalize(select(axis + radial * sqrt(share) * 0.8, radial + axis * 0.5, isSpike));
  let toCamera = normalize(frame.camera.xyz - middle);
  let faces = normalize(outward + toCamera * 0.6);
  let side = normalize(cross(faces, axis + radial * 0.1));
  let over = cross(side, faces);
  let broad = kind.shape.y * size * 1.15 * select(1.0, mix(0.55, 1.1, share), isSpike) * sqrt(kind.shape.x / many) * step(place.x + 0.5, many);
  let world = middle + (side * place.z * petalWidthAt(place.y, 0.5) * 0.5 + over * (place.y - 0.5)) * broad;
  return Leaf(world, faces, 1.0);
}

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
  let isOpen = kind.form.y == OPEN_FLOWER;
  let lens = vec3f(frame.viewProjection[0].y, frame.viewProjection[1].y, frame.viewProjection[2].y);
  let pixel = 2.0 * away / (length(lens) * frame.screen.y);
  let head = select(max(kind.shape.y, kind.shape.z * 0.6), kind.shape.y, isOpen) * flower.look.y;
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
  var out: FlowerOut;
  out.ground = flower.ground.xyz;
  out.petal = kind.petal.rgb;
  out.heart = kind.heart.rgb;
  out.leaf = vec4f(place.y, place.z, 0.0, seed);
  let slots = select(${f(FEWEST_PETALS)}, kind.shape.x, place.w > 0.0);
  var leaf = Leaf(root, up, 1.0);
  if (place.x == ${f(BLOT_PART)}) {
    let broad = head * seenLarger * grown * (1.0 + ${f(T.swells)} * ray);
    let toCamera = normalize(frame.camera.xyz - top);
    let side = normalize(cross(up, toCamera));
    leaf = Leaf(top + (side * place.z + cross(toCamera, side) * place.y) * broad * 1.25, up, 1.0);
    out.leaf.z = ${f(BLOT_PART)};
  } else if (place.x == ${f(FLOWER_PART.stem)}) {
    let across = normalize(cross(up, tangentPart(frame.camera.xyz - root, up)) + up.yzx * 1e-4);
    leaf = Leaf(root + (up * place.y + bend * place.y * place.y) * tall * shortening + across * 0.5 * place.z * STEM_WIDTH * grown, up, 1.0);
    out.leaf.z = ${f(FLOWER_PART.stem)};
  } else if (place.x == ${f(FLOWER_PART.heart)}) {
    let turn = place.z * 2.0 * PI;
    let slope = place.y * 0.5 * PI;
    let east = normalize(cross(select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(axis.y) > 0.9), axis));
    let outward = (east * cos(turn) + cross(axis, east) * sin(turn)) * cos(slope) + axis * sin(slope) * 0.7;
    leaf = Leaf(top + outward * kind.heart.a * kind.shape.y * size, normalize(outward), 1.0);
    out.leaf.z = ${f(FLOWER_PART.heart)};
  } else {
    if (isOpen) {
      leaf = petalOf(place, kind, top, axis, flower.ground.w, seed, size, slots);
    } else {
      leaf = floretOf(place, kind, top, root, axis, seed, size, slots);
    }
    out.leaf.z = kind.petal.a;
    out.petal = mix(kind.petal.rgb, kind.tip.rgb, smoothstep(0.35, 1.0, place.y)) * (0.86 + 0.28 * fract(seed * 13.7 + place.x * 0.618));
  }
  out.world = leaf.world;
  out.normal = leaf.normal;
  out.clip = clipOf(leaf.world);
  if (grown < 0.02 || leaf.shown < 0.5) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.light = vec4f(flower.look.z * passingShade(top, frame.sun.xyz), ray * breath, place.y, select(1.0, 0.0, isOpen));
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
  var paint = in.petal;
  var thin = 1.0;
  if (in.leaf.z == ${f(FLOWER_PART.heart)}) {
    let grain = vec2f(in.leaf.y * 26.0, in.leaf.x * 7.0);
    paint = in.heart * (1.0 - 0.35 * seen * step(0.3, length(fract(grain) - 0.5))) * mix(0.6, 1.15, in.leaf.x);
    thin = 0.2;
  } else if (in.leaf.z == ${f(BLOT_PART)}) {
    paint = mix(in.heart, in.petal, smoothstep(0.12, 0.34, length(in.leaf.xy)));
  } else {
    paint = petalTexture(u32(in.leaf.z), in.petal, in.leaf.x, in.leaf.y, in.leaf.w, seen);
    let floret = vec2f(in.leaf.x * 2.0 - 1.0, in.leaf.y);
    let lobes = 0.8 + 0.2 * cos(5.0 * atan2(floret.y, floret.x));
    paint = mix(paint, paint * mix(0.55, 1.0, smoothstep(0.95, 0.75, length(floret) / lobes)), in.light.w * seen);
    paint = mix(paint, in.heart, in.light.w * seen * smoothstep(0.32, 0.2, length(floret)));
  }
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
