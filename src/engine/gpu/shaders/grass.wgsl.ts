import { THROUGH_LIGHT_WGSL } from '../../techniques/index.ts';
import { type BladePaint, SUNNY_MEADOW, TURF } from '../../world/meadow-paint.ts';
import { isOpenWgsl, type PlanetPlan, type Reading } from '../../world/planet-recipe.ts';
import { gardenWgsl } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassDress, type GrassLayer, type GrassLayout } from '../../world/grass-field.ts';
import { SAND_GRASS, SAND_GRASS_WGSL } from '../../world/sand-grass.ts';
import { SAND_WGSL } from '../../world/sand.wgsl.ts';
import { GRASS_LEAN_WGSL } from '../../world/grass-lean.ts';
import { SILK, SILK_WGSL, TURF_NIGHT, turfNightWgsl } from '../../world/silk.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { biomeWgsl, broadNormalWgsl } from './biome.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { PASSING_SHADE_WGSL } from './passing-shade.wgsl.ts';
import { groundMapWgsl } from './ground-map.wgsl.ts';
import { PLANT_GAITS, plantMotionWgsl } from './plant-motion.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';
import { skyLeftWgsl, TREE_SHADE_WGSL } from './tree-shade.wgsl.ts';

export const BLADE_SEGMENTS = 4;
export const bladeVertices = ({ segments = BLADE_SEGMENTS }: Pick<GrassLayer, 'segments'>): number => segments * 2 + 1;
export const BLADE_CAST_VERTICES = 3;
export const BLADE_FLOATS = 16;

const BLADE_STRUCT = `
struct Blade {
  root: vec4f,
  ground: vec4f,
  look: vec4f,
  comb: vec4f,
}

struct GrassParams {
  patches: array<vec4i, ${GRASS.maxPatches}>,
  reference: vec4f,
}
`;

export const MEADOW_GRASS_LOOK = {
  ...SUNNY_MEADOW.blades,
  clumpMetres: 0.75,
  clumpRules: 0.65,
  clumpTallness: 0.45,
  leans: [0.2, 1.05],
  tipBows: 0.3,
  rootUntil: 0.6,
  tipFrom: 0.35,
  glowAgainstSun: 1.15,
  glowTightness: 3,
  glowAlways: 0.2,
  waveShine: 0.22,
  heavyInClearings: 1.6,
  ownLean: 0.4,
  combs: [0.75, 1.15],
  moundTall: [0.78, 1.1],
  tipsFall: 0.42,
  sheen: 1.1,
  sheenTight: 26,
  sheenTint: [1, 0.98, 0.78],
  moonSheen: 0.9,
  gloss: 0.2,
  glossTight: 5,
  shadeHolds: 0.62,
  shadeOnSky: 0.3,
  shadeClearsBy: 0.55,
} as const;

export const DUNE_GRASS_LOOK = {
  root: [0.13, 0.045, 0.028],
  stem: [0.46, 0.15, 0.065],
  rust: [0.56, 0.12, 0.05],
  amber: [0.62, 0.3, 0.12],
  tip: [0.95, 0.56, 0.26],
  tipFrom: 0.55,
  droops: 0.55,
  headed: 0.45,
  headWide: 1.5,
  flare: 5,
  flareTight: 5,
  flareColour: [1, 0.5, 0.2],
  flareSunAbove: 0.55,
  ground: [0.4, 0.17, 0.09],
  groundNear: 0.6,
  groundFar: 0.85,
} as const;

interface Dress {
  readonly skips: string;
  readonly share: string;
  readonly height: string;
  readonly colour: string;
  readonly droop: string;
  readonly width: string;
  readonly shaded: string;
  readonly backlight: string;
  readonly clumped: boolean;
  readonly ground: string;
}

