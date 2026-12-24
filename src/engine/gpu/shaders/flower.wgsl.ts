/** @central Scatters and draws the flowers of every biome on the GPU: the scatter pass picks, for each cell near the walker, the ruling biome and one of its flower kinds; the draw pass builds a stem and a ring or spire of petals from FLOWER_KINDS, coloured only from that biome's palette. */
import { toOklab, type Colour } from '../../world/colour.ts';
import { FLOWER_DENSITY, FLOWER_DRIFTS, FLOWER_KINDS, litColour, MAX_PETALS, shadeHue, type FlowerKind } from '../../world/flora.ts';
import { EMBER_DUSK } from '../../world/ember-dusk.ts';
import { PALETTE_BLEND_WGSL, roleOf } from '../../world/palette-blend.ts';
import { FLORA_BIOMES } from '../../world/palettes.ts';
import { GARDENS } from '../../world/garden-sites.ts';
import { GARDEN_WGSL } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassLayout } from '../../world/grass-field.ts';
import { SAND_WGSL } from '../../world/sand.wgsl.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { BIOME_WGSL, BROAD_NORMAL_WGSL } from './biome.wgsl.ts';
import { BODY_SHADOW_WGSL, STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

const STEM_VERTICES = 6;
const PETAL_VERTICES = 6;
export const FLOWER_VERTICES = STEM_VERTICES + MAX_PETALS * PETAL_VERTICES;
export const FLOWER_FLOATS = 12;

const f = (value: number): string => value.toFixed(4);
const vec4 = (colour: Colour, last: number): string => `vec4f(${colour.map(f).join(', ')}, ${f(last)})`;

const KINDS_IN_BIOME_ORDER: readonly FlowerKind[] = FLORA_BIOMES.flatMap((biome) => FLOWER_KINDS.filter((kind) => kind.biome === biome));
const firstOf = (biome: string): number => KINDS_IN_BIOME_ORDER.findIndex((kind) => kind.biome === biome);
const countOf = (biome: string): number => KINDS_IN_BIOME_ORDER.filter((kind) => kind.biome === biome).length;
const DENSEST = Math.max(...FLORA_BIOMES.map((biome) => FLOWER_DENSITY[biome]));

function kindWgsl(kind: FlowerKind): string {
  const shape = `vec4f(${f(kind.petals)}, ${f(kind.petalLength)}, ${f(kind.petalWidth)}, ${f(kind.pointed)})`;
  const form = `vec4f(${f(kind.cup)}, ${f(kind.spire)}, ${f(kind.stem[0])}, ${f(kind.stem[1])})`;
  const lab = (paint: string, last = 0): string => vec4(toOklab(litColour(kind.biome, paint)), last);
  const role = (paint: string): string => f(roleOf(kind.biome, litColour(kind.biome, paint)));
  const roles = `vec4f(${[kind.petal, kind.petalTip, kind.heart, kind.stalk].map(role).join(', ')})`;
  const shade = vec4(toOklab(shadeHue(kind.biome, kind.petal)), FLORA_BIOMES.indexOf(kind.biome));
  return `Kind(${shape}, ${form}, ${lab(kind.petal, kind.frozen ? 1 : 0)}, ${lab(kind.petalTip)}, ${lab(kind.heart, kind.wild)}, ${lab(kind.stalk)}, ${shade}, ${roles})`;
}

const FLOWER_STRUCT = `
struct Flower {
  root: vec4f,
  ground: vec4f,
  look: vec4f,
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

export function flowerScatterWgsl(seed: number, layout: GrassLayout): string {
  const { layer } = layout;
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${STANDING_SHADOW_WGSL}
${BIOME_WGSL}
${BROAD_NORMAL_WGSL}
${GARDEN_WGSL}
${SCATTER_HELPERS_WGSL}
${FLOWER_STRUCT}
@group(1) @binding(0) var<uniform> params: FlowerParams;
@group(1) @binding(1) var<storage, read_write> flowers: array<Flower, ${layout.maxBlades}>;
@group(1) @binding(2) var<storage, read_write> drawArgs: array<atomic<u32>, 4>;

const PATCH_SIDE: u32 = ${layout.patchSide}u;
const CELL_UV = ${layout.cellUv};
const REACH = ${layout.reachMetres.toFixed(3)};
const MAX_FLOWERS: u32 = ${layout.maxBlades}u;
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
  let h = hash3(vec3i(cell, tile.x), SEED + 60u + SALT);
  let s = (f32(cell.x) + unitOf(h)) * CELL_UV - 1.0;
  let t = (f32(cell.y) + unitOf(h >> 16u)) * CELL_UV - 1.0;
  let direction = faceDirection(face, s, t);
  if (dominantFace(direction) != face) {
    return;
  }
  let traits = hash3(vec3i(cell, tile.x), SEED + 61u + SALT);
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
  let root = groundPoint(direction);
  if (distance(root, params.reference.xyz) > REACH || length(root) - PLANET_RADIUS < SEA_LEVEL + 0.25) {
    return;
  }
  let rulers = rulingBiomes(biomeAt(root, broadNormal(root)));
  let biomeIndex = rulers.first;
  if (chance > select(drift * BIOME_DENSITY[biomeIndex] * detail * smoothstep(0.3, 0.75, rulers.firstShare), bedShare, bedded)) {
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
  let index = atomicAdd(&drawArgs[1], 1u);
  if (index >= MAX_FLOWERS) {
    atomicSub(&drawArgs[1], 1u);
    return;
  }
  let looks = hash3(vec3i(cell, tile.x), SEED + 63u + SALT);
  let wildSpecies = fract(gradientNoise3(flat * SPECIES_SCALE, SEED + 64u) * 1.7 + 0.5 + 0.3 * unitOf(looks));
  let species = select(wildSpecies, garden.y, bedded);
  let kindIndex = BIOME_FIRST[biomeIndex] + min(u32(species * f32(BIOME_KINDS[biomeIndex])), BIOME_KINDS[biomeIndex] - 1u);
  let kind = KINDS[kindIndex];
  let height = mix(kind.form.z, kind.form.w, unitOf(traits >> 16u)) * ${f(FLOWER_DRIFTS.stemScale)};
  let facing = unitOf(looks >> 16u) * 2.0 * PI;
  flowers[index] = Flower(vec4f(root, height), vec4f(ground, facing), vec4f(f32(kindIndex), unitOf(looks), shadow, f32(rulers.second) + min(rulers.secondShare / (rulers.firstShare + rulers.secondShare), 0.5)));
}
`;
}

