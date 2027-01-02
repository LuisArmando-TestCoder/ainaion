/** @central The one grass of every world: blades and strands near the being and near the lens (grass-beds.wgsl.ts), clumps farther out, all by the same two programs. `grassScatterWgsl` stands them up and `grassDrawWgsl` draws them, on any `Soil` (grass-soils.wgsl.ts). MEADOW_GRASS_LOOK is how they look. A blade near the lens is a curve and not a bent strip: `curves` splits its pieces, and it straightens into the plain strip before that takes over, so nothing jumps. BLADE_CLOSE and BLADE_GRAMMAR are what it shows then: a fold along a pale keel, ropes, veins and rows of cells, a dry point, each by the width of a pixel. Dew (dew.wgsl.ts) stands on the leaf and hangs from the point. */
import { BLADE_GRAMMAR, DEW, DEW_WGSL, grammarWgsl, LIGHT_LAWS_WGSL, THREADS_WGSL, THROUGH_LIGHT_WGSL } from '../../techniques/index.ts';
import { type BladePaint, SUNNY_MEADOW, TURF } from '../../world/meadow-paint.ts';
import type { PlanetPlan, Reading } from '../../world/planet-recipe.ts';
import { gardenWgsl } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassLayer, type GrassLayout } from '../../world/grass-field.ts';
import { landPlaceWgsl } from '../../world/land-place.ts';
import { WILD_TURF_WGSL } from '../../world/wild-turf.ts';
import { SAND_WGSL } from '../../world/sand.wgsl.ts';
import { GRASS_BEDS_WGSL } from './grass-beds.wgsl.ts';
import { settledShadeWgsl, smoothedWgsl } from './sward-smooths.wgsl.ts';
import { GRASS_LEAN_WGSL } from '../../world/grass-lean.ts';
import { ROOTED_WGSL } from '../../world/rooted.ts';
import { SILK, SILK_WGSL, TURF_NIGHT } from '../../world/silk.ts';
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
import { OPEN_LAND, type Soil } from './grass-soils.wgsl.ts';
import { skyLeftWgsl, TREE_SHADE_WGSL } from './tree-shade.wgsl.ts';

export const BLADE_SEGMENTS = 4;
const HANGING_CORNERS = 6;
const BLADE_SPREADS = 'flatToEye(facing, normalize(up + bend), toEye) * widthSeen(toEye, up)';
export const bladeVertices = ({ segments = BLADE_SEGMENTS }: Pick<GrassLayer, 'segments'>, splits = 1): number => segments * splits * 2 + 1 + (splits > 1 ? HANGING_CORNERS : 0);
export const BLADE_CAST_VERTICES = 3;
export const BLADE_FLOATS = 16;

const THIRST_STEPS = 32;
const BLADE_STRUCT = `
struct Blade {
  root: vec4f,
  ground: vec4f,
  look: vec4f,
  comb: vec4f,
}

fn sunAndThirst(sun: f32, thirst: f32) -> f32 {
  return floor((clamp(thirst, -1.0, 1.0) + 1.0) * ${f(THIRST_STEPS / 2)}) + 0.99 * clamp(sun, 0.0, 1.0);
}

fn standsInSun(blade: Blade) -> f32 {
  return fract(blade.look.w) / 0.99;
}

fn thirstOf(blade: Blade) -> f32 {
  return floor(blade.look.w) * ${f(2 / THIRST_STEPS)} - 1.0;
}
`;

export const BLADE_CLOSE = {
  seenAs: 0.002,
  groundLight: 0.5,
  tapers: 0.9,
  points: 2.6,
  folds: 0.5,
  keel: { wide: 0.16, pale: 0.4 },
  rim: 0.14,
  differs: 0.18,
  dries: { from: 0.84, share: 0.45, tint: [1.4, 1.02, 0.55] },
  gleam: { bright: 0.2, tight: 48 },
  roots: [0.5, 0.78, 0.5],
  wet: { share: 0.62, from: 0.12 },
  hangs: { share: 0.5, metres: [0.0016, 0.0032] },
} as const;

export const GRASS_IN_PLACE = {
  evenAt: 0.14,
  thirsts: 1.5,
  tall: 0.16,
  parched: { tint: [1.2, 1.02, 0.6], by: 0.75 },
  drenched: { tint: [0.74, 0.98, 0.82], by: 0.55 },
  driesMore: 0.5,
  driesDown: 0.5,
  dies: 0.22,
  dewLess: 0.5,
} as const;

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
  hangsOut: 0.4,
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