const PROBED_GROUND = `probedGround(root, direction)`;
const M = MEADOW_GRASS_LOOK;
const L = DUNE_GRASS_LOOK;
const dressesIn = (paint: BladePaint, clearings: Reading | undefined): Readonly<Record<GrassDress, Dress>> => ({
  meadow: {
    skips: 'false',
    share: `smoothstep(${TURF.rootsIn[0]}, ${TURF.rootsIn[1]}, biome.meadow)`,
    height: `mix(${GRASS.bladeMin}, ${GRASS.bladeMax}, pow(max(tallness, 0.0), 1.6)) * mix(0.35, 1.0, smoothstep(0.05, 0.9, biome.meadow))${clearings ? ` * mix(1.0, ${f(M.heavyInClearings)}, ${clearings.called}(direction))` : ''}`,
    colour: `meadowColor(root, biome) * mix(${vec3(paint.deepClump)}, ${vec3(paint.sunnyClump)}, mix(clump.y, unitOf(traits >> 8u), 0.35))`,
    droop: `lean * ${f(M.ownLean)}`,
    width: '(1.0 - level * level * 0.9)',
    shaded: `base * mix(${vec3(paint.root)}, mix(vec3f(1.0), ${vec3(paint.tip)}, smoothstep(${f(M.tipFrom)}, 1.0, rise)), smoothstep(0.0, ${f(M.rootUntil)}, rise))`,
    backlight: `(shinesThrough(dot(-view, sun), ${f(M.glowTightness)}) * ${f(M.glowAgainstSun)} + ${f(M.glowAlways)} + ${f(M.waveShine)} * in.lean.w) * rise * ${vec3(paint.glow)}`,
    clumped: true,
    ground: 'broad',
  },
  dune: {
    skips: 'gathered < 0.02',
    share: `gathered * smoothstep(${f(SAND_GRASS.sandFrom)}, ${f(SAND_GRASS.sandFull)}, biome.sand) * smoothstep(0.05, 0.5, mapped.y)`,
    height: `mix(${f(SAND_GRASS.shortest)}, ${f(SAND_GRASS.tallest)}, tallness) * mix(${f(SAND_GRASS.lowAtEdge)}, 1.0, gathered * smoothstep(0.6, 2.4, mapped.x)) * (0.8 + 0.4 * gradientNoise3(root * ${f(1 / SAND_GRASS.tallMetres)}, SEED + 243u))`,
    colour: `mix(${vec3(L.rust)}, ${vec3(L.amber)}, smoothstep(-0.35, 0.35, gradientNoise3(root * 0.16, SEED + 245u) + 0.5 * (unitOf(traits) - 0.5)))`,
    droop: `(east * cos(blade.ground.w * 7.0) + north * sin(blade.ground.w * 7.0)) * ${f(L.droops)}`,
    width: `(1.0 - level * 0.7) * select(1.0, ${f(L.headWide)} * 2.0, level > 0.7 && fract(blade.ground.w * 13.7) < ${f(L.headed)})`,
    shaded: `mix(mix(${vec3(L.root)}, base, smoothstep(0.0, 0.6, rise)), ${vec3(L.tip)}, smoothstep(${f(L.tipFrom)}, 1.0, rise))`,
    backlight: `(shinesThrough(dot(-view, sun), ${f(L.flareTight)}) * ${f(L.flare)} * (1.0 - smoothstep(0.1, ${f(L.flareSunAbove)}, dot(in.ground, sun))) + 0.25) * rise * rise * ${vec3(L.flareColour)}`,
    clumped: false,
    ground: PROBED_GROUND,
  },
});

function thicknessWgsl({ thinning }: GrassLayer): string {
  const share = thinning ? `mix(1.0, ${f(thinning.keeps)}, thinned(away))` : '1.0';
  const thinned = thinning ? `smoothstep(${f(thinning.from)}, ${f(thinning.to)}, away)` : '0.0';
  return `
fn thinned(away: f32) -> f32 {
  return ${thinned};
}

fn thickness(away: f32) -> f32 {
  return ${share};
}
`;
}