export function flowerDrawWgsl(seed: number, layout: GrassLayout): string {
  const { layer } = layout;
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${BODY_SHADOW_WGSL}
${FLOWER_STRUCT}
${PALETTE_BLEND_WGSL}
${SAND_WGSL}
${WIND_WGSL}
@group(1) @binding(0) var<storage, read> flowers: array<Flower, ${layout.maxBlades}>;

const STEM_VERTICES = ${STEM_VERTICES}u;
const PETAL_VERTICES = ${PETAL_VERTICES}u;
const STEM_WIDTH = ${f(layer.width)};
const FADE_START = ${layer.fadeStart.toFixed(2)};
const FADE_END = ${layer.fadeEnd.toFixed(2)};
const CAMERA_FADE_START = ${layer.cameraFadeStart.toFixed(1)};
const CAMERA_FADE_END = ${layer.cameraFadeEnd.toFixed(1)};
const GROUND_LIGHT = ${layer.groundLight.toFixed(2)};
const SWAY = ${f(FLOWER_DRIFTS.sway)};
const FROST_GLINT = ${f(FLOWER_DRIFTS.frostGlint)};
const GOLDEN_ANGLE = 2.39996;
const BESIDE_LENS = ${f(FLOWER_DRIFTS.goneByLens)};
const CLEAR_OF_LENS = ${f(FLOWER_DRIFTS.clearOfLens)};
const BLOOM = ${f(FLOWER_DRIFTS.bloomScale)};
const SPARKLE = ${f(FLOWER_DRIFTS.crystalSparkle)};
const SPARKLES_PER_METRE = ${f(FLOWER_DRIFTS.sparklesPerMetre)};
const SPARKLE_BLINKS = ${f(FLOWER_DRIFTS.sparkleBlinksPerSecond)};
const PUSH_RADIUS = 0.6;
const EMBER_GROWTH = ${f(EMBER_DUSK.flowersGrow)};

struct FlowerOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) ground: vec3f,
  @location(3) color: vec3f,
  @location(4) light: vec4f,
  @location(5) shade: vec3f,
}