const G = GRASS_IN_PLACE;
const LIVES_WGSL = `
const TENDED = vec2f(0.0);

fn livesOn(place: Place) -> vec2f {
  return vec2f(clamp((${f(G.evenAt)} - place.damp) * ${f(G.thirsts)}, -1.0, 1.0), place.rich);
}

fn paintInPlace(thirst: f32) -> vec3f {
  return mix(vec3f(1.0), ${vec3(G.parched.tint)}, ${f(G.parched.by)} * max(thirst, 0.0)) * mix(vec3f(1.0), ${vec3(G.drenched.tint)}, ${f(G.drenched.by)} * max(-thirst, 0.0));
}
`;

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

const sharedOutWgsl = ({ staysWhole, isSpared }: GrassLayer): string => (staysWhole ? '1.0' : isSpared ? 'frame.tree.w' : `max(${TURF.leastShare}, frame.tree.w)`);

const DRAWN_IN = `mix(${f(TURF.leastReach)}, 1.0, frame.tree.w)`;
const reachesWgsl = ({ staysWhole }: GrassLayer): string => (staysWhole ? '1.0' : DRAWN_IN);

const swollenWgsl = ({ swells }: GrassLayer): string => (swells ? ` * mix(1.0, ${f(swells.widens)}, smoothstep(${f(swells.from)}, ${f(swells.to)}, fromBed))` : '');