const dressOf = ({ recipe: { meadow, clearings } }: PlanetPlan, { layer }: GrassLayout): Dress => dressesIn(meadow.blades, clearings)[layer.dress ?? 'meadow'];

const strayedWgsl = ({ strays = 1 }: GrassLayer, chance: string): string => (strays === 1 ? chance : `0.5 + (${chance} - 0.5) * ${f(strays)}`);

const sharedOutWgsl = ({ staysWhole, isSpared }: GrassLayer): string => (staysWhole ? '1.0' : isSpared ? 'frame.tree.w' : `max(${TURF.leastShare}, frame.tree.w)`);

const DRAWN_IN = `mix(${f(TURF.leastReach)}, 1.0, frame.tree.w)`;
const reachesWgsl = ({ staysWhole }: GrassLayer): string => (staysWhole ? '1.0' : DRAWN_IN);

const swollenWgsl = ({ swells }: GrassLayer): string => (swells ? ` * mix(1.0, ${f(swells.widens)}, smoothstep(${f(swells.from)}, ${f(swells.to)}, fromWalker))` : '');

const facedWgsl = ({ swells }: GrassLayer): string => ` * (1.0 + ${swells ? f(swells.fillsFaced) : `${f(TURF.fillsFaced)} * (1.0 - frame.tree.w)`} * max(dot(blade.ground.xyz, toEye), 0.0))`;

const underCrownsWgsl = ({ recipe: { clearings } }: PlanetPlan, { underCrowns }: GrassLayer): string => (underCrowns && clearings ? `  if (unitOf(looks >> 8u) > mix(${f(underCrowns.keeps)}, 1.0, ${clearings.called}(direction))) {
    return;
  }
` : '');