fn tangentPart(v: vec3f, up: vec3f) -> vec3f {
  return v - up * dot(v, up);
}

fn swayOf(flow: vec3f, seconds: f32, seed: f32) -> vec3f {
  let speed = length(flow);
  if (speed < 1e-3) {
    return vec3f(0.0);
  }
  let lean = windBend(speed);
  let nod = 0.3 * lean * sin(seconds * (2.0 + 5.0 * lean) + seed * 40.0);
  return flow / speed * SWAY * (lean + nod);
}

fn pushFromWalker(root: vec3f, up: vec3f) -> vec3f {
  let offset = tangentPart(root - frame.walker.xyz, up);
  let away = length(offset);
  if (away < 1e-3 || distance(root, frame.walker.xyz) > 2.0) {
    return vec3f(0.0);
  }
  return offset / away * 0.9 * (1.0 - smoothstep(0.1, PUSH_RADIUS, away));
}

const STEM_CORNERS = array<vec2f, 6>(vec2f(-0.5, 0.0), vec2f(0.5, 0.0), vec2f(-0.5, 1.0), vec2f(-0.5, 1.0), vec2f(0.5, 0.0), vec2f(0.5, 1.0));
const PETAL_CORNERS = array<u32, 6>(0u, 1u, 3u, 1u, 2u, 3u);

@vertex
fn flowerVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> FlowerOut {
  let flower = flowers[instance];
  let kind = KINDS[u32(flower.look.x)];
  let press = giantPress(flower.root.xyz);
  let up = normalize(flower.root.xyz);
  let root = flower.root.xyz + up * press;
  let nearWalker = 1.0 - smoothstep(FADE_START, FADE_END, distance(root, frame.centre.xyz));
  let nearCamera = 1.0 - smoothstep(CAMERA_FADE_START, CAMERA_FADE_END, distance(root, frame.camera.xyz));
  let offLens = smoothstep(BESIDE_LENS, CLEAR_OF_LENS, distance(root + up * flower.root.w, frame.camera.xyz));
  let grown = nearWalker * nearCamera * offLens * select(1.0, 0.0, openedAt(root));
  let size = grown * (0.8 + 0.45 * flower.look.y) * (1.0 + EMBER_GROWTH * frame.ember.w);
  let height = flower.root.w * size * keptUnderGiant(press);
  let east = normalize(cross(select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(up.y) > 0.9), up));
  let north = cross(up, east);
  let bend = swayOf(tangentPart(windOver(root), up), frame.camera.w, flower.ground.w) + pushFromWalker(root, up);
  let shortening = 1.0 / (1.0 + 0.5 * dot(bend, bend));
  var out: FlowerOut;
  var world = root;
  var normal = flower.ground.xyz;
  let home = u32(kind.shade.a);
  let neighbour = u32(flower.look.w);
  let neighbourShare = fract(flower.look.w);
  let states = dayStateShares(frame.sun.xyz, up);
  var color = linearOfOklab(kind.stalk.xyz + paletteStep(home, neighbour, neighbourShare, u32(kind.roles.w), states));
  var shade = color;
  var rise = 0.0;
  var part = 0.0;
  if (vertex < STEM_VERTICES) {
    let corner = STEM_CORNERS[vertex];
    let across = normalize(cross(up, tangentPart(frame.camera.xyz - root, up)) + east * 1e-4);
    world = root + (up * corner.y + bend * corner.y * corner.y) * height * shortening + across * corner.x * STEM_WIDTH * size;
    normal = normalize(cross(across, up + bend * 2.0 * corner.y));
    rise = corner.y;
  } else {
    let petal = (vertex - STEM_VERTICES) / PETAL_VERTICES;
    let corner = PETAL_CORNERS[(vertex - STEM_VERTICES) % PETAL_VERTICES];
    let share = f32(petal) / kind.shape.x;
    let level = 1.0 - kind.form.y * share;
    let top = root + (up * level + bend * level * level) * height * shortening;
    let axis = normalize(up + bend * 2.0 * level);
    let wild = kind.heart.a;
    let chance = fract(sin(vec3f(12.9898, 39.346, 73.156) * (f32(petal) + 1.0) + flower.look.y * 78.233) * 43758.5453);
    let angle = flower.ground.w + mix(share * 2.0 * PI, f32(petal) * GOLDEN_ANGLE, step(0.01, kind.form.y)) + wild * (chance.y - 0.5) * 1.5;
    let radial = normalize(tangentPart(east * cos(angle) + north * sin(angle), axis));
    let lifted = kind.form.x + wild * (chance.z - 0.5) * 1.3;
    let reach = normalize(radial * cos(lifted) + axis * sin(lifted));
    let side = cross(axis, radial);
    let long = kind.shape.y * size * BLOOM * (1.0 + wild * (chance.x * 1.7 - 0.6));
    let wide = kind.shape.z * size * BLOOM * (1.0 + wild * (chance.y - 0.5));
    var along = 0.0;
    var aside = 0.0;
    if (corner == 1u) {
      along = kind.shape.w;
      aside = -0.5;
    } else if (corner == 2u) {
      along = 1.0;
    } else if (corner == 3u) {
      along = kind.shape.w;
      aside = 0.5;
    }
    let droop = axis * (-0.25 * along * along * (1.0 - min(kind.form.x, 1.0)));
    world = top + (reach * along + droop) * long + side * aside * wide;
    normal = normalize(cross(side, reach));
    let petalStep = paletteStep(home, neighbour, neighbourShare, u32(kind.roles.x), states);
    let heart = kind.heart.xyz + paletteStep(home, neighbour, neighbourShare, u32(kind.roles.z), states);
    let tip = kind.tip.xyz + paletteStep(home, neighbour, neighbourShare, u32(kind.roles.y), states);
    color = linearOfOklab(mix(heart, mix(kind.petal.xyz + petalStep, tip, smoothstep(0.5, 1.0, along)), smoothstep(0.0, 0.35, along)));
    shade = linearOfOklab(mix(heart, kind.shade.xyz + petalStep, smoothstep(0.0, 0.35, along)));
    let varied = 0.85 + 0.3 * fract(flower.look.y * 7.3);
    color *= varied;
    shade *= varied;
    rise = 1.0;
    part = 1.0;
    if (f32(petal) >= kind.shape.x) {
      world = top;
    }
  }
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  if (grown < 0.02) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.world = world;
  out.normal = normal;
  out.ground = flower.ground.xyz;
  out.color = color;
  out.shade = shade;
  out.light = vec4f(flower.look.z * bodiesShadow(world, frame.sun.xyz), rise, part, kind.petal.a);
  return out;
}

