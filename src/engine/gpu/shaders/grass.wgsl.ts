import { THROUGH_LIGHT_WGSL } from '../../techniques/index.ts';
import { type BladePaint, SUNNY_MEADOW, TURF } from '../../world/meadow-paint.ts';
import { isOpenWgsl, type PlanetPlan, type Reading } from '../../world/planet-recipe.ts';
import { gardenWgsl } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassLayer, type GrassLayout, type Soil } from '../../world/grass-field.ts';
import { WILD_TURF_WGSL } from '../../world/wild-turf.ts';
import { SAND_WGSL } from '../../world/sand.wgsl.ts';
import { GRASS_LEAN_WGSL } from '../../world/grass-lean.ts';
import { ROOTED_WGSL } from '../../world/rooted.ts';
import { SILK, SILK_WGSL, TURF_NIGHT, turfNightWgsl } from '../../world/silk.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { TALL_GROVES } from '../../world/woodland/tall-groves.ts';
import { biomeWgsl, broadNormalWgsl } from './biome.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { stripedEarthWgsl } from './striped-earth.wgsl.ts';
import { STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { PASSING_SHADE_WGSL } from './passing-shade.wgsl.ts';
import { groundMapWgsl } from './ground-map.wgsl.ts';
import { PLANT_GAITS, plantMotionWgsl } from './plant-motion.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';
import { HALL_PLANT_LIGHT_WGSL } from './hall-plant-light.wgsl.ts';
import { TEMPLE_BED_WGSL } from './temple-bed.wgsl.ts';
import { TEMPLE_MEADOW } from '../../world/temple-meadow.ts';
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
  rootUntil: 0.6,
  tipFrom: 0.35,
  glowAgainstSun: 1.15,
  glowTightness: 3,
  glowAlways: 0.2,
  frostFrom: [0.02, 0.16],
  waveShine: 0.22,
  heavyInClearings: 1.6,
  ownLean: 0.4,
  ownTurnFromAbove: [0.55, 0.9],
  crownFromAbove: 0.5,
  combs: [0.75, 1.15],
  moundTall: [0.78, 1.1],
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

interface Dress {
  readonly height: string;
  readonly shaded: string;
  readonly backlight: string;
}

const M = MEADOW_GRASS_LOOK;
const dressIn = (paint: BladePaint, clearings: Reading | undefined): Dress => ({
  height: `mix(${GRASS.bladeMin}, ${GRASS.bladeMax}, pow(max(tallness, 0.0), 1.6)) * mix(0.35, 1.0, smoothstep(0.05, 0.9, turf)) * wildTallness(wild, turf)${clearings ? ` * mix(1.0, ${f(M.heavyInClearings)}, ${clearings.called}(direction))` : ''}`,
  shaded: `base * mix(${vec3(paint.root)}, mix(vec3f(1.0), ${vec3(paint.tip)}, smoothstep(${f(M.tipFrom)}, 1.0, rise)), smoothstep(0.0, ${f(M.rootUntil)}, rise))`,
  backlight: `(shinesThrough(dot(-view, sun), ${f(M.glowTightness)}) * ${f(M.glowAgainstSun)} + ${f(M.glowAlways)} + ${f(M.waveShine)} * in.lean.w) * rise * mix(${vec3(paint.glow)}, vec3f(1.0), smoothstep(${f(M.frostFrom[0])}, ${f(M.frostFrom[1])}, base.b - base.r))`,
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

const HEAP_WGSL = `
fn heapUnder(comb: vec3f) -> f32 {
  return clamp((length(comb) - ${f(M.combs[0])}) / ${f(M.combs[1] - M.combs[0])}, 0.0, 1.0) * ${f(SILK.heaps)};
}
`;

const dressOf = ({ recipe: { meadow, clearings } }: PlanetPlan): Dress => dressIn(meadow.blades, clearings);

const strayedWgsl = ({ strays = 1 }: GrassLayer, chance: string): string => (strays === 1 ? chance : `0.5 + (${chance} - 0.5) * ${f(strays)}`);

const sharedOutWgsl = ({ staysWhole, isSpared }: GrassLayer): string => (staysWhole ? '1.0' : isSpared ? 'frame.tree.w' : `max(${TURF.leastShare}, frame.tree.w)`);

const DRAWN_IN = `mix(${f(TURF.leastReach)}, 1.0, frame.tree.w)`;
const reachesWgsl = ({ staysWhole }: GrassLayer): string => (staysWhole ? '1.0' : DRAWN_IN);

const swollenWgsl = ({ swells }: GrassLayer): string => (swells ? ` * mix(1.0, ${f(swells.widens)}, smoothstep(${f(swells.from)}, ${f(swells.to)}, fromWalker))` : '');

const takesOverWgsl = ({ fillsIn }: GrassLayer): string => {
  const byBeing = `smoothstep(GROWS_FROM, GROWN_BY, fromWalker / ${DRAWN_IN})`;
  return fillsIn ? `max(${byBeing}, smoothstep(${f(fillsIn.from)}, ${f(fillsIn.to)}, fromLens))` : byBeing;
};

const facedWgsl = ({ swells }: GrassLayer): string => ` * (1.0 + ${swells ? f(swells.fillsFaced) : `${f(TURF.fillsFaced)} * (1.0 - frame.tree.w)`} * max(dot(blade.ground.xyz, toEye), 0.0))`;

const underCrownsWgsl = ({ recipe: { clearings } }: PlanetPlan, { underCrowns }: GrassLayer): string => (underCrowns && clearings ? `  if (unitOf(looks >> 8u) > mix(${f(underCrowns.keeps)}, 1.0, ${clearings.called}(direction))) {
    return;
  }
` : '');

const inGrovesWgsl = ({ recipe: { tallGroves } }: PlanetPlan): string => (tallGroves ? `  if (unitOf(looks >> 4u) > mix(1.0, ${f(TALL_GROVES.bladesKept)}, ${tallGroves.called}(direction))) {
    return;
  }
` : '');

interface Sowing {
  readonly storeys: number;
  readonly bed: string;
  readonly isLeftOut: string;
  readonly root: string;
  readonly under: string;
  readonly ground: string;
  readonly grows: string;
  readonly lush: string;
}

const sowingOn = (soil: Soil, plan: PlanetPlan, layer: GrassLayer): Sowing => (soil === 'temple floors'
  ? {
    storeys: TEMPLE_MEADOW.storeys,
    bed: TEMPLE_BED_WGSL,
    isLeftOut: `  let bed = bedAt(direction, storey, ${f(layer.width * 0.4)});
  if (bed.x <= 0.0) {
    return;
  }`,
    root: 'direction * bed.x',
    under: '',
    ground: `  let broad = direction;
  let biome = Biome(0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0);
  let wild = vec3f(0.0);
  let turf = 1.0;`,
    grows: '1.0',
    lush: ' * bed.y',
  }
  : {
    storeys: 1,
    bed: '',
    isLeftOut: `  let tended = gardenAt(direction * PLANET_RADIUS).x;
  if (tended != GARDEN_OUTSIDE && tended != GARDEN_LAWN) {
    return;
  }`,
    root: 'groundPoint(direction)',
    under: ` || length(root) - PLANET_RADIUS < SEA_LEVEL + ${f(plan.recipe.growsOverSea)}${isOpenWgsl(plan, 'direction')}`,
    ground: `  let broad = broadNormal(root);
  let biome = biomeAt(root, broad);
  let wild = wildTurfOn(direction, biome.rock - biome.kept, biome.snow, biome.sand, 1.0 - dot(broad, direction), length(root) - PLANET_RADIUS) * smoothstep(0.05, 0.5, groundMapAt(direction).y);
  let turf = biome.meadow + wildShare(wild);`,
    grows: `smoothstep(${TURF.rootsIn[0]}, ${TURF.rootsIn[1]}, ${layer.isSpared ? 'biome.meadow' : 'turf'}) * bladesOn(untrodden(direction, pathMetresAt(direction, away)))`,
    lush: '',
  });

interface Weather {
  readonly light: string;
  readonly air: string;
  readonly sunned: string;
  readonly sky: string;
  readonly haze: { readonly carried: string; readonly worked: string; readonly seen: string };
}

const weatherOn = (soil: Soil): Weather => {
  const open = { sunned: 'sunLightAt(root, frame.sun.xyz, frame.sun.w) * blade.look.w * passingShade(world, frame.sun.xyz)', sky: 'skyOver(root, blade.ground.xyz)' };
  if (soil === 'open land') return { light: '', air: 'windOver(root)', ...open, haze: { carried: '', worked: '', seen: '' } };
  return {
    light: `${HALL_PLANT_LIGHT_WGSL}
fn sunOnBlade(root: vec3f, world: vec3f, standing: f32) -> vec3f {
  let p = hallPointOf(world);
  if (isIndoors(p)) {
    return shaftOnPlant(p, world);
  }
  return sunLightAt(root, frame.sun.xyz, frame.sun.w) * standing * passingShade(world, frame.sun.xyz);
}

fn skyOnBlade(root: vec3f, ground: vec3f) -> vec3f {
  let p = hallPointOf(root);
  if (isIndoors(p)) {
    return roomLight(p);
  }
  return skyOver(root, ground);
}
`,
    air: 'windOver(root) * breezeAt(root)',
    sunned: 'sunOnBlade(root, world, blade.look.w)',
    sky: 'skyOnBlade(root, blade.ground.xyz)',
    haze: { carried: '\n  @location(11) haze: vec3f,', worked: '\n  out.haze = hazeBefore(world, fract(blade.ground.w * 3.7));', seen: ' + in.haze' },
  };
};

export function grassScatterWgsl(plan: PlanetPlan, layout: GrassLayout, soil: Soil = 'open land'): string {
  const { layer } = layout;
  const dress = dressOf(plan);
  const sowing = sowingOn(soil, plan, layer);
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
${WILD_TURF_WGSL}
${stripedEarthWgsl(plan.recipe)}
${SILK_WGSL}
${BLADE_STRUCT}
${sowing.bed}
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
const CLUMPS_PER_METRE = ${f(1 / M.clumpMetres)};
${thicknessWgsl(layer)}
fn scatteredShare(away: f32) -> f32 {
  return thickness(max(away - ${f(layout.snapMetres * Math.SQRT2)}, 0.0)) + ${f(GRASS.shrinksWithin)};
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

fn sow(id: vec3u, storey: u32) {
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
${sowing.isLeftOut}
  let traits = hash3(vec3i(cell, tile.x), SEED + 41u + SALT);
  let looks = hash3(vec3i(cell, tile.x), SEED + 42u + SALT);
  let rank = min(unitOf(looks >> 16u), 0.9999);
  let reference = params.reference.xyz;
  let root = ${sowing.root};
  let away = distance(root, reference);
  if (away > FADED_BY * ${reachesWgsl(layer)} + SNAP || away < INNER * ${DRAWN_IN} || rank > scatteredShare(away)${sowing.under}) {
    return;
  }
${sowing.ground}
  if (unitOf(traits) > ${sowing.grows} * ${sharedOutWgsl(layer)}) {
    return;
  }
  var shadow = 0.0;
  if (dot(broad, frame.sun.xyz) > -0.1) {
    shadow = standingVisibility(root + direction * 0.3, frame.sun.xyz, SHADOW_STEPS_NEAR);
  }
${underCrownsWgsl(plan, layer)}${inGrovesWgsl(plan)}  let index = atomicAdd(&drawArgs[1], 1u);
  if (index >= MAX_BLADES) {
    atomicSub(&drawArgs[1], 1u);
    return;
  }
  let clump = clumpAt(root);
  let stripes = stripesOn(root, direction, length(root) - PLANET_RADIUS, away, stripedShare(direction) * step(0.01, wild.z));
  let tallness = mix(unitOf(traits >> 16u), clump.y, ${f(M.clumpTallness)});
  let flat = direction * PLANET_RADIUS;
  let lie = silkLie(flat, direction, broad);
  let comb = vec4f(combedWay(flat, direction) * mix(${f(M.combs[0])}, ${f(M.combs[1])}, lie.mound), lie.shade);
  let heaped = mix(${f(M.moundTall[0])}, ${f(M.moundTall[1])}, lie.mound);
  let height = ${dress.height} * ${layer.tallness.toFixed(2)} * heaped${sowing.lush};
  let turn = fract(clump.x + (unitOf(looks) - 0.5) * ${f(1 - M.clumpRules)} * 2.0) * 2.0 * PI;
  let facing = turn + floor(rank * ${f(GRASS.ranks)}) * 2.0 * PI;
  blades[index] = Blade(vec4f(root, height), vec4f(lie.ground, facing), vec4f(turfColor(root, biome, wild, turf, stripes) * mix(${vec3(plan.recipe.meadow.blades.deepClump)}, ${vec3(plan.recipe.meadow.blades.sunnyClump)}, mix(clump.y, unitOf(traits >> 8u), 0.35)), shadow), comb);
}

@compute @workgroup_size(64)
fn scatter(@builtin(global_invocation_id) id: vec3u) {
  for (var storey = 0u; storey < ${sowing.storeys}u; storey++) {
    sow(id, storey);
  }
}
`;
}

export function grassDrawWgsl(plan: PlanetPlan, layout: GrassLayout, soil: Soil = 'open land'): string {
  const weather = weatherOn(soil);
  const { layer } = layout;
  const dress = dressOf(plan);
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
  @location(10) @interpolate(flat) sky: vec3f,${weather.haze.carried}
}

${plantMotionWgsl(PLANT_GAITS.blade)}
${GRASS_LEAN_WGSL}
${ROOTED_WGSL}
${HEAP_WGSL}
${thicknessWgsl(layer)}
fn skyOver(root: vec3f, ground: vec3f) -> vec3f {
  return skyAmbient(ground, frame.sun.xyz)${skyLeftWgsl(plan.recipe, 'root')};
}

${weather.light}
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

fn cardFacing(toLens: vec3f, own: vec3f, above: f32) -> vec3f {
  let square = normalize(toLens + own * 1e-4);
  let agreeing = own * select(-1.0, 1.0, dot(own, square) >= 0.0);
  return normalize(mix(square, agreeing, smoothstep(${f(M.ownTurnFromAbove[0])}, ${f(M.ownTurnFromAbove[1])}, above)));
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
  let fromLens = distance(root, frame.camera.xyz);
  let nearWalker = (1.0 - smoothstep(FADE_START, FADE_END, fromWalker / ${reachesWgsl(layer)}))${clumped ? ` * ${takesOverWgsl(layer)}` : ''};
  let nearCamera = 1.0 - smoothstep(CAMERA_FADE_START, CAMERA_FADE_END, fromLens);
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
  let flow = tangentPart(${weather.air}, up);
  let toCamera = tangentPart(frame.camera.xyz - root, up);
  let turned = east * cos(blade.ground.w) + north * sin(blade.ground.w);
  let facing = ${clumped ? 'cardFacing(cross(up, toCamera), turned, dot(toEye, up))' : 'turned'};
  let wave = windWave(root, frame.camera.w);
  let bow = fract(blade.ground.w * 13.7);
  let lean = cross(up, facing) * mix(${f(M.leans[0])}, ${f(M.leans[1])}, bow * bow);
  let blown = leanInWind(flow, frame.camera.w, blade.ground.w, wave)${clumped ? '' : ' + partFrom(frame.walker.xyz, root, up)'}${clumped ? '' : ` + lean * ${f(M.ownLean)}`} + blade.comb.xyz;
  let bend = leanSeen(blown, toEye, up, wave, fract(blade.ground.w * 5.1));
  let spine = bladeSpine(up, bend, level) * height;
  let width = BLADE_WIDTH${clumped ? swollenWgsl(layer) : ` * (1.0 - level * level * 0.9) * ${layer.thinning ? `mix(1.0, ${f(layer.thinning.widens)}, thinned(fromWalker))` : '1.0'} * mix(${f(TURF.widest)}, ${f(TURF.wide)}, frame.tree.w)${layer.slims ? ` * mix(${f(layer.slims.to)}, 1.0, smoothstep(${f(layer.slims.within)}, ${f(layer.slims.by)}, distance(root, frame.camera.xyz)))` : ''}`};
  let heap = heapUnder(blade.comb.xyz) * min(height / max(blade.root.w, 1e-3), 1.0);
  let deep = rootsReach(steepnessOf(blade.ground.xyz, up), 0.5 * width) * min(height, 1.0);
  let world = root + spine + up * rootedLift(level, heap, deep) + ${!clumped ? 'flatToEye(facing, normalize(up + bend), toEye) * widthSeen(toEye, up)' : 'facing'} * side * width;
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
  out.sunned = ${weather.sunned};
  out.sky = ${weather.sky};${weather.haze.worked}
  out.height = level;
  out.fade = fade;
  out.card = vec3f(side, level, blade.ground.w);
  out.lean = vec4f(bend, max(gustOf(flow), wave * smoothstep(0.5, 5.0, length(flow))));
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
  ${clumped ? `let tuft = tuftRise(in.card);
  if (tuft < 0.0) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let rise = max(tuft, ${f(M.crownFromAbove)} * smoothstep(${f(M.ownTurnFromAbove[0])}, ${f(M.ownTurnFromAbove[1])}, dot(view, in.ground)));` : 'let rise = in.height;'}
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
  let moonUp = ${turfNightWgsl('in.ground')};
  let moon = normalize(frame.moon.xyz + in.ground * 1e-4);
  let along = dot(normalize(in.strand.xyz), normalize(select(sun, moon, moonUp > 0.0) + view));
  let across = 1.0 - along * along;
  let byNight = mix(vec3f(1.0), ${vec3(TURF_NIGHT.tint)}, moonUp);
  let gloss = pow(max(across, 0.0), ${f(M.glossTight)}) * rise * rise;
  let moonlit = ${f(M.moonSheen)} * gloss * moonUp * smoothstep(0.0, 0.2, dot(in.ground, moon));
  let silk = (${f(M.sheen)} * pow(max(across, 0.0), ${f(M.sheenTight)}) * rise * rise + ${f(M.gloss)} * gloss) * wrap * (1.0 - hidden) * mix(0.35, 1.5, fract(in.card.z * 5.3)) * ${vec3(M.sheenTint)};
  let color = albedo * (sunLight * (wrap + translucency + glint) + ambient * byNight * (1.0 + moonlit)) + sunLight * silk * (0.25 + 0.75 * albedo)${weather.haze.seen};
  return vec4f(color, 1.0);
}
`;
}