export function grassScatterWgsl(plan: PlanetPlan, layout: GrassLayout): string {
  const { layer } = layout;
  const dress = dressOf(plan, layout);
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${STANDING_SHADOW_WGSL}
${biomeWgsl(plan)}
${broadNormalWgsl(plan.recipe)}
${gardenWgsl(plan.recipe)}
${SCATTER_HELPERS_WGSL}
${groundMapWgsl(plan)}
${SAND_GRASS_WGSL}
${SILK_WGSL}
${BLADE_STRUCT}
@group(1) @binding(0) var<uniform> params: GrassParams;
@group(1) @binding(1) var<storage, read_write> blades: array<Blade, ${layout.maxBlades}>;
@group(1) @binding(2) var<storage, read_write> drawArgs: array<atomic<u32>, 4>;

const PATCH_SIDE: u32 = ${layout.patchSide}u;
const CELL_UV = ${layout.cellUv};
const FADED_BY = ${f(layer.fadeEnd)};
const SNAP = ${f(layout.reachMetres - layer.fadeEnd)};
const INNER = ${layout.innerMetres.toFixed(3)};
const MAX_BLADES: u32 = ${layout.maxBlades}u;
const SALT: u32 = ${layer.salt}u;
const PROBE = 0.3;
const CLUMPS_PER_METRE = ${f(1 / M.clumpMetres)};
${thicknessWgsl(layer)}
fn scatteredShare(away: f32) -> f32 {
  return thickness(max(away - ${f(layout.snapMetres * Math.SQRT2)}, 0.0)) + ${f(GRASS.shrinksWithin)};
}

fn probedGround(root: vec3f, direction: vec3f) -> vec3f {
  let basis = tangentBasis(direction);
  let across = groundPoint(normalize(root + basis[0] * PROBE)) - groundPoint(normalize(root - basis[0] * PROBE));
  let along = groundPoint(normalize(root + basis[1] * PROBE)) - groundPoint(normalize(root - basis[1] * PROBE));
  let normal = normalize(cross(across, along));
  return select(-normal, normal, dot(normal, direction) >= 0.0);
}

fn clumpAt(root: vec3f) -> vec2f {
  let place = root * CLUMPS_PER_METRE;
  let home = vec3i(floor(place));
  var nearest = 100.0;
  var chosen = 0u;
  for (var step = 0; step < 27; step++) {
    let corner = home + vec3i(step % 3, (step / 3) % 3, step / 9) - vec3i(1);
    let h = hash3(corner, SEED + 47u);
    let away = distance(place, vec3f(corner) + vec3f(unitOf(h), unitOf(h >> 8u), unitOf(h >> 16u)));
    if (away < nearest) {
      nearest = away;
      chosen = h;
    }
  }
  return vec2f(unitOf(chosen >> 5u), unitOf(chosen >> 14u));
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
  let h = hash3(vec3i(cell, tile.x), SEED + 40u + SALT);
  let s = (f32(cell.x) + ${strayedWgsl(layer, 'unitOf(h)')}) * CELL_UV - 1.0;
  let t = (f32(cell.y) + ${strayedWgsl(layer, 'unitOf(h >> 16u)')}) * CELL_UV - 1.0;
  let direction = faceDirection(face, s, t);
  if (dominantFace(direction) != face) {
    return;
  }
  let gathered = ${layer.dress === 'dune' ? 'sandGrassAt(direction)' : '1.0'};
  if (${dress.skips}) {
    return;
  }
  let tended = gardenAt(direction * PLANET_RADIUS).x;
  if (tended != GARDEN_OUTSIDE && tended != GARDEN_LAWN) {
    return;
  }
  let traits = hash3(vec3i(cell, tile.x), SEED + 41u + SALT);
  let looks = hash3(vec3i(cell, tile.x), SEED + 42u + SALT);
  let rank = min(unitOf(looks >> 16u), 0.9999);
  let reference = params.reference.xyz;
  let root = groundPoint(direction);
  let away = distance(root, reference);
  if (away > FADED_BY * ${reachesWgsl(layer)} + SNAP || away < INNER * ${DRAWN_IN} || rank > scatteredShare(away) || length(root) - PLANET_RADIUS < SEA_LEVEL + ${f(plan.recipe.growsOverSea)}${isOpenWgsl(plan, 'direction')}) {
    return;
  }
  let broad = broadNormal(root);
  let ground = ${dress.ground};
  let biome = biomeAt(root, broad);
  let mapped = groundMapAt(direction);
  if (unitOf(traits) > ${dress.share} * bladesOn(untrodden(direction, pathMetresAt(direction, away))) * ${sharedOutWgsl(layer)}) {
    return;
  }
  var shadow = 0.0;
  if (dot(ground, frame.sun.xyz) > -0.1) {
    shadow = standingVisibility(root + direction * 0.3, frame.sun.xyz, SHADOW_STEPS_NEAR);
  }
${underCrownsWgsl(plan, layer)}  let index = atomicAdd(&drawArgs[1], 1u);
  if (index >= MAX_BLADES) {
    atomicSub(&drawArgs[1], 1u);
    return;
  }
  let clump = ${dress.clumped ? 'clumpAt(root)' : 'vec2f(0.0)'};
  let tallness = ${dress.clumped ? `mix(unitOf(traits >> 16u), clump.y, ${f(M.clumpTallness)})` : 'unitOf(traits >> 16u)'};
${dress.clumped ? `  let flat = direction * PLANET_RADIUS;
  let lie = silkLie(flat, direction, ground);
  let comb = vec4f(combedWay(flat, direction) * mix(${f(M.combs[0])}, ${f(M.combs[1])}, lie.mound), lie.shade);
  let lying = lie.ground;
  let heaped = mix(${f(M.moundTall[0])}, ${f(M.moundTall[1])}, lie.mound);
  let foot = root + direction * lie.mound * ${f(SILK.heaps)};` : `  let comb = vec4f(0.0);
  let lying = ground;
  let heaped = 1.0;
  let foot = root;`}
  let height = ${dress.height} * ${layer.tallness.toFixed(2)} * heaped;
  let turn = fract(${dress.clumped ? `clump.x + (unitOf(looks) - 0.5) * ${f(1-M.clumpRules)} * 2.0` : 'unitOf(looks)'}) * 2.0 * PI;
  let facing = turn + floor(rank * ${f(GRASS.ranks)}) * 2.0 * PI;
  blades[index] = Blade(vec4f(foot, height), vec4f(lying, facing), vec4f(${dress.colour}, shadow), comb);
}
`;
}

export function grassDrawWgsl(plan: PlanetPlan, layout: GrassLayout): string {
  const { layer } = layout;
  const dress = dressOf(plan, layout);
  const clumped = layer.tufts > 1;
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${PASSING_SHADE_WGSL}
${THROUGH_LIGHT_WGSL}
${TREE_SHADE_WGSL}
${BLADE_STRUCT}
${SAND_WGSL}
${WIND_WGSL}
@group(1) @binding(0) var<storage, read> blades: array<Blade, ${layout.maxBlades}>;

const SEGMENTS = ${f(layer.segments ?? BLADE_SEGMENTS)};
const BLADE_WIDTH = ${layer.width};
const FADE_START = ${layer.fadeStart.toFixed(2)};
const FADE_END = ${layer.fadeEnd.toFixed(2)};
const GROWS_FROM = ${layer.growsFrom.toFixed(2)};
const GROWN_BY = ${layer.grownBy.toFixed(2)};
const TUFTS = ${layer.tufts.toFixed(1)};
const GROUND_LIGHT = ${layer.groundLight.toFixed(2)};
const GLINT = 0.5;
const GLINT_TILT = 1.6;
const CAMERA_FADE_START = ${layer.cameraFadeStart.toFixed(1)};
const CAMERA_FADE_END = ${layer.cameraFadeEnd.toFixed(1)};

struct BladeOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) ground: vec3f,
  @location(3) look: vec3f,
  @location(4) height: f32,
  @location(5) fade: f32,
  @location(6) card: vec3f,
  @location(7) lean: vec4f,
  @location(8) strand: vec4f,
  @location(9) sunned: vec3f,
  @location(10) @interpolate(flat) sky: vec3f,
}

${plantMotionWgsl(PLANT_GAITS.blade)}
${GRASS_LEAN_WGSL}
${thicknessWgsl(layer)}
fn skyOver(root: vec3f, ground: vec3f) -> vec3f {
  return skyAmbient(ground, frame.sun.xyz)${skyLeftWgsl(plan.recipe, 'root')};
}

fn gustOf(flow: vec3f) -> f32 {
  let calm = max(frame.windCentre.w, 0.5);
  return clamp((length(flow) - calm) / calm, 0.0, 1.0);
}

fn tuftRise(card: vec3f) -> f32 {
  let lane = (card.x + 0.5) * TUFTS;
  let tuft = floor(lane);
  let chance = fract(sin(tuft * 12.9898 + card.z * 78.233) * 43758.5453);
  let centre = (tuft + 0.5) / TUFTS - 0.5;
  let tall = (0.55 + 0.35 * chance) * (1.0 - 1.8 * centre * centre);
  let rise = card.y / tall;
  let splay = (fract(chance * 7.31) - 0.5) * 0.6 * rise;
  let across = fract(lane) - 0.5 - splay;
  if (rise > 1.0 || abs(across) > 0.46 * (1.0 - rise * rise)) {
    return -1.0;
  }
  return rise;
}

fn trampledAt(root: vec3f) -> f32 {
  let cell = sandCellOn(i32(frame.sand.z), normalize(root));
  let edge = max(abs(cell.x - frame.sand.x), abs(cell.y - frame.sand.y));
  if (cell.z != frame.sand.z || edge > f32(SAND_HALF) - 2.0) {
    return 0.0;
  }
  let pressed = -textureSampleLevel(sandBed, sandSampler, cell.xy / f32(SAND_SIZE), 0.0).r;
  return clamp(pressed / ${GRASS.trampleDepth}, 0.0, 1.0);
}

@vertex
fn bladeVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> BladeOut {
  let blade = blades[instance];
  if (castsNowhere(blade.root.xyz)) {
    return BladeOut();
  }
  let press = giantPress(blade.root.xyz);
  let up = normalize(blade.root.xyz);
  let root = blade.root.xyz + up * press;
  let fromWalker = distance(root, frame.centre.xyz);
  let nearWalker = (1.0 - smoothstep(FADE_START, FADE_END, fromWalker / ${reachesWgsl(layer)}))${clumped ? ` * smoothstep(GROWS_FROM, GROWN_BY, fromWalker / ${DRAWN_IN})` : ''};
  let nearCamera = 1.0 - smoothstep(CAMERA_FADE_START, CAMERA_FADE_END, distance(root, frame.camera.xyz));
  let fade = nearWalker * nearCamera * select(1.0, 0.0, openedAt(root));
  let rank = floor(blade.ground.w / (2.0 * PI)) * ${f(1 / GRASS.ranks)};
  let stands = ${layer.thinning ? `1.0 - smoothstep(0.0, ${f(GRASS.shrinksWithin - 1 / GRASS.ranks)}, rank - thickness(fromWalker))` : '1.0'};
  let toEye = normalize(frame.camera.xyz - root);
  let height = blade.root.w * fade * stands * keptUnderGiant(press)${facedWgsl(layer)}${clumped ? '' : ` * (1.0 - ${GRASS.trampledShare} * trampledAt(root))`};
  let corner = select(vertex, select(vertex, u32(SEGMENTS) * 2u, vertex == 2u), CASTS);
  let level = min(f32(corner / 2u), SEGMENTS) / SEGMENTS;
  let tip = corner == u32(SEGMENTS) * 2u;
  let side = select(select(-0.5, 0.5, (corner & 1u) == 1u), 0.0, tip);
  let east = normalize(cross(select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(up.y) > 0.9), up));
  let north = cross(up, east);
  let flow = tangentPart(windOver(root), up);
  let toCamera = tangentPart(frame.camera.xyz - root, up);
  let facing = ${clumped ? 'normalize(cross(up, toCamera) + east * 1e-4)' : 'east * cos(blade.ground.w) + north * sin(blade.ground.w)'};
  let wave = windWave(root, frame.camera.w);
  let bow = fract(blade.ground.w * 13.7);
  let lean = cross(up, facing) * mix(${f(M.leans[0])}, ${f(M.leans[1])}, bow * bow);
  let blown = leanInWind(flow, frame.camera.w, blade.ground.w, wave)${clumped ? '' : ' + partFrom(frame.walker.xyz, root, up)'}${clumped ? '' : ` + ${dress.droop}`} + blade.comb.xyz;
  let bend = leanSeen(blown, toEye, up, wave, fract(blade.ground.w * 5.1));
  let shortening = 1.0 / (1.0 + 0.5 * dot(bend, bend));
  let curve = level * level * ${dress.clumped ? `mix(1.0, level, ${f(M.tipBows)})` : '1.0'};
  let spine = (up * (level${dress.clumped ? ` - ${f(M.tipsFall)} * level * curve * min(length(bend), 1.0)` : ''}) + bend * curve) * height * shortening;
  let width = BLADE_WIDTH${clumped ? swollenWgsl(layer) : ` * (${dress.width}) * ${layer.thinning ? `mix(1.0, ${f(layer.thinning.widens)}, thinned(fromWalker))` : '1.0'} * mix(${f(TURF.widest)}, ${f(TURF.wide)}, frame.tree.w)${layer.slims ? ` * mix(${f(layer.slims.to)}, 1.0, smoothstep(${f(layer.slims.within)}, ${f(layer.slims.by)}, distance(root, frame.camera.xyz)))` : ''}`};
  let world = root + spine + ${!clumped ? 'flatToEye(facing, normalize(up + bend), toEye) * widthSeen(toEye, up)' : 'facing'} * side * width;
  let tangent = normalize(up + bend * 2.0 * level);
  let normal = normalize(cross(facing, tangent));
  var out: BladeOut;
  out.clip = clipOf(world);
  if (height < 0.02) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.world = world;
  out.normal = normal;
  out.ground = blade.ground.xyz;
  out.look = blade.look.rgb;
  out.sunned = sunLightAt(root, frame.sun.xyz, frame.sun.w) * blade.look.w * passingShade(world, frame.sun.xyz);
  out.sky = skyOver(root, blade.ground.xyz);
  out.height = level;
  out.fade = fade;
  out.card = vec3f(side, level, blade.ground.w);
  out.lean = vec4f(bend, max(gustOf(flow), ${dress.clumped ? 'wave * smoothstep(0.5, 5.0, length(flow))' : '0.0'}));
  out.strand = vec4f(tangent, blade.comb.w);
  return out;
}

@fragment
fn bladeFragment(in: BladeOut, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - in.world);
  ${clumped ? `let rise = tuftRise(in.card);
  if (rise < 0.0) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }` : 'let rise = in.height;'}
  let faceNormal = select(-in.normal, in.normal, front);
  let n = normalize(mix(faceNormal, in.ground, GROUND_LIGHT));
  let hidden = in.strand.w * (1.0 - ${f(M.shadeClearsBy)} * smoothstep(0.3, 1.0, rise));
  let sunLight = in.sunned * (1.0 - ${f(M.shadeHolds)} * hidden);
  let base = in.look;
  let shaded = ${dress.shaded};
  let albedo = mix(base * 0.8, shaded, smoothstep(0.0, 0.6, in.fade));
  let wrap = clamp((dot(n, sun) + 0.3) / 1.3, 0.0, 1.0);
  let translucency = ${dress.backlight};
  let ambient = in.sky * (0.3 + 0.5 * rise) * (1.0 - ${f(M.shadeOnSky)} * hidden);
  let tilted = normalize(in.ground + in.lean.xyz * GLINT_TILT);
  let glint = pow(clamp(dot(tilted, normalize(sun + view)), 0.0, 1.0), 18.0) * GLINT * (0.35 + 1.65 * in.lean.w) * rise * rise;
${dress.clumped ? `  let moonUp = ${turfNightWgsl('in.ground')};
  let moon = normalize(frame.moon.xyz + in.ground * 1e-4);
  let along = dot(normalize(in.strand.xyz), normalize(select(sun, moon, moonUp > 0.0) + view));
  let across = 1.0 - along * along;
  let byNight = mix(vec3f(1.0), ${vec3(TURF_NIGHT.tint)}, moonUp);
  let gloss = pow(max(across, 0.0), ${f(M.glossTight)}) * rise * rise;
  let moonlit = ${f(M.moonSheen)} * gloss * moonUp * smoothstep(0.0, 0.2, dot(in.ground, moon));
  let silk = (${f(M.sheen)} * pow(max(across, 0.0), ${f(M.sheenTight)}) * rise * rise + ${f(M.gloss)} * gloss) * wrap * (1.0 - hidden) * mix(0.35, 1.5, fract(in.card.z * 5.3)) * ${vec3(M.sheenTint)};` : '  let moonlit = 0.0;\n  let byNight = vec3f(1.0);\n  let silk = vec3f(0.0);'}
  let color = albedo * (sunLight * (wrap + translucency + glint) + ambient * byNight * (1.0 + moonlit)) + sunLight * silk * (0.25 + 0.75 * albedo);
  return vec4f(color, 1.0);
}
`;
}