@fragment
fn flowerFragment(in: FlowerOut, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
  }
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - in.world);
  let frozen = in.light.w * in.light.z;
  let facet = normalize(cross(dpdx(in.world), dpdy(in.world)));
  let smoothNormal = select(-in.normal, in.normal, front);
  let faceNormal = normalize(mix(smoothNormal, facet * sign(dot(facet, view) + 1e-5), frozen));
  let n = normalize(mix(faceNormal, in.ground, GROUND_LIGHT * (1.0 - frozen)));
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * in.light.x;
  let rise = in.light.y;
  let petal = in.light.z;
  let wrap = clamp((dot(n, sun) + 0.35) / 1.35, 0.0, 1.0);
  let inTheLight = wrap * in.light.x;
  let albedo = mix(in.shade, in.color, inTheLight) * mix(0.45 + 0.4 * rise, 1.0, petal);
  let through = pow(clamp(dot(-view, sun), 0.0, 1.0), 3.0) * 0.5 * petal;
  let ambient = skyAmbient(in.ground, sun) * (0.35 + 0.45 * rise);
  let glint = pow(clamp(dot(faceNormal, normalize(sun + view)), 0.0, 1.0), 48.0) * FROST_GLINT * frozen;
  let rim = pow(1.0 - abs(dot(faceNormal, view)), 3.0) * 0.5 * frozen;
  let grain = floor(in.world * SPARKLES_PER_METRE);
  let blink = floor(frame.camera.w * SPARKLE_BLINKS + dot(view, vec3f(31.0, 17.0, 23.0)));
  let twinkle = step(0.965, fract(sin(dot(grain, vec3f(12.9898, 78.233, 37.719)) + blink * 4.137) * 43758.5453)) * SPARKLE * frozen;
  let color = albedo * (sunLight * (wrap + through) + ambient * (1.0 + rim)) + sunLight * (glint + twinkle) + ambient * twinkle * 0.3;
  return vec4f(color, 1.0);
}
`;
}