const takesOverWgsl = ({ fillsIn }: GrassLayer): string => {
  const byBeing = `smoothstep(GROWS_FROM, GROWN_BY, fromBed / ${DRAWN_IN})`;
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

const C = BLADE_CLOSE;
const STEM_WGSL = `
struct Stem {
  root: vec3f,
  up: vec3f,
  bend: vec3f,
  height: f32,
  wide: f32,
  heap: f32,
  steep: f32,
}

fn stemAt(stem: Stem, level: f32) -> vec4f {
  let wide = stem.wide * (1.0 - level * level * ${f(C.tapers)});
  let deep = rootsReach(stem.steep, 0.5 * wide) * min(stem.height, 1.0);
  return vec4f(stem.root + bladeSpine(stem.up, stem.bend, level) * stem.height + stem.up * rootedLift(level, stem.heap, deep), wide);
}

fn stemSeen(stem: Stem, level: f32, curved: f32) -> vec4f {
  let own = stemAt(stem, level);
  if (SPLITS <= 1.0) {
    return own;
  }
  let joint = floor(level * SEGMENTS + 1e-3);
  let low = stemAt(stem, joint / SEGMENTS);
  let isLast = joint + 1.0 >= SEGMENTS;
  let high = stemAt(stem, min((joint + 1.0) / SEGMENTS, 1.0)) * vec4f(1.0, 1.0, 1.0, select(1.0, 0.0, isLast));
  let straight = mix(low, high, level * SEGMENTS - joint);
  let pointed = vec4f(own.xyz, min(own.w, stem.wide * (1.0 - level) * ${f(C.points)}));
  return mix(straight, pointed, curved);
}
`;

const HANGING_WGSL = `
fn hangingCorner(vertex: u32) -> vec2f {
  let corner = min(max(vertex, 1u) - 1u, 3u);
  return vec2f(f32(corner & 1u), f32(corner >> 1u)) * 2.0 - 1.0;
}

fn hangingOff(vertex: u32, toEye: vec3f, up: vec3f) -> vec3f {
  let right = normalize(cross(up, toEye) + eastOf(up) * 1e-4);
  let corner = hangingCorner(vertex);
  return right * corner.x + cross(toEye, right) * corner.y;
}

fn hangingWide(own: f32, fromLens: f32) -> f32 {
  let chance = fract(own * 3.17);
  let wide = mix(${f(C.hangs.metres[0])}, ${f(C.hangs.metres[1])}, fract(own * 7.77));
  return select(0.0, wide, chance < ${f(C.hangs.share)}) * (1.0 - smoothstep(1.4, 2.2, fromLens));
}
`;

const LEAF_WGSL = `
struct Leaf {
  grown: vec3f,
  outward: vec3f,
  across: vec3f,
  down: vec3f,
  aside: f32,
  close: f32,
  keel: f32,
  dew: Beads,
}

fn leafOf(in: BladeOut) -> Leaf {
  let threads = threadsOf(in.leaf.xy, 1.0);
  let runs = normalize(in.strand.xyz);
  let outward = cross(runs, normalize(in.normal));
  let across = outward * threads.acrossGoes.x + runs * threads.alongGoes.x;
  let down = outward * threads.acrossGoes.y + runs * threads.alongGoes.y;
  let aside = clamp(in.leaf.x / max(in.leaf.z, 1e-5), -1.0, 1.0);
  let close = stillSeen(${f(C.seenAs)}, length(threads.acrossGoes));
  let keel = (1.0 - smoothstep(0.4, 1.0, abs(aside) / ${f(C.keel.wide)})) * close;
  let own = fract(in.card.z * 5.71);
  var dew = dewOn(threads, floor(own * 512.0));
  let wet = step(own, ${f(C.wet.share)} - ${f(G.dewLess)} * in.card.x) * smoothstep(${f(C.wet.from)}, ${f(C.wet.from + 0.25)}, in.height);
  dew.covers *= wet;
  dew.silver *= wet * close;
  dew.foot *= wet;
  return Leaf(bladeGrown(Spot(in.world, across, down), threads), outward, across, down, aside, close, keel, dew);
}

fn leafNormal(leaf: Leaf, face: vec3f, front: bool) -> vec3f {
  if (leaf.close <= 0.0) {
    return face;
  }
  let folded = normalize(face - leaf.outward * (leaf.aside * ${f(C.folds)} * leaf.close * select(-1.0, 1.0, front)));
  return tippedBy(leaf.grown.yz, folded, leaf.across, leaf.down);
}

fn leafPaint(leaf: Leaf, in: BladeOut, rise: f32) -> vec3f {
  let own = fract(in.card.z * 9.13);
  let rim = leaf.aside * leaf.aside * leaf.aside * leaf.aside;
  let light = 1.0 + leaf.grown.x + ${f(C.keel.pale)} * leaf.keel + leaf.close * (${f(C.differs)} * (own - 0.5) - ${f(C.rim)} * rim);
  let dry = leaf.close * smoothstep(${f(C.dries.from)} - ${f(G.driesDown)} * max(in.card.x, 0.0) * own, 1.0, rise) * step(own, ${f(C.dries.share)} + ${f(G.driesMore)} * in.card.x);
  let dead = leaf.close * step(1.0 - own, ${f(G.dies)} * max(in.card.x, 0.0)) * smoothstep(0.0, 0.5, rise);
  let rooted = mix(vec3f(1.0), mix(${vec3(C.roots)}, vec3f(1.0), smoothstep(0.0, 0.7, rise)), leaf.close);
  return light * rooted * mix(vec3f(1.0), ${vec3(C.dries.tint)}, max(dry, dead));
}
`;

export function grassScatterWgsl(plan: PlanetPlan, layout: GrassLayout, soil: Soil = OPEN_LAND): string {
  const { layer } = layout;
  const dress = dressOf(plan);
  const sowing = soil.sowing(plan, layout);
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
${landPlaceWgsl(plan)}
${LIVES_WGSL}
${stripedEarthWgsl(plan.recipe)}
${SILK_WGSL}
${BLADE_STRUCT}
${sowing.params}@group(1) @binding(0) var<uniform> params: GrassParams;
@group(1) @binding(1) var<storage, read_write> blades: array<Blade, ${layout.maxBlades}>;
@group(1) @binding(2) var<storage, read_write> drawArgs: array<atomic<u32>, 4>;

${sowing.holds}
${GRASS_BEDS_WGSL}const FADED_BY = ${f(layer.fadeEnd)};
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

fn sow(id: vec3u, nth: u32) {
${sowing.finds}
  let traits = hash3(cell, SEED + 41u + SALT);
  let looks = hash3(cell, SEED + 42u + SALT);
  let rank = min(unitOf(looks >> 16u), 0.9999);
  let root = ${sowing.root};
  let away = fromBeds(root, params.reference.xyz, params.lens.xyz);
  if (away > FADED_BY * ${reachesWgsl(layer)} + SNAP || away < INNER * ${DRAWN_IN} || rank > scatteredShare(away)${sowing.under}) {
    return;
  }
${sowing.ground}
  if (unitOf(traits) > ${sowing.grows} * ${sharedOutWgsl(layer)}) {
    return;
  }
${soil.weather.known}${underCrownsWgsl(plan, layer)}${inGrovesWgsl(plan)}  let index = atomicAdd(&drawArgs[1], 1u);
  if (index >= MAX_BLADES) {
    atomicSub(&drawArgs[1], 1u);
    return;
  }
  let clump = clumpAt(root);
  let lives = ${sowing.lives};
  let stripes = stripesOn(root, direction, length(root) - PLANET_RADIUS, away, stripedShare(direction) * step(0.01, wild.z));
  let tallness = mix(unitOf(traits >> 16u), clump.y, ${f(M.clumpTallness)});
  let flat = direction * PLANET_RADIUS;
  let lie = silkLie(flat, direction, broad);
  let comb = vec4f(combedWay(flat, direction) * mix(${f(M.combs[0])}, ${f(M.combs[1])}, lie.mound), lie.shade);
  let heaped = mix(${f(M.moundTall[0])}, ${f(M.moundTall[1])}, lie.mound);
  let height = ${dress.height} * ${layer.tallness.toFixed(2)} * heaped * (1.0 + ${f(G.tall)} * lives.y)${sowing.lush};
  let turn = fract(clump.x + (unitOf(looks) - 0.5) * ${f(1 - M.clumpRules)} * 2.0) * 2.0 * PI;
  let facing = turn + floor(rank * ${f(GRASS.ranks)}) * 2.0 * PI;
  blades[index] = Blade(vec4f(root, height), vec4f(lie.ground, facing), vec4f(turfColor(root, biome, wild, turf, stripes, growthOn(root, vec3f(1.0), ${smoothedWgsl(plan.recipe.meadow, 'root')})) * mix(${vec3(plan.recipe.meadow.blades.deepClump)}, ${vec3(plan.recipe.meadow.blades.sunnyClump)}, mix(clump.y, unitOf(traits >> 8u), 0.35)) * paintInPlace(lives.x), sunAndThirst(known, lives.x)), comb);
}

@compute @workgroup_size(64)
fn scatter(@builtin(global_invocation_id) id: vec3u) {
  for (var nth = 0u; nth < ${sowing.rounds}u; nth++) {
    sow(id, nth);
  }
}
`;
}

export function grassDrawWgsl(plan: PlanetPlan, layout: GrassLayout, soil: Soil = OPEN_LAND): string {
  const { weather } = soil;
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
@group(1) @binding(0) var<storage, read> blades: array<Blade>;

const SEGMENTS = ${f(layer.segments ?? BLADE_SEGMENTS)};
override SPLITS: f32 = 1.0;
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
  @location(12) leaf: vec3f,${weather.more.carried}
}

${plantMotionWgsl(PLANT_GAITS.blade)}
${GRASS_BEDS_WGSL}
${GRASS_LEAN_WGSL}
${ROOTED_WGSL}
${HEAP_WGSL}
${thicknessWgsl(layer)}
${clumped ? '' : `${STEM_WGSL}${HANGING_WGSL}${THREADS_WGSL}${LIGHT_LAWS_WGSL}${DEW_WGSL}${grammarWgsl('bladeGrown', BLADE_GRAMMAR)}${LEAF_WGSL}`}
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
  let tall = (0.46 + 0.5 * chance) * (1.0 - 1.8 * centre * centre);
  let rise = card.y / tall;
  let splay = (fract(chance * 7.31) - 0.5) * 0.95 * rise;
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
  let fromBed = fromBeds(root, frame.centre.xyz, frame.camera.xyz);
  let fromLens = distance(root, frame.camera.xyz);
  let nearWalker = (1.0 - smoothstep(FADE_START, FADE_END, fromBed / ${reachesWgsl(layer)}))${clumped ? ` * ${takesOverWgsl(layer)}` : ''};
  let nearCamera = 1.0 - smoothstep(CAMERA_FADE_START, CAMERA_FADE_END, fromLens);
  let fade = nearWalker * nearCamera * select(1.0, 0.0, openedAt(root));
  let rank = floor(blade.ground.w / (2.0 * PI)) * ${f(1 / GRASS.ranks)};
  let stands = ${layer.thinning ? `1.0 - smoothstep(0.0, ${f(GRASS.shrinksWithin - 1 / GRASS.ranks)}, rank - thickness(fromBed))` : '1.0'};
  let toEye = normalize(frame.camera.xyz - root);
  let height = blade.root.w * fade * stands * keptUnderGiant(press)${facedWgsl(layer)}${clumped ? '' : ` * (1.0 - ${GRASS.trampledShare} * trampledAt(root))`};
  let last = u32(SEGMENTS * SPLITS) * 2u;
  let corner = select(min(vertex, last), select(vertex, last, vertex == 2u), CASTS);
  let level = min(f32(corner / 2u), SEGMENTS * SPLITS) / (SEGMENTS * SPLITS);
  let tip = corner == last;
  let side = select(select(-0.5, 0.5, (corner & 1u) == 1u), 0.0, tip);
  let east = eastOf(up);
  let north = cross(up, east);
  let flow = tangentPart(${weather.air}, up);
  let toCamera = tangentPart(frame.camera.xyz - root, up);
  let turned = east * cos(blade.ground.w) + north * sin(blade.ground.w);
  let facing = ${clumped ? 'cardFacing(cross(up, toCamera), turned, dot(toEye, up))' : 'turned'};
  let wave = windWave(root, frame.camera.w);
  let bow = fract(blade.ground.w * 13.7);
  let lean = cross(up, facing) * mix(${f(M.leans[0])}, ${f(M.leans[1])}, bow * bow);
  let blown = leanInWind(flow, frame.camera.w, blade.ground.w, wave)${clumped ? '' : ' + partFrom(frame.walker.xyz, root, up)'}${clumped ? '' : ` + lean * ${f(M.ownLean)}`} + blade.comb.xyz + tangentPart(blade.ground.xyz, up) * ${f(M.hangsOut)};
  let bend = leanSeen(blown, toEye, up, wave, fract(blade.ground.w * 5.1));
  let width = BLADE_WIDTH${clumped ? swollenWgsl(layer) : ` * ${layer.thinning ? `mix(1.0, ${f(layer.thinning.widens)}, thinned(fromBed))` : '1.0'} * mix(${f(TURF.widest)}, ${f(TURF.wide)}, frame.tree.w)${layer.slims ? ` * mix(${f(layer.slims.to)}, 1.0, smoothstep(${f(layer.slims.within)}, ${f(layer.slims.by)}, distance(root, frame.camera.xyz)))` : ''}`};
  let heap = heapUnder(blade.comb.xyz) * min(height / max(blade.root.w, 1e-3), 1.0);
  let steep = steepnessOf(blade.ground.xyz, up);
${clumped ? `  let deep = rootsReach(steep, 0.5 * width) * min(height, 1.0);
  let world = root + bladeSpine(up, bend, level) * height + up * rootedLift(level, heap, deep) + facing * side * width;` : `  let spreads = ${BLADE_SPREADS};
  let point = stemSeen(Stem(root, up, bend, height, width, heap, steep), level, ${layer.curves ? `select(0.0, 1.0 - smoothstep(${f(layer.curves.from)}, ${f(layer.curves.to)}, fromLens), SPLITS > 1.0)` : '0.0'});
  let wide = point.w;
  let hangs = !CASTS && SPLITS > 1.0 && vertex > last + 1u;
  let world = point.xyz + select(spreads * side * wide, hangingOff(vertex - last - 2u, toEye, up) * hangingWide(blade.ground.w, fromLens), hangs);`}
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
  out.sky = ${weather.sky};${weather.more.worked}
  out.height = level;
  out.fade = fade;
  out.card = vec3f(${clumped ? 'side' : 'thirstOf(blade)'}, level, blade.ground.w);
  out.lean = vec4f(bend, max(gustOf(flow), wave * smoothstep(0.5, 5.0, length(flow))));
  out.strand = vec4f(tangent, blade.comb.w);
  out.leaf = ${clumped ? 'vec3f(0.0)' : 'select(vec3f(side * wide, level * height, 0.5 * wide) * vec3f(length(spreads), 1.0, length(spreads)), vec3f(hangingCorner(vertex - last - 2u), -1.0), hangs)'};
  return out;
}

@fragment
fn bladeFragment(in: BladeOut, @builtin(front_facing) front: bool) -> @location(0) vec4f {
${clumped ? '' : '  let leaf = leafOf(in);\n'}  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - in.world);
  ${clumped ? '' : `if (in.leaf.z < 0.0) {
    if (dot(in.leaf.xy, in.leaf.xy) > 1.0) {
      discard;
    }
    let up = normalize(in.world);
    let right = normalize(cross(up, view) + eastOf(up) * 1e-4);
    return vec4f(dropLit(in.leaf.xy, right, cross(view, right), view, Around(up, sun, in.sunned, in.sky, in.look * (in.sky + in.sunned * 0.35))), 1.0);
  }
  `}${clumped ? `let tuft = tuftRise(in.card);
  if (tuft < 0.0) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let rise = max(tuft, ${f(M.crownFromAbove)} * smoothstep(${f(M.ownTurnFromAbove[0])}, ${f(M.ownTurnFromAbove[1])}, dot(view, in.ground)));` : 'let rise = in.height;'}
  let faceNormal = select(-in.normal, in.normal, front);
  let n = normalize(mix(${clumped ? 'faceNormal, in.ground, GROUND_LIGHT' : `leafNormal(leaf, faceNormal, front), in.ground, mix(GROUND_LIGHT, ${f(C.groundLight)}, leaf.close)`}));
  let hidden = ${settledShadeWgsl(plan.recipe.meadow, 'in.strand.w', 'in.world')} * (1.0 - ${f(M.shadeClearsBy)} * smoothstep(0.3, 1.0, rise));
  let sunLight = in.sunned * (1.0 - ${f(M.shadeHolds)} * hidden);
  let base = in.look;
  let shaded = ${dress.shaded};
  let albedo = mix(base * 0.8, shaded, smoothstep(0.0, 0.6, in.fade))${clumped ? '' : ' * leafPaint(leaf, in, rise)'};
  let wrap = clamp((dot(n, sun) + 0.3) / 1.3, 0.0, 1.0);
  let translucency = ${dress.backlight};
  let ambient = in.sky * (0.3 + 0.5 * rise) * (1.0 - ${f(M.shadeOnSky)} * hidden);
  let tilted = normalize(in.ground + in.lean.xyz * GLINT_TILT);
  let glint = pow(clamp(dot(tilted, normalize(sun + view)), 0.0, 1.0), 18.0) * GLINT * (0.35 + 1.65 * in.lean.w) * rise * rise;
  let moonUp = ${weather.moonUp};
  let moon = normalize(frame.moon.xyz + in.ground * 1e-4);
  let along = dot(normalize(in.strand.xyz), normalize(select(sun, moon, moonUp > 0.0) + view));
  let across = 1.0 - along * along;
  let byNight = mix(vec3f(1.0), ${vec3(TURF_NIGHT.tint)}, moonUp);
  let gloss = pow(max(across, 0.0), ${f(M.glossTight)}) * rise * rise;
  let moonlit = ${f(M.moonSheen)} * gloss * moonUp * smoothstep(0.0, 0.2, dot(in.ground, moon));
  let silk = (${f(M.sheen)} * pow(max(across, 0.0), ${f(M.sheenTight)}) * rise * rise + ${f(M.gloss)} * gloss) * wrap * (1.0 - hidden) * mix(0.35, 1.5, fract(in.card.z * 5.3)) * ${vec3(M.sheenTint)};
  let color = albedo * (sunLight * (wrap + translucency + glint) + ambient * byNight * (1.0 + moonlit)) + sunLight * silk * (0.25 + 0.75 * albedo)${clumped ? '' : ` + sunLight * (leaf.close * ${f(C.gleam.bright)} * (1.0 - hidden) * pow(max(dot(n, normalize(sun + view)), 0.0), ${f(C.gleam.tight)}))`}${weather.more.seen};
${clumped ? '' : `  let silvered = mix(color, in.sky + sunLight * wrap * 0.3, clamp(leaf.dew.silver * ${f(DEW.silvers)}, 0.0, 1.0));
  let beaded = beadLit(leaf.dew, leaf.outward, normalize(in.strand.xyz), faceNormal, view, Around(in.ground, sun, sunLight, in.sky, color));
`}  return vec4f(${clumped ? 'color' : `mix(silvered * (1.0 - ${f(DEW.foot.dark)} * leaf.dew.foot), beaded, leaf.dew.covers)`}, 1.0);
}
`;
}
