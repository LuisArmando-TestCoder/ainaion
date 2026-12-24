/** @central Scatters and draws the cacti and stone pillars of the open sand on the GPU. The scatter pass decides per cell whether a cactus or a pillar stands there; the draw pass sweeps five tubes per landmark along curves: trunk and arms for a cactus, shaft, base, capital and fallen drums for a pillar. Colours come from the palette that rules the sand and melt through the day with it. */
import { toOklab } from '../../world/colour.ts';
import { GARDEN_WGSL } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassLayout } from '../../world/grass-field.ts';
import { PALETTE_BLEND_WGSL, roleOf } from '../../world/palette-blend.ts';
import { FLORA_BIOMES, paintOf } from '../../world/palettes.ts';
import { CACTI, LANDMARK_GROUND, LANDMARK_KINDS, LANDMARK_LIGHT, LANDMARK_TUBES, PILLAR_FIELD_SALT, PILLARS } from '../../world/sand-landmarks.ts';
import { SAND_LAND_WGSL } from '../../world/sand-land.ts';
import { biomeWgsl, BROAD_NORMAL_WGSL } from './biome.wgsl.ts';
import { STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { PASSING_SHADE_WGSL } from './passing-shade.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { GROUND_MAP_WGSL, TREAD } from './ground-map.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

const f = (value: number): string => value.toFixed(4);
const SAND = FLORA_BIOMES.indexOf('sand');
const kind = (name: (typeof LANDMARK_KINDS)[number]): string => `${LANDMARK_KINDS.indexOf(name)}.0`;
const lab = (paint: string, tone: 'lit' | 'shadow'): string => `vec3f(${toOklab(paintOf('sand', paint)[tone]).map(f).join(', ')})`;
const role = (paint: string): string => `${roleOf('sand', paintOf('sand', paint).lit)}u`;

const LANDMARK_STRUCT = `
struct Landmark {
  root: vec4f,
  ground: vec4f,
  look: vec4f,
}

struct LandmarkParams {
  patches: array<vec4i, ${GRASS.maxPatches}>,
  reference: vec4f,
}

const CACTUS = ${kind('cactus')};
const PILLAR = ${kind('pillar')};
`;

export function landmarkScatterWgsl(seed: number, layout: GrassLayout): string {
  const { layer } = layout;
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${STANDING_SHADOW_WGSL}
${biomeWgsl(seed)}
${BROAD_NORMAL_WGSL}
${GARDEN_WGSL}
${SCATTER_HELPERS_WGSL}
${GROUND_MAP_WGSL}
${SAND_LAND_WGSL}
${LANDMARK_STRUCT}
@group(1) @binding(0) var<uniform> params: LandmarkParams;
@group(1) @binding(1) var<storage, read_write> landmarks: array<Landmark, ${layout.maxBlades}>;
@group(1) @binding(2) var<storage, read_write> drawArgs: array<atomic<u32>, 4>;

const PATCH_SIDE: u32 = ${layout.patchSide}u;
const CELL_UV = ${layout.cellUv};
const REACH = ${layout.reachMetres.toFixed(3)};
const MAX_LANDMARKS: u32 = ${layout.maxBlades}u;
const SALT: u32 = ${layer.salt}u;
const PROBE = 0.6;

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
  let h = hash3(vec3i(cell, tile.x), SEED + 80u + SALT);
  let traits = hash3(vec3i(cell, tile.x), SEED + 81u + SALT);
  let middle = faceDirection(face, (f32(cell.x) + 0.5) * CELL_UV - 1.0, (f32(cell.y) + 0.5) * CELL_UV - 1.0);
  if (!isClearOfCanyon(middle)) {
    return;
  }
  let inField = gradientNoise3(middle * PLANET_RADIUS * ${f(1 / PILLARS.fieldMetres)}, SEED + ${PILLAR_FIELD_SALT}u) > ${f(PILLARS.fieldAbove)};
  var direction = faceDirection(face, (f32(cell.x) + unitOf(h)) * CELL_UV - 1.0, (f32(cell.y) + unitOf(h >> 16u)) * CELL_UV - 1.0);
  var kind = CACTUS;
  if (inField) {
    if (cell.x % ${PILLARS.gridCells} != 0 || cell.y % ${PILLARS.gridCells} != 0 || unitOf(traits) > ${f(PILLARS.standingShare)}) {
      return;
    }
    direction = middle;
    kind = PILLAR;
  } else {
    if (unitOf(traits) > ${f(CACTI.share)} * cactusShare(middle)) {
      return;
    }
  }
  if (dominantFace(direction) != face || gardenAt(direction * PLANET_RADIUS).x != GARDEN_OUTSIDE) {
    return;
  }
  if (groundMapAt(direction).x < ${f(TREAD.cactiFrom)}) {
    return;
  }
  let root = groundPoint(direction);
  if (distance(root, params.reference.xyz) > REACH || length(root) - PLANET_RADIUS < SEA_LEVEL + ${f(LANDMARK_GROUND.aboveSea)}) {
    return;
  }
  if (biomeAt(root, broadNormal(root)).sand < ${f(LANDMARK_GROUND.sandAtLeast)}) {
    return;
  }
  let basis = tangentBasis(direction);
  let across = groundPoint(normalize(root + basis[0] * PROBE)) - groundPoint(normalize(root - basis[0] * PROBE));
  let along = groundPoint(normalize(root + basis[1] * PROBE)) - groundPoint(normalize(root - basis[1] * PROBE));
  var ground = normalize(cross(across, along));
  if (dot(ground, direction) < 0.0) {
    ground = -ground;
  }
  if (dot(ground, direction) < ${f(LANDMARK_GROUND.flattestUp)}) {
    return;
  }
  let shadow = standingVisibility(root + direction * 1.2, frame.sun.xyz, SHADOW_STEPS_NEAR);
  let index = atomicAdd(&drawArgs[1], 1u);
  if (index >= MAX_LANDMARKS) {
    atomicSub(&drawArgs[1], 1u);
    return;
  }
  let looks = hash3(vec3i(cell, tile.x), SEED + 84u + SALT);
  let tall = unitOf(traits >> 16u);
  var height = mix(${f(CACTI.heightMin)}, ${f(CACTI.heightMax)}, tall * tall);
  var extra = floor(unitOf(looks >> 16u) * ${f(CACTI.armsMost + 0.99)});
  var facing = unitOf(looks) * 2.0 * PI;
  if (kind == PILLAR) {
    let broken = unitOf(looks >> 16u) < ${f(PILLARS.brokenShare)};
    height = mix(${f(PILLARS.heightMin)}, ${f(PILLARS.heightMax)}, gradientNoise3(middle * PLANET_RADIUS * ${f(3 / PILLARS.fieldMetres)}, SEED + 85u) * 0.5 + 0.5);
    height *= select(1.0, mix(${f(PILLARS.brokenKeeps * 0.5)}, ${f(PILLARS.brokenKeeps * 1.5)}, tall), broken);
    extra = select(0.0, 1.0, broken);
  }
  landmarks[index] = Landmark(vec4f(root, height), vec4f(direction, facing), vec4f(kind, unitOf(looks), shadow, extra));
}
`;
}

export function landmarkDrawWgsl(seed: number, layout: GrassLayout): string {
  const { layer } = layout;
  const T = LANDMARK_TUBES;
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${PASSING_SHADE_WGSL}
${LANDMARK_STRUCT}
${PALETTE_BLEND_WGSL}
@group(1) @binding(0) var<storage, read> landmarks: array<Landmark, ${layout.maxBlades}>;

const SIDES = ${T.sides}u;
const SEGMENTS = ${T.segments}u;
const TUBE_VERTICES = ${T.sides * T.segments * 6}u;
const FADE_START = ${layer.fadeStart.toFixed(2)};
const FADE_END = ${layer.fadeEnd.toFixed(2)};
const QUAD = array<vec2u, 6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(0u, 1u), vec2u(0u, 1u), vec2u(1u, 0u), vec2u(1u, 1u));

struct LandmarkOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) color: vec3f,
  @location(2) shade: vec3f,
  @location(3) light: vec2f,
}

struct Swept {
  centre: vec3f,
  radius: f32,
}

fn chanceOf(seedUnit: f32, tube: u32) -> vec3f {
  return fract(sin(vec3f(12.9898, 39.346, 73.156) * (f32(tube) + 1.0) + seedUnit * 78.233) * 43758.5453);
}

fn cactusTube(lm: Landmark, tube: u32, s: f32, up: vec3f, east: vec3f, north: vec3f) -> Swept {
  let height = lm.root.w;
  let thick = ${f(CACTI.radius)} + ${f(CACTI.radiusGrows)} * height;
  let tip = 1.0 - pow(max((s - 0.8) / 0.2, 0.0), 2.0);
  if (tube == 0u) {
    let lean = east * ${f(CACTI.lean)} * height * s * s;
    return Swept(lm.root.xyz + up * height * (s * 1.04 - 0.04) + lean, thick * sqrt(max(tip, 0.0)) * (0.9 + 0.1 * sin(s * PI)));
  }
  if (f32(tube) > lm.look.w) {
    return Swept(lm.root.xyz, 0.0);
  }
  let chance = chanceOf(lm.look.y, tube);
  let turn = lm.ground.w + f32(tube) * 2.4 + chance.x * 1.3;
  let radial = east * cos(turn) + north * sin(turn);
  let armBase = height * mix(${f(CACTI.armFromHeight)}, ${f(CACTI.armToHeight)}, chance.y);
  let out = thick * mix(${f(CACTI.armOutMin)}, ${f(CACTI.armOutMax)}, chance.z);
  let rise = height * mix(${f(CACTI.armRiseMin)}, ${f(CACTI.armRiseMax)}, chance.x);
  let centre = lm.root.xyz + up * (armBase + rise * smoothstep(0.18, 1.0, s)) + radial * out * smoothstep(0.0, 0.5, s);
  return Swept(centre, thick * ${f(CACTI.armRadius)} * sqrt(max(tip, 0.0)));
}

fn pillarTube(lm: Landmark, tube: u32, ring: u32, up: vec3f, east: vec3f, north: vec3f) -> Swept {
  let height = lm.root.w;
  let broken = lm.look.w > 0.5;
  let s = clamp((f32(ring) - 1.0) / f32(SEGMENTS - 2u), 0.0, 1.0);
  let open = select(1.0, 0.0, ring == 0u || ring == SEGMENTS);
  let thick = ${f(PILLARS.radius)};
  if (tube == 0u) {
    return Swept(lm.root.xyz + up * height * (s * 1.05 - 0.05), thick * (1.0 + ${f(PILLARS.entasis)} * sin(s * PI) - 0.12 * s) * open);
  }
  if (tube == 1u) {
    return Swept(lm.root.xyz + up * (${f(PILLARS.baseHeight)} * s - 0.1), thick * ${f(PILLARS.baseWide)} * open);
  }
  if (tube == 2u) {
    if (broken) {
      return Swept(lm.root.xyz, 0.0);
    }
    return Swept(lm.root.xyz + up * (height - 0.05 + ${f(PILLARS.capitalHeight)} * s), thick * mix(0.9, ${f(PILLARS.capitalWide)}, smoothstep(0.0, 0.7, s)) * open);
  }
  if (!broken) {
    return Swept(lm.root.xyz, 0.0);
  }
  let chance = chanceOf(lm.look.y, tube);
  let turn = lm.ground.w + f32(tube) * 2.1 + chance.x * 2.0;
  let away = east * cos(turn) + north * sin(turn);
  let lying = east * cos(turn + 1.1 + chance.y) + north * sin(turn + 1.1 + chance.y);
  let start = lm.root.xyz + away * mix(${f(PILLARS.drumAwayMin)}, ${f(PILLARS.drumAwayMax)}, chance.z) + up * thick * 0.7;
  return Swept(start + lying * mix(${f(PILLARS.drumLengthMin)}, ${f(PILLARS.drumLengthMax)}, chance.y) * (s - 0.5), thick * 0.95 * open);
}

fn sweptAt(lm: Landmark, tube: u32, ring: u32, nudge: f32, up: vec3f, east: vec3f, north: vec3f) -> Swept {
  if (lm.look.x == PILLAR) {
    return pillarTube(lm, tube, ring, up, east, north);
  }
  return cactusTube(lm, tube, clamp(f32(ring) / f32(SEGMENTS) + nudge, 0.0, 1.0), up, east, north);
}

@vertex
fn landmarkVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> LandmarkOut {
  let lm = landmarks[instance];
  let up = lm.ground.xyz;
  let east = normalize(cross(select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(up.y) > 0.9), up));
  let north = cross(up, east);
  let tube = vertex / TUBE_VERTICES;
  let within = vertex % TUBE_VERTICES;
  let segment = within / (SIDES * 6u);
  let corner = QUAD[within % 6u];
  let side = (within % (SIDES * 6u)) / 6u + corner.x;
  let ring = segment + corner.y;
  let angle = f32(side) / f32(SIDES) * 2.0 * PI;
  let here = sweptAt(lm, tube, ring, 0.0, up, east, north);
  let isPillar = lm.look.x == PILLAR;
  var along = up;
  if (isPillar) {
    let far = sweptAt(lm, tube, SEGMENTS - 1u, 0.0, up, east, north).centre - sweptAt(lm, tube, 1u, 0.0, up, east, north).centre;
    along = normalize(far + up * 1e-4);
  } else {
    along = normalize(sweptAt(lm, tube, ring, 0.03, up, east, north).centre - sweptAt(lm, tube, ring, -0.03, up, east, north).centre + up * 1e-4);
  }
  let helper = select(east, up, abs(dot(along, east)) > 0.9);
  let first = normalize(helper - along * dot(helper, along));
  let second = cross(along, first);
  let crest = 0.5 + 0.5 * cos(angle * ${f(CACTI.ribs)});
  let ribbed = select(1.0 - ${f(CACTI.ribDepth)} * (1.0 - crest), 1.0, isPillar);
  let grown = (1.0 - smoothstep(FADE_START, FADE_END, distance(lm.root.xyz, frame.centre.xyz))) * sproutedWithin(lm.root.xyz, frame.opening.x);
  let world = mix(lm.root.xyz, here.centre + (first * cos(angle) + second * sin(angle)) * here.radius * ribbed, grown);
  let states = dayStateShares(frame.sun.xyz, normalize(lm.root.xyz));
  var litLab = ${lab(CACTI.paint, 'lit')};
  var shadowLab = ${lab(CACTI.paint, 'shadow')};
  var role = ${role(CACTI.paint)};
  if (isPillar) {
    litLab = ${lab(PILLARS.paint, 'lit')};
    shadowLab = ${lab(PILLARS.paint, 'shadow')};
    role = ${role(PILLARS.paint)};
  }
  let paletteShift = paletteStep(${SAND}u, ${SAND}u, 0.0, role, states);
  let varied = 0.88 + 0.24 * fract(lm.look.y * 7.3) - select(0.12 * (1.0 - crest), 0.0, isPillar);
  var out: LandmarkOut;
  out.clip = clipOf(world);
  if (grown < 0.02) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.world = world;
  out.color = linearOfOklab(litLab + paletteShift) * varied;
  out.shade = linearOfOklab(shadowLab + paletteShift) * varied;
  out.light = vec2f(lm.look.z * passingShade(world, frame.sun.xyz), clamp(dot(world - lm.root.xyz, up) / 1.5, 0.0, 1.0));
  return out;
}

@fragment
fn landmarkFragment(in: LandmarkOut) -> @location(0) vec4f {
  let facet = normalize(cross(dpdx(in.world), dpdy(in.world)));
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - in.world);
  let n = facet * sign(dot(facet, view) + 1e-5);
  let up = normalize(in.world);
  let facing = clamp((dot(n, sun) + ${f(LANDMARK_LIGHT.wrap)}) / ${f(1 + LANDMARK_LIGHT.wrap)}, 0.0, 1.0) * in.light.x;
  let albedo = mix(in.shade, in.color, facing);
  let sunLight = sunLightAt(in.world, sun, frame.sun.w);
  let grounded = mix(${f(LANDMARK_LIGHT.darkAtFoot)}, 1.0, in.light.y);
  let bounce = groundLight(n, up, sun, sunLight);
  let color = albedo * (sunLight * facing + (skyAmbient(n, sun) + bounce) * grounded);
  return vec4f(color, 1.0);
}
`;
}
