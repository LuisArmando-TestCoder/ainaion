/** @central The look of the land of stone roots. All light comes from the mist, brightest below and far ahead, so stone stands dark before it and every farther arch is paler than the one in front. Moss and lawns take the faces that look up. Close up the stone has grain; far off the mist has already taken it. */
import { marchStepsWgsl } from '../../math/march-steps.ts';
import { STREWN_YIELDS } from '../../mesh/roots/root-load.ts';
import { ROOTS_WIND } from '../../world/roots/roots-wind.ts';
import { metresAtPass } from '../../world/roots/pass-metres.ts';
import { BLACK_HOLE_WGSL } from '../../world/black-hole.ts';
import { FRAME } from '../frame-layout.ts';
import { defineStruct } from '../struct-layout.ts';
import { planRoots } from '../../world/roots/root-plan.ts';
import { GORGE } from '../../world/roots/gorge.ts';
import { MOUTH } from '../../world/roots/rift-mouth.ts';
import { NEAR_LAMPS } from '../../world/near-lamps.ts';
import { JUNGLE_LAND } from '../../world/roots/jungle.ts';
import { FAR_PLAIN, PLATEAU_BALL, RIFT_FRAME, RIFT_SALT } from '../../world/roots/salar.ts';
import { OVER_WATER } from '../../world/roots/over-water.ts';
import { WORLD_WGSL } from '../../world/world.wgsl.ts';
import { coastReadWgsl } from '../coast-bake.ts';
import { ROOT_SPACE } from '../../world/roots/root-space.ts';
import { ROOT_STONE } from '../../world/roots/root-shape.ts';
import { LAND_REACHES_IN_WGSL } from '../../world/planets/voluna.ts';
import { ALOFT, SEEN_UNTIL } from '../../world/roots/surface-light.ts';
import { mirroredRayWgsl, SALT_MIRROR } from './salt-mirror.wgsl.ts';
import { HAZE_BELT } from '../../world/roots/floating.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { PLANET } from '../../world/terrain-params.ts';
import { MIST, PLATEAU_LAWN, VOLUNA_CROWNS, VOLUNA_CLOUDS, VOLUNA_SKY } from '../../world/planets/voluna.ts';
import { type CloudShellPlaces, cloudscapeFarWgsl } from './cloudscape.wgsl.ts';
import { RIFT_HAZE } from '../../world/roots/rift-haze.ts';
import { LAND_FOG_WGSL } from './land-fog.wgsl.ts';
import { RIFT_HAZE_PAINT_WGSL, RIFT_HAZE_WGSL } from './rift-haze.wgsl.ts';
import { GREAT_CAVE_WGSL, GREAT_CAVE_LOOK, GREAT_MIST_WGSL } from './great-cave.wgsl.ts';
import { FINE_SKIN_WGSL } from './fine-skin.wgsl.ts';
import { FAR_CAVE_LOOK, FAR_CAVE_WGSL } from './far-cave.wgsl.ts';
import { FAR_TEMPLE_WGSL } from './far-temple.wgsl.ts';
import { CAVE_LAWN, CAVE_ROCK_LOOK, CAVE_WALL_WGSL, FIRST_CAVE_WGSL, MOSS_ROUND_WGSL, MOUTH_DAY_WGSL } from './cave-wall.wgsl.ts';
import { groundLitWgsl, type SunLookupPlaces } from './ground-lit.wgsl.ts';
import { shadedWgsl } from './biome.wgsl.ts';
import { bareLandWgsl } from './bare-land.wgsl.ts';
import { standaloneWgsl } from './standalone.wgsl.ts';
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { SALT_FRINGE } from '../../world/salt-fringe.ts';
import { SALT_GROUND, SALT_GROUND_WGSL, SALT_MARK_WGSL } from './salt-ground.wgsl.ts';
import { BEING_MARK } from './being-mark.wgsl.ts';
import { VOID_MARK_WGSL } from './void-figure.wgsl.ts';
import { GROUND_VEIL_WGSL, SIGHT_VEIL_WGSL } from './sight-veil.wgsl.ts';
import { JUNGLE_WOOD } from './jungle-wood.ts';
import { CUT_WGSL } from './cut.wgsl.ts';
import { layeredWgsl, ROOT_STONE_GRAMMAR, ROOT_STONE_LONG } from '../../mappings/textures/index.ts';
import { airShare } from '../../world/atmosphere.ts';
import { EVENING_SKY, EVENING_SKY_WGSL } from '../../world/evening-sky.ts';
import { nightWgsl } from '../../world/night-light.ts';
import { airMarchWgsl } from './air-march.wgsl.ts';
import { bridgeAirWgsl } from './bridge-light.wgsl.ts';
import { ATMOSPHERE_LOOKUP_WGSL, ATMOSPHERE_MEDIA_WGSL } from './atmosphere.wgsl.ts';
import { skyWgsl } from './common.wgsl.ts';
import { giantSkyWgsl } from './giant-sky.wgsl.ts';
import { giantWeatherReadWgsl } from './giant-weather.wgsl.ts';
import { nearLampsWgsl, landGrowthWgsl, MATERIALS, MATERIALS_WGSL, overWaterWgsl, STILL_WATER_WGSL, STILL_WATERS, stillWater, wornWaterWgsl } from '../../techniques/index.ts';
import { STARS_WGSL } from './heavens.wgsl.ts';
import { INTERLEAVED_WGSL, SCREEN_WGSL } from './screen.wgsl.ts';
import { ringsWgsl, SKY } from './sea-surface.wgsl.ts';
import { TREE_SHADE_LENSES, TREE_SHADE_WGSL } from './tree-shade.wgsl.ts';
import { GRAIN_AT_WGSL } from './grain-at.wgsl.ts';
import { f, LUMA, vec3 } from './wgsl-values.ts';
import { HOTEL } from '../../world/hotel/hotel-measures.ts';
import { HOTELS } from '../../world/hotel/hotels.ts';
import { WINDOW_SHAPE } from '../../world/roots/window-shape.ts';
import { turfOf } from '../../world/turf-plan.ts';
import { turfGroundWgsl } from './turf-ground.wgsl.ts';
import { CHORD, chordIn } from '../../world/roots/chord.ts';

const HOTEL_WINDOWS = HOTELS.reduce((sum, { windows }) => sum + windows.length, 0);

export const ROOTS_FRAME = defineStruct('RootsFrame', [
  { name: 'up', type: 'vec4f' },
  { name: 'across', type: 'vec4f' },
  { name: 'inward', type: 'vec4f' },
  { name: 'eye', type: 'vec4f' },
  { name: 'being', type: 'vec4f' },
  { name: 'sunWay', type: 'vec4f' },
  { name: 'sunAcross', type: 'vec4f' },
  { name: 'sunlight', type: 'vec4f' },
  { name: 'skyFill', type: 'vec4f' },
  { name: 'caveDay', type: 'vec4f' },
  { name: 'lamps', type: `array<vec4f, ${NEAR_LAMPS.most}>` },
  { name: 'pierced', type: `array<vec4f, ${HOTEL_WINDOWS}>` },
]);

export const PIERCED = { deep: 4, frame: 0.5, within: 3, gate: { before: 0.12, behind: 3 } } as const;

const { half: PORCH, from: PORCH_FROM, to: PORCH_TO } = HOTEL.porch;

export const PIERCED_WGSL = `
fn isByGate(off: vec3f, side: f32) -> bool {
  let ahead = off.x * side;
  return abs(off.z) < ${f(PORCH)} && ahead > -${f(PIERCED.gate.before)} && ahead < ${f(PIERCED.gate.behind)} && off.y > ${f(PORCH_FROM)} && off.y < ${f(PORCH_TO)};
}

fn isPierced(local: vec3f) -> bool {
  if (!(${HOTELS.map(({ ball, inRift }) => `distance(local, ${vec3([...inRift(ball.centre)])}) < ${f(ball.radius + PIERCED.within)}`).join(' || ')})) {
    return false;
  }
  if (${HOTELS.map(({ site: { side, sill } }) => `isByGate(local - ${vec3([...sill])}, ${f(side)})`).join(' || ')}) {
    return true;
  }
  for (var nth = 0; nth < ${HOTEL_WINDOWS}; nth++) {
    let opening = roots.pierced[nth];
    if (opening.w <= 0.0) {
      break;
    }
    let off = (local - opening.xyz) / opening.w;
    let beside = length(vec2f(off.z, max(off.y - ${f(WINDOW_SHAPE.tall - WINDOW_SHAPE.half)}, 0.0)));
    if (beside < ${f(WINDOW_SHAPE.half + PIERCED.frame * WINDOW_SHAPE.stone)} && off.y > -${f(PIERCED.frame * WINDOW_SHAPE.sill.tall)} && abs(off.x) * opening.w < ${f(PIERCED.deep)}) {
      return true;
    }
  }
  return false;
}
`;

export const ROOTS_LOOK = {
  lamps: { onStone: 0.08, onGrass: 0.45 },
  stone: [0.058, 0.074, 0.086],
  seam: [0.1, 0.132, 0.15],
  wood: { ...JUNGLE_WOOD.wood, greys: 0.045, middle: 1.1, swings: 1.1, thriftiest: 2.5, alongZ: [0.3, 0.7] },
  moss: CAVE_LAWN.moss,
  lawn: PLATEAU_LAWN.ground,
  mossFrom: 0.38,
  mossTo: 0.72,
  mist: { deep: [0.74, 0.97, 1.06], high: [0.2, 0.34, 0.43], dark: [0.07, 0.1, 0.11], darkFrom: [40, 260], moonlit: [0.42, 0.85, 1.15], metres: 140, thickens: 62, clearNear: 34, wisps: 0.75, wispMetres: 46 },
  light: [0.12, -0.62, 0.77],
  salt: { slack: { metres: 0.02, perMetre: 0.0012 }, fillsInland: [0, 14], fillsOver: 0.06, wader: { within: [0.6, 1], overBed: [0.02, 0.12] }, rings: 2.4 },
  wet: { damp: [0.42, 0.68], metres: 19, darkens: 0.72, mossy: 0.3, smoothest: 0.4, reflects: 0.7 },
  sun: { wallsGive: 36, castBy: [95, 140], soft: 0.3, archGaps: 27, archesHide: 0.75, lowest: 0.14, onSalt: 0.55, onGrass: 0.62, opens: [110, 10] },
  rays: { march: { whole: 90, least: 3, most: 16 }, reach: 150, settlesOver: 172, tall: 15, goneByTalls: 4.6, thick: 0.0062, below: 0.0036, around: 0.05, toward: 0.95, narrow: 7 },
  crowns: { leafLifts: 0.7, sky: VOLUNA_CROWNS.sky, rays: 0.034, looks: 3, reach: 90, haze: { metres: 105, light: [0.062, 0.066, 0.05], dims: 0.8, clears: 0.55, takesSun: { evenly: 0.45, toward: [-0.2, 0.8] } } },
  far: { glows: 1.6, cloud: [0.8, 0.84, 0.9], air: [0.24, 0.5, 1], airTall: 130, mistFrom: MIST.settlesUnder, solidsUntil: 0.4, pixel: 0.0012, landFrom: 200, landTo: 320 },
  edge: { over: JUNGLE_LAND.thinsToEdge.over, ragged: JUNGLE_LAND.thinsToEdge.ragged, patch: JUNGLE_LAND.thinsToEdge.patch },
  belt: { steps: 9, thick: 0.0085, dark: [0.018, 0.03, 0.07], glows: [[0.05, 0.42, 0.5], [0.42, 0.1, 0.55]], gain: 0.5, sunlit: 0.035, grain: 0.0062 },
  jove: VOLUNA_SKY,
  carved: { rises: [-140, 24], ragged: 34, patch: 60, byMouth: [4, 24] },
  underground: { day: 1.5 },
  fromAbove: { risen: [GORGE.rim + 5, GORGE.rim + 120], thins: 0.7, lip: [-2, 8], plainFrom: [MOUTH.lip, 3 * MOUTH.lip], farLand: [140, 320] },
  lowAir: { upTo: [0.03, 0.4], toward: [0, 0.8], most: 0.45 },
  groundHaze: { from: [45, 230], tall: [3, 13], patch: 38, most: 0.62, light: 0.85 },
} as const;

const { mist, jove } = ROOTS_LOOK;
const PASS = planRoots().pass;
const PASS_AHEAD = PASS[2];

const EDGE = ROOTS_LOOK.edge;
const chord = chordIn(RIFT_FRAME);
const STONE = ROOT_STONE.bounds;


export const BY_THE_SALT_WGSL = coastReadWgsl(RIFT_SALT, 'saltCoast', 'grainSampler');
export const NO_SALT_WGSL = `
fn saltOn(direction: vec3f) -> f32 {
  return 0.0;
}

fn saltInland(direction: vec3f) -> f32 {
  return ${f(SALT_FRINGE.dry[1])};
}
`;

export const ROOTS_WORLD_WGSL = `
const FLAT_WITHIN = ${f(ROOT_SPACE.round[0])};
const ROUND_FROM = ${f(ROOT_SPACE.round[1])};
fn spreadAt(turn: f32) -> f32 {
  let round = smoothstep(FLAT_WITHIN, ROUND_FROM, turn);
  return tan(min(turn, ROUND_FROM)) * (1.0 - round) + turn * round;
}

fn rootsWorld(local: vec3f) -> vec3f {
  let out = length(local.xz) / roots.up.w;
  if (out < ${f(Math.tan(ROOT_SPACE.round[0]))}) {
    return normalize(roots.up.xyz * roots.up.w + roots.across.xyz * local.x + roots.inward.xyz * local.z) * (roots.up.w + local.y);
  }
  var turn = out;
  if (out < ROUND_FROM) {
    var low = FLAT_WITHIN;
    var high = ROUND_FROM;
    for (var halving = 0; halving < 14; halving++) {
      let middle = 0.5 * (low + high);
      let isShort = spreadAt(middle) < out;
      low = select(low, middle, isShort);
      high = select(middle, high, isShort);
    }
    turn = 0.5 * (low + high);
  }
  let level = local.xz / (out * roots.up.w);
  return (roots.up.xyz * cos(turn) + (roots.across.xyz * level.x + roots.inward.xyz * level.y) * sin(turn)) * (roots.up.w + local.y);
}
`;

export const rootsCommonWgsl = (salt: string): string => `
${FRAME.wgsl}
${ROOTS_FRAME.wgsl}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<uniform> roots: RootsFrame;
@group(0) @binding(2) var grain: texture_3d<f32>;
@group(0) @binding(3) var grainSampler: sampler;
@group(0) @binding(5) var windField: texture_2d<f32>;
@group(0) @binding(6) var saltCoast: texture_2d<f32>;
@group(0) @binding(7) var grit: texture_3d<f32>;
@group(0) @binding(4) var lumps: texture_3d<f32>;
@group(0) @binding(11) var<uniform> treeShadeLens: TreeShadeLens;
@group(0) @binding(12) var treeShadeMap: texture_depth_2d_array;
@group(0) @binding(13) var treeShadeSampler: sampler_comparison;
${TREE_SHADE_LENSES.wgsl}
${TREE_SHADE_WGSL}
${CUT_WGSL}
${salt}
${WIND_WGSL}
fn rootsWind(local: vec3f) -> vec3f {
  let centre = frame.windCentre.xyz;
  let over = normalize(roots.up.xyz * roots.up.w + roots.across.xyz * local.x + roots.inward.xyz * local.z);
  let flow = windOver(normalize(centre + (over - centre) * ${f(ROOT_SPACE.radius / PLANET.radius)}));
  return vec3f(dot(flow, roots.across.xyz), 0.0, dot(flow, roots.inward.xyz)) * ${f(ROOTS_WIND.gain)} * mix(${f(ROOTS_WIND.inRift)}, 1.0, smoothstep(${f(GORGE.rim - ROOTS_WIND.sinks)}, ${f(GORGE.rim)}, local.y));
}

${ROOTS_WORLD_WGSL}
fn rootsTurned(way: vec3f) -> vec3f {
  return roots.across.xyz * way.x + roots.up.xyz * way.y + roots.inward.xyz * way.z;
}

fn rootsLocal(world: vec3f) -> vec3f {
  let far = length(world);
  let toward = rootsWay(world / far);
  if (toward.y > ${f(Math.cos(ROOT_SPACE.round[0]))}) {
    return vec3f(toward.x / toward.y * roots.up.w, far - roots.up.w, toward.z / toward.y * roots.up.w);
  }
  let spot = toward.xz / max(length(toward.xz), 1e-6) * spreadAt(acos(clamp(toward.y, -1.0, 1.0))) * roots.up.w;
  return vec3f(spot.x, far - roots.up.w, spot.y);
}

fn rootsWay(way: vec3f) -> vec3f {
  return vec3f(dot(way, roots.across.xyz), dot(way, roots.up.xyz), dot(way, roots.inward.xyz));
}

${GRAIN_AT_WGSL}

fn grittyAt(p: vec3f) -> f32 {
  return clamp(0.5 + 0.6 * textureSampleLevel(grit, grainSampler, p, 0.0).w, 0.0, 1.0);
}

fn mistToward(way: vec3f) -> vec3f {
  let low = (1.0 - smoothstep(-0.55, 0.75, way.y));
  let ahead = 0.5 + 0.5 * dot(way, ${vec3([...ROOTS_LOOK.light])});
  return mix(${vec3([...mist.high])}, ${vec3([...mist.deep])}, low) * (0.72 + 0.42 * ahead) * roots.across.w * mix(vec3f(1.0), mix(${vec3([...mist.moonlit])}, vec3f(1.0), smoothstep(0.1, 0.4, roots.across.w)), roots.inward.w);
}

fn litByMist(n: vec3f, open: f32) -> vec3f {
  let behind = max(0.25 + 0.75 * dot(n, ${vec3([...ROOTS_LOOK.light])}), 0.0);
  return (mistToward(n) * 0.62 + ${vec3([...mist.deep])} * behind * 0.55 * roots.across.w) * mix(0.22, 1.0, open * open);
}

${nearLampsWgsl('roots.lamps')}
fn gapsBefore(local: vec3f, metres: f32) -> f32 {
  let q = vec2f(dot(local, roots.sunAcross.xyz), dot(local, cross(roots.sunWay.xyz, roots.sunAcross.xyz))) * 6.2831853 / metres;
  let weave = sin(q.x + 1.7 * sin(q.y * 0.53 + 0.4)) + sin(q.y * 1.13 + 1.4 * sin(q.x * 0.41)) + 0.6 * sin((q.x + q.y) * 2.3 + sin(q.x * 1.7));
  return smoothstep(-0.15, 0.95, weave);
}

fn stoneCasts(local: vec3f) -> f32 {
  return treeShadeLens.middle.w * (1.0 - smoothstep(${ROOTS_LOOK.sun.castBy.map(f).join(', ')}, distance(local, roots.eye.xyz)));
}

fn sunInGorge(local: vec3f) -> f32 {
  let sun = roots.sunWay.xyz;
  if (roots.sunlight.w <= 0.0 || sun.y <= 0.0) {
    return 0.0;
  }
  if (farShare(local) > 0.0) {
    return sunInDoline(local);
  }
  let lean = sun.xz / max(sun.y, ${f(ROOTS_LOOK.sun.lowest)});
  let onTop = smoothstep(${f(GORGE.rim - 14)}, ${f(GORGE.rim - 8)}, local.y);
  let casts = stoneCasts(local);
  let leaves = abs(local.x + lean.x * max(${f(GORGE.rim)} - local.y, 0.0)) - ${f(ROOTS_LOOK.sun.wallsGive)} * casts;
  let walls = mix(1.0 - smoothstep(${f(GORGE.half - 18)}, ${f(GORGE.half + 14)}, leaves), 1.0, onTop);
  if (walls <= 0.0) {
    return 0.0;
  }
  let hidden = ${f(ROOTS_LOOK.sun.archesHide)} * smoothstep(${f(GORGE.rim)}, ${f(GORGE.rim - 60)}, local.y) * (1.0 - casts);
  if (hidden <= 0.0) {
    return walls;
  }
  return walls * mix(1.0, gapsBefore(local, ${f(ROOTS_LOOK.sun.archGaps)}), hidden);
}

fn metresToBall(direction: vec3f, radius: f32) -> f32 {
  let along = dot(frame.camera.xyz, direction);
  let far = length(frame.camera.xyz);
  let inside = along * along - (far - radius) * (far + radius);
  return select(-1.0, -along - sqrt(max(inside, 0.0)), inside > 0.0 && along < 0.0 && far > radius);
}

fn metresInBox(spot: vec2f) -> f32 {
  let out = abs(spot - vec2f(${f((STONE.min[0] + STONE.max[0]) / 2)}, ${f((STONE.min[2] + STONE.max[2]) / 2)})) - vec2f(${f((STONE.max[0] - STONE.min[0]) / 2)}, ${f((STONE.max[2] - STONE.min[2]) / 2)});
  return -max(out.x, out.y);
}

fn sunAt(local: vec3f) -> f32 {
  let softly = ${f(ROOTS_LOOK.sun.soft)} * smoothstep(${f(GORGE.rim)}, ${f(GORGE.rim - 30)}, local.y);
  let reaches = sunInGorge(local);
  if (reaches <= 0.0) {
    return 0.0;
  }
  return reaches * treeShadeWithin(rootsWorld(local + roots.sunWay.xyz * ${f(ROOTS_LOOK.crowns.leafLifts)}), softly);
}

fn sunHued(light: vec3f, way: vec3f) -> vec3f {
  let share = mix(${f(ROOTS_LOOK.crowns.haze.takesSun.evenly)}, 1.0, smoothstep(${ROOTS_LOOK.crowns.haze.takesSun.toward.map(f).join(', ')}, dot(way, roots.sunWay.xyz))) * step(1e-4, roots.sunlight.w);
  return mix(light, dot(light, ${LUMA}) * roots.sunlight.rgb / max(dot(roots.sunlight.rgb, ${LUMA}), 1e-4), share);
}

fn skyOver(local: vec3f) -> f32 {
  return smoothstep(${f(GORGE.rim - ROOTS_LOOK.sun.opens[0])}, ${f(GORGE.rim - ROOTS_LOOK.sun.opens[1])}, local.y);
}

fn skyLeft(local: vec3f) -> f32 {
  if (local.y < ${f(GORGE.rim - 14)}) {
    return 1.0;
  }
  return mix(1.0, skyUnderCrowns(rootsWorld(local), ${f(ROOTS_LOOK.crowns.sky)}), smoothstep(${f(GORGE.rim - 14)}, ${f(GORGE.rim - 8)}, local.y));
}

fn litFromAbove(n: vec3f, local: vec3f, open: f32, sunned: f32) -> vec3f {
  return roots.sunlight.rgb * max(dot(n, roots.sunWay.xyz), 0.0) * sunned + roots.skyFill.rgb * (0.5 + 0.5 * n.y) * skyOver(local) * open * skyLeft(local);
}

fn turfAt(local: vec3f, level: f32, speckle: f32) -> vec3f {
  return mix(${vec3([...ROOTS_LOOK.moss])}, ${vec3([...ROOTS_LOOK.lawn])}, level) * (0.45 + 1.1 * speckle) * (0.6 + 0.8 * grittyAt(local * 0.03 + 0.3));
}

${GREAT_CAVE_WGSL}
${FAR_CAVE_WGSL}
${MOSS_ROUND_WGSL}
${MOUTH_DAY_WGSL}
fn fromMouth(local: vec3f) -> vec3f {
  return (local - ${vec3([...PASS])}) * ${vec3([...metresAtPass(PASS)])};
}

fn byMouth(fromDoor: vec3f) -> f32 {
  return 1.0 - smoothstep(${f(ROOTS_LOOK.carved.byMouth[0])}, ${f(ROOTS_LOOK.carved.byMouth[1])}, length(fromDoor));
}

fn saltAt(spot: vec2f) -> f32 {
  return saltOn(normalize(vec3f(spot.x, roots.up.w, spot.y)));
}

fn saltInlandAt(spot: vec2f) -> f32 {
  return saltInland(normalize(vec3f(spot.x, roots.up.w, spot.y)));
}

fn underBeing(local: vec3f) -> f32 {
  let apart = local - roots.being.xyz;
  return 1.0 - 0.55 * exp(-dot(apart.xz, apart.xz) * 7.0) * (1.0 - smoothstep(0.0, 1.4, abs(apart.y)));
}
`;

export const ROOTS_COMMON_WGSL = rootsCommonWgsl(BY_THE_SALT_WGSL);

const meadowShadeWgsl = ({ recipe: { meadow }, seed }: PlanetPlan): string => standaloneWgsl('meadowShade', ['meadowShade'], `
${GRADIENT_NOISE_WGSL}
const SEED: u32 = ${seed >>> 0}u;
${landGrowthWgsl(undefined)}
fn meadowShade(p: vec3f) -> vec3f {
  let grown = growthOn(p, vec3f(0.0), 0.0);
  return vec3f(1.0)${meadow.shades ? shadedWgsl(meadow.shades) : ''};
}
`);

export const rootsStoneWgsl = (beyond: PlanetPlan): string => `
${ROOTS_COMMON_WGSL}
${SIGHT_VEIL_WGSL}
${GROUND_VEIL_WGSL}
${PIERCED_WGSL}
${groundLitWgsl(beyond, ROOTS_SUN_LOOKUP)}
${meadowShadeWgsl(beyond)}
${GRADIENT_NOISE_WGSL}
${LAND_REACHES_IN_WGSL}
${FIRST_CAVE_WGSL}
${MATERIALS_WGSL}
${CAVE_WALL_WGSL}
${FAR_TEMPLE_WGSL}
${turfGroundWgsl(turfOf(beyond))}
const FILM_RADIUS = ${f(ROOT_SPACE.radius + FAR_PLAIN)};
struct StoneOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) normal: vec3f,
  @location(3) open: f32,
  @location(4) knows: vec4f,
}

struct SkinKnows {
  seen: LightSeen,
  yields: f32,
  overWater: f32,
  bearsGrass: f32,
}

${overWaterWgsl(OVER_WATER).trim()}

fn strewnTold(packed: vec4f) -> vec4f {
  let isStrewn = abs(packed.z * 255.0 - ${f(STREWN_YIELDS)}) < 0.5;
  return vec4f(packed.xy, select(packed.z, -1.0, isStrewn), packed.w);
}

fn skinKnows(told: vec4f) -> SkinKnows {
  return SkinKnows(LightSeen(told.x, told.y), max(told.z, 0.0), overWaterOf(told.w), step(0.0, told.z));
}

@vertex
fn stoneVertex(@location(0) at: vec3f, @location(1) normal: vec4f, @location(2) knows: vec4f) -> StoneOut {
  let world = rootsWorld(at);
  return StoneOut(frame.viewProjection * vec4f(world, 1.0), world, at, normal.xyz, normal.w * 0.5 + 0.5, strewnTold(knows));
}

${FINE_SKIN_WGSL}
@vertex
fn finelyVertex(@location(0) step: vec4u, @builtin(instance_index) triangle: u32) -> StoneOut {
  let spot = finelyAt(step, triangle);
  let world = rootsWorld(spot.pushed);
  return StoneOut(frame.viewProjection * vec4f(world, 1.0), world, spot.flat.at, spot.flat.normal.xyz, spot.flat.normal.w * 0.5 + 0.5, strewnTold(spot.flat.knows));
}

${SALT_GROUND_WGSL}
${SALT_MARK_WGSL}
${layeredWgsl('stoneRootGrown', ROOT_STONE_GRAMMAR)}
struct RootGrown {
  tone: vec3f,
  leans: vec3f,
}

fn rootGrown(lying: Spot, n: vec3f, pixel: f32) -> RootGrown {
  let alongZ = smoothstep(${f(ROOTS_LOOK.wood.alongZ[0])}, ${f(ROOTS_LOOK.wood.alongZ[1])}, n.x * n.x / (n.x * n.x + n.z * n.z + 0.04));
  let thrift = min(thriftOf(pixel), ${f(ROOTS_LOOK.wood.thriftiest)});
  let seen = thriftily(lying, thrift);
  let drawn = vec3f(1.0, 1.0, ${f(1 / ROOT_STONE_LONG)});
  var tone = vec3f(0.0);
  var climbs = vec2f(0.0);
  if (alongZ > 0.0) {
    let grown = stoneRootGrown(scaledSpot(seen, drawn), Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)), 0.0, 0.0, 0.0);
    tone += grown.tone * alongZ;
    climbs += grown.climbs * alongZ;
  }
  if (alongZ < 1.0) {
    let grown = stoneRootGrown(scaledSpot(Spot(seen.at.zyx, seen.across.zyx, seen.down.zyx), drawn), Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)), 0.0, 0.0, 0.0);
    tone += grown.tone * (1.0 - alongZ);
    climbs += grown.climbs * (1.0 - alongZ);
  }
  let steep = leanedBy(climbs / thrift, n, lying.across, lying.down);
  return RootGrown(tone, steep / (1.0 + length(steep)));
}

fn carvedShare(local: vec3f) -> f32 {
  return 1.0 - smoothstep(${f(ROOTS_LOOK.carved.rises[0])}, ${f(ROOTS_LOOK.carved.rises[1])}, local.y + ${f(ROOTS_LOOK.carved.ragged * 2)} * (grittyAt(local / ${f(ROOTS_LOOK.carved.patch)}) - 0.5));
}

fn mossSparse(round: WallLight, far: f32) -> WallLight {
  return WallLight(round.baked * (1.0 - 0.6 * far), round.toLight, round.moss - ${f(FAR_CAVE_LOOK.mossPatches)} * far);
}

struct CarvedWall {
  color: vec3f,
  ground: CaveGround,
}

fn carvedWall(lying: Spot, smoothed: vec3f, pixel: f32, open: f32, knows: SkinKnows, daylight: vec3f, turf: vec3f) -> CarvedWall {
  let local = lying.at;
  let p = fromMouth(local);
  let green = greenInWest(local, smoothed);
  let ground = caveGroundAt(lying, smoothed, pixel, knows.overWater, mix(${f(CAVE_ROCK_LOOK.mossy[1])}, 1.0, green));
  let beyondMouth = mix(daylight, deepLit(local, ground.n, open, knows.seen), deepShare(local));
  let day = mix(beyondMouth, mouthDay(p, smoothed) * roots.caveDay.rgb * dayFacing(ground.n), byMouth(p));
  let grass = grassShare(smoothed.y, knows.overWater, 1.0) * knows.bearsGrass;
  let wall = wallLit(ground, p, smoothed, normalize(roots.eye.xyz - local), 0.0, vec4f(${vec3([...CAVE_ROCK_LOOK.stone])}, 0.0), mossBesideGrass(mossSparse(mossRound(p, smoothed), farShare(local) * (1.0 - grass)), grass), day, open);
  let grown = withMeadow(wall.color, ground, wall, 0.0, day, open, grass, turf);
  let lush = mix(turfAt(local, 0.8, 0.2 + 0.8 * ground.cushion), turf, grass) * ${vec3([...FAR_CAVE_LOOK.green.sunny])} * ${f(FAR_CAVE_LOOK.green.gain)};
  return CarvedWall(mix(grown, lush * day * (0.45 + 0.55 * open), green * ground.moss * (1.0 - grass)), ground);
}

fn dampOf(local: vec3f, relief: f32) -> f32 {
  let seeps = smoothstep(${ROOTS_LOOK.wet.damp.map(f).join(', ')}, grittyAt(local * vec3f(1.0, 0.24, 1.0) / ${f(ROOTS_LOOK.wet.metres)}) + 0.12 * (1.0 - relief));
  return seeps * (1.0 - smoothstep(${f(GORGE.rim - 60)}, ${f(GORGE.rim)}, local.y));
}

fn dampRock(damp: f32) -> Material {
  return Material(mix(${f(MATERIALS.bareRock.rough)}, ${f(ROOTS_LOOK.wet.smoothest)}, damp), mix(${f(MATERIALS.bareRock.headOn)}, ${f(MATERIALS.wetRock.headOn)}, damp));
}

fn surfaceGleam(local: vec3f, n: vec3f, made: Material, sunned: f32, open: f32, knows: SkinKnows, carved: f32) -> vec3f {
  let view = normalize(roots.eye.xyz - local);
  let mirrors = reflect(-view, n);
  let around = mix(mistToward(mirrors), deepLit(local, mirrors, open, knows.seen), deepShare(local) * carved);
  return roots.sunlight.rgb * sunned * gleamOf(made, n, view, roots.sunWay.xyz) + around * glazed(made, n, view) * open * ${f(ROOTS_LOOK.wet.reflects)};
}

struct StoneLook {
  n: vec3f,
  paint: vec3f,
  made: Material,
  green: f32,
  bared: f32,
  salt: f32,
  marked: f32,
}

fn mistOn(n: vec3f, open: f32) -> vec3f {
  return litByMist(n, open) + vec3f(0.42, 0.31, 0.24) * max(n.y, 0.0) * open * roots.across.w;
}

@fragment
fn stoneFragment(in: StoneOut) -> @location(0) vec4f {
  let lying = Spot(in.local, dpdx(in.local), dpdy(in.local));
  let metresPerPixel = length(fwidth(in.world));
  let pixel = pixelOf(dpdx(in.world), dpdy(in.world));
  let way = normalize(vec3f(in.local.x, roots.up.w, in.local.z));
  let spot = saltPlace(way);
  let overX = dpdx(spot);
  let overY = dpdy(spot);
  let smoothed = normalize(in.normal);
  let knows = skinKnows(in.knows);
  if (cutAway(in.world + frame.clip.xyz * ${f(CAVE_ROCK_LOOK.runsOn)}) || groundHidesBeing(in.local, smoothed, roots.eye.xyz, roots.being.xyz, vec3f(0.0, 1.0, 0.0), in.clip.xy, frame.screen.z) || isPierced(in.local)) {
    discard;
    return vec4f(0.0);
  }
  let away = distance(frame.camera.xyz, in.world);
  let closes = landCloses(length(frame.camera.xyz) - FILM_RADIUS, away);
  let toward = (in.world - frame.camera.xyz) / away;
  let toLand = metresToBall(toward, FILM_RADIUS);
  let entered = select(in.local.xz, rootsLocal(frame.camera.xyz + toward * toLand).xz, toLand > 0.0 && toLand < away);
  if (closes > 0.0 && in.local.y > ${f(GORGE.rim - 12)} && landCovers(entered, metresInBox(entered), closes, length(frame.camera.xyz) - FILM_RADIUS)) {
    discard;
    return vec4f(0.0);
  }
  let inTemple = templeSpot(in.local);
  if (isTemple(inTemple)) {
    return vec4f(templeLit(lying, inTemple, smoothed, in.open, metresPerPixel) * underBeing(in.local), 1.0);
  }
  let carved = max(carvedShare(in.local), farShare(in.local));
  let turfed = grassShare(smoothed.y, knows.overWater, 1.0) * knows.bearsGrass;
  var turf = vec3f(0.0);
  if (turfed > 0.0) {
    turf = turfGround(in.world, rootsTurned(smoothed), away, metresPerPixel);
  }
  let sunned = sunAt(in.local) * in.open * in.open;
  let underCrowns = skyLeft(in.local);
  let under = underBeing(in.local);
  var look = StoneLook(smoothed, vec3f(0.0), dampRock(0.0), max(turfed, smoothstep(${f(ROOTS_LOOK.mossFrom)}, ${f(ROOTS_LOOK.mossTo)}, smoothed.y)), 0.0, 0.0, 0.0);
  var outside = vec3f(0.0);
  if (carved < 1.0) {
    var bent = smoothed;
    let bends = knows.yields * reliefShown(away);
    if (bends > 0.0) {
      let leans = broadRelief(in.local, smoothed, pixel).leans * bends;
      bent = normalize(smoothed - (leans - smoothed * dot(leans, smoothed)));
    }
    let root = rootGrown(lying, smoothed, pixel);
    var n = normalize(bent - root.leans * (1.0 - 0.8 * smoothstep(0.5, 0.85, smoothed.y)));
    let relief = ${f(ROOTS_LOOK.wood.middle)} + ${f(ROOTS_LOOK.wood.swings)} * (root.tone.g - 1.0);
    let onTop = smoothstep(${f(GORGE.rim - 6)}, ${f(GORGE.rim - 2.5)}, in.local.y) * smoothstep(0.6, 0.85, smoothed.y);
    var fringe = FringeGround(vec3f(0.0), vec2f(0.0), 0.0, 1.0, 0.0, 0.0);
    if (onTop > 0.0) {
      fringe = fringeGroundAt(spot, saltShoreAt(way), overX, overY, away, roots.sunWay.xyz);
      n = normalize(mix(n, normalize(smoothed - SALT_AHEAD * fringe.slope.x - SALT_ASIDE * fringe.slope.y), fringe.share * onTop));
    }
    let bared = fringe.share * onTop;
    let salt = fringe.salt * onTop;
    let green = (1.0 - bared) * max(turfed, smoothstep(${f(ROOTS_LOOK.mossFrom)}, ${f(ROOTS_LOOK.mossTo)}, smoothed.y + (relief - 1.1) * 0.34));
    let speckle = clamp(0.5 * root.tone.g, 0.0, 1.0);
    let stone = mix(${vec3([...ROOTS_LOOK.wood.deep])}, mix(${vec3([...ROOTS_LOOK.wood.lit])}, ${vec3([...ROOTS_LOOK.wood.grey])}, smoothstep(0.35, 0.75, grittyAt(in.local * ${f(ROOTS_LOOK.wood.greys)}))), smoothstep(0.55, 1.75, relief)) * 1.05;
    let plants = mix(turfAt(in.local, 0.0, speckle), turf, turfed);
    let damp = dampOf(in.local, relief);
    let paint = mix(mix(stone * root.tone * mix(1.0, ${f(ROOTS_LOOK.wet.darkens)}, damp), plants, green), fringe.paint, bared);
    let facing = mix(n, smoothed, green * 0.6);
    let lit = mistOn(facing, in.open) * underCrowns;
    let above = litFromAbove(facing, in.local, in.open, sunned) * mix(1.0, ${f(ROOTS_LOOK.sun.onSalt)}, salt) * mix(1.0, fringe.shade, onTop);
    outside = paint * (mix(lit, vec3f(0.95, 0.9, 0.88) * roots.across.w + 0.02, salt * 0.6) + above) * under * 1.15;
    look = StoneLook(n, paint, dampRock(damp), green, bared, salt, fringe.relief * onTop);
  }
  if (carved > 0.0) {
    var daylight = vec3f(0.0);
    if (deepShare(in.local) < 1.0) {
      daylight = mistOn(smoothed, in.open) * underCrowns + litFromAbove(smoothed, in.local, in.open, sunned);
    }
    let wall = carvedWall(lying, smoothed, pixel, in.open, knows, daylight, turf);
    outside = mix(outside, wall.color * under, carved);
    look.paint = mix(look.paint, wall.ground.paint, carved);
    look.n = normalize(mix(look.n, wall.ground.n, carved));
    look.made = Material(mix(look.made.rough, wall.ground.polish, carved), look.made.headOn);
  }
  outside += surfaceGleam(in.local, look.n, look.made, sunned, in.open, knows, carved) * mix(1.0, ${f(ROOTS_LOOK.wet.mossy)}, look.green) * (1.0 - look.salt) * underCrowns;
  outside += look.paint * lampsOn(in.local, look.n, ${f(ROOTS_LOOK.lamps.onStone)} + ${f(ROOTS_LOOK.lamps.onGrass - ROOTS_LOOK.lamps.onStone)} * turfed) * under;
  let onRim = smoothstep(${f(GORGE.rim - 14)}, ${f(GORGE.rim - 8)}, in.local.y) * max(look.green, look.bared * (1.0 - look.salt));
  if (onRim <= 0.0) {
    return vec4f(outside, saltMarked(look.marked));
  }
  let intoRoots = metresInBox(in.local.xz) + ${f(EDGE.ragged)} * (grittyAt(vec3f(in.local.x, 0.0, in.local.z) / ${f(EDGE.patch)}) - 0.5);
  let asMeadow = (1.0 - smoothstep(0.0, ${f(EDGE.over)}, intoRoots)) * onRim;
  if (asMeadow <= 0.0) {
    return vec4f(outside, saltMarked(look.marked));
  }
  let floor = mix(turf, look.paint * meadowShade(in.world), look.bared);
  let meadow = groundLit(in.world, normalize(mix(look.n, normalize(in.world), 0.6)), floor, sunned, underCrowns, metresPerPixel);
  return vec4f(mix(outside, meadow, asMeadow), saltMarked(look.marked));
}
`;

const ROOTS_SUN_LOOKUP: SunLookupPlaces = { group: 0, transmittance: 9, sampler: 10 };
const ROOTS_AIR_CLOUDS: CloudShellPlaces = { group: 1, shell: 7, sampler: 8 };

const BELT_WGSL = `
fn beltOver(direction: vec3f, metres: f32, jitter: f32) -> vec4f {
  let reach = ${vec3([...HAZE_BELT.reach])};
  let origin = rootsWay(frame.camera.xyz - rootsWorld(${vec3([...HAZE_BELT.middle])})) / reach;
  let way = rootsWay(direction) / reach;
  let a = dot(way, way);
  let b = dot(origin, way);
  let inside = b * b - a * (dot(origin, origin) - 1.0);
  if (inside <= 0.0) {
    return vec4f(0.0);
  }
  let start = max((-b - sqrt(inside)) / a, 0.0);
  let end = min((-b + sqrt(inside)) / a, metres);
  if (end <= start) {
    return vec4f(0.0);
  }
  let stride = (end - start) / ${f(ROOTS_LOOK.belt.steps)};
  var passes = 1.0;
  var light = vec3f(0.0);
  let drift = vec3f(frame.camera.w * 0.006, 0.0, frame.camera.w * 0.004);
  for (var step = 0; step < ${ROOTS_LOOK.belt.steps}; step++) {
    let q = origin + way * (start + (f32(step) + jitter) * stride);
    let p = q * reach * ${f(ROOTS_LOOK.belt.grain)} + drift;
    let body = grainAt(p * vec3f(0.55, 1.1, 0.55)) * 0.62 + grainAt(p * vec3f(1.7, 3.1, 1.7) + 0.3) * 0.38;
    let thick = smoothstep(0.36, 0.72, body + 0.16 * (1.0 - dot(q, q))) * smoothstep(1.0, 0.55, dot(q, q));
    let taken = 1.0 - exp(-thick * stride * ${f(ROOTS_LOOK.belt.thick)});
    let tone = grainAt(p * 0.7 + 0.6);
    let shine = mix(${vec3([...ROOTS_LOOK.belt.glows[0]])}, ${vec3([...ROOTS_LOOK.belt.glows[1]])}, smoothstep(0.35, 0.65, tone)) * pow(max(grainAt(p * 2.3 + 0.1), 0.0), 2.0) * ${f(ROOTS_LOOK.belt.gain)};
    light += passes * taken * (${vec3([...ROOTS_LOOK.belt.dark])} + shine + roots.sunlight.rgb * ${f(ROOTS_LOOK.belt.sunlit)});
    passes *= 1.0 - taken;
  }
  let nearby = 1.0 - 0.85 * aloftShare();
  return vec4f(light, 1.0 - passes) * nearby;
}
`;

const NO_BELT_WGSL = `
fn beltOver(direction: vec3f, metres: f32, jitter: f32) -> vec4f {
  return vec4f(0.0);
}
`;

const landClosingWgsl = (beyond: PlanetPlan): string => `
${bareLandWgsl(beyond, SALT_GROUND.mean)}
fn landClosing(direction: vec3f, metres: f32, isUnder: bool) -> vec4f {
  if (!isUnder || metres <= 0.0) {
    return vec4f(0.0);
  }
  let place = frame.camera.xyz + direction * metres;
  let spot = rootsLocal(place).xz;
  let inside = metresInBox(spot);
  let closes = landCloses(length(frame.camera.xyz) - FILM_RADIUS, metres);
  let byMouth = smoothstep(${ROOTS_LOOK.fromAbove.lip.map(f).join(', ')}, offMouth(spot)) * smoothstep(${ROOTS_LOOK.fromAbove.farLand.map(f).join(', ')}, metres);
  let share = max(landNears(spot, inside, closes, length(frame.camera.xyz) - FILM_RADIUS), byMouth) * min(closes * 8.0, 1.0);
  if (share <= 0.0 || landCovers(spot, inside, closes, length(frame.camera.xyz) - FILM_RADIUS)) {
    return vec4f(0.0);
  }
  return vec4f(bareLand(place, saltAt(spot), metres * ${f(ROOTS_LOOK.far.pixel)}), share);
}
`;

const LAND_CLOSING_BLEND_WGSL = `  let onLevel = isSky || metres > toLand || abs(rootsLocal(frame.camera.xyz + direction * metres).y - ${f(GORGE.rim)}) < 10.0;
  let closing = landClosing(direction, toLand, onLevel && shines <= 0.0 && !isMirrored());
  if (closing.a > 0.0) {
    seen = mix(seen, closing.rgb, closing.a);
    metres = mix(metres, toLand, closing.a);
    landed = max(landed, closing.a);
    toPlain *= 1.0 - closing.a;
    veils.sunken *= 1.0 - closing.a;
    if (isSky) {
      veils.mist *= 1.0 - closing.a;
    }
  }
`;

export const rootsAirWgsl = (beyond: PlanetPlan, { isClosing }: { readonly isClosing: boolean }): string => `
${ROOTS_COMMON_WGSL}
@group(1) @binding(0) var sceneColor: texture_2d<f32>;
@group(1) @binding(1) var sceneDepth: texture_depth_2d;
${SCREEN_WGSL}
${WORLD_WGSL}
${skyWgsl(beyond)}
${ATMOSPHERE_MEDIA_WGSL}
@group(1) @binding(2) var transmittanceLut: texture_2d<f32>;
@group(1) @binding(3) var multiScatteringLut: texture_2d<f32>;
@group(1) @binding(4) var lutSampler: sampler;
@group(1) @binding(5) var mirrorPicture: texture_2d<f32>;
@group(1) @binding(6) var mirrorDepth: texture_depth_2d;
@group(1) @binding(9) var giantPicture: texture_2d<f32>;
@group(1) @binding(10) var giantSampler: sampler;
${cloudscapeFarWgsl(VOLUNA_CLOUDS, beyond, ROOTS_AIR_CLOUDS)}
${LAND_REACHES_IN_WGSL}
${ATMOSPHERE_LOOKUP_WGSL}
${airMarchWgsl(beyond.recipe)}
${EVENING_SKY_WGSL}
${nightWgsl(beyond.recipe.night)}
${INTERLEAVED_WGSL}
${STARS_WGSL}
${BLACK_HOLE_WGSL}
${giantWeatherReadWgsl('giantPicture', 'giantSampler')}
fn billows(p: vec3f) -> f32 {
  let warp = vec3f(grainAt(p * 0.31), grainAt(p.zxy * 0.31 + 0.4), grainAt(p.yzx * 0.31 + 0.7)) - 0.5;
  let q = p + warp * 0.9;
  return grainAt(q) * 0.55 + grainAt(q * 2.3 + 0.2) * 0.28 + grainAt(q * 5.1 + 0.6) * 0.17;
}

${giantSkyWgsl(jove)}

const FILM_RADIUS = ${f(ROOT_SPACE.radius + FAR_PLAIN)};
const AIR_SHARE = ${f(airShare(ROOT_SPACE.radius + FAR_PLAIN))};
${STILL_WATER_WGSL}
const SALAR_WATER = ${stillWater(STILL_WATERS.salar)};
${wornWaterWgsl('salar', { lies: 'ball' })}
${ringsWgsl()}
${mirroredRayWgsl('FILM_RADIUS')}
const SKY_FARTHEST = ${SKY.farthest.toFixed(1)};

struct Plain {
  color: vec3f,
  metres: f32,
  share: f32,
  salt: f32,
  top: f32,
}

fn aloftShare() -> f32 {
  return smoothstep(${f(ALOFT[0])}, ${f(ALOFT[1])}, length(frame.camera.xyz) - FILM_RADIUS);
}

fn plainToward(direction: vec3f, sky: vec3f, aloft: f32) -> Plain {
  let metres = metresToBall(direction, FILM_RADIUS);
  if (metres < 0.0 || isMirrored()) {
    return Plain(sky, 0.0, 0.0, 0.0, 0.0);
  }
  let over = smoothstep(40.0, 220.0, length(frame.camera.xyz) - FILM_RADIUS);
  let place = normalize(frame.camera.xyz + direction * metres);
  let spot = rootsLocal(place).xz;
  let salt = saltOn(rootsWay(place));
  let tone = grainAt(vec3f(spot.x, 0.0, spot.y) * 0.0021) * 0.6 + grainAt(vec3f(spot.y, 3.0, spot.x) * 0.011) * 0.4;
  var broad = 0.0;
  var patches = 0.0;
  if (aloft > 0.0) {
    broad = billows(place * 2.7);
    patches = billows(place * 11.0 + 0.3);
  }
  let wood = mix(${vec3([...ROOTS_LOOK.moss])}, ${vec3([...ROOTS_LOOK.lawn])}, smoothstep(0.3, 0.7, mix(tone, patches, aloft))) * mix(1.0, 0.25 + 0.9 * broad + 0.8 * patches, aloft);
  let height = dot(place, frame.sun.xyz);
  let sunHere = mix(roots.sunlight.rgb * max(roots.sunWay.y, 0.0), vec3f(1.0, 0.93, 0.84) * frame.sun.w * max(height, 0.0), aloft);
  let fill = roots.skyFill.rgb * mix(1.0, smoothstep(-0.2, 0.3, height), aloft);
  let dayHere = mix(1.0, smoothstep(-0.15, 0.25, height), aloft);
  let mist = mistToward(vec3f(0.0, 1.0, 0.0)) * dayHere;
  let onSalt = ${vec3([...SALT_GROUND.mean])} * (0.5 * roots.across.w * dayHere + sunHere * ${f(ROOTS_LOOK.sun.onSalt)} + fill * 0.5);
  var color = mix(wood * (mist * 1.6 + sunHere * 0.7 + fill), onSalt, salt);
  if (aloft > 0.0) {
    let glows = (smoothstep(0.03, 0.0, abs(patches - 0.52)) * 0.5 + smoothstep(0.6, 0.72, billows(place * 23.0))) * smoothstep(0.38, 0.6, broad) * (1.0 - salt);
    color += mix(${vec3([...ROOTS_LOOK.belt.glows[0]])}, ${vec3([...ROOTS_LOOK.belt.glows[1]])}, broad) * glows * aloft * (1.0 - smoothstep(-0.1, 0.15, height)) * ${f(ROOTS_LOOK.far.glows)};
  }
  let shuts = smoothstep(${f(GORGE.ends.far[0])}, ${f(GORGE.ends.far[1])}, spot.y) + 1.0 - smoothstep(${f(GORGE.ends.near[0])}, ${f(GORGE.ends.near[1])}, spot.y);
  let half = mix(${f(GORGE.half)}, ${f(-GORGE.ends.shut)}, shuts);
  let off = abs(spot.x);
  let onPlain = smoothstep(half, half + 40.0, off);
  color = mix(mix(mistToward(vec3f(0.0, -1.0, 0.0)) * (0.25 + 0.75 * dayHere) * mix(0.95, 0.3, smoothstep(0.0, 1.0, off / half)), color, onPlain), color, 1.0 - over);
  if (aloft > 0.0) {
    color = mix(color, ${vec3([...ROOTS_LOOK.far.cloud])} * (sunHere * 0.6 + fill * 0.6), aloft * 0.75 * smoothstep(0.52, 0.7, billows(place * 3.1 + frame.camera.w * 0.0004)));
    let level = max(-dot(direction, place), 0.0);
    color += ${vec3([...ROOTS_LOOK.far.air])} * pow(max(1.0 - level, 0.0), 3.0) * aloft * dayHere * frame.sun.w * 0.12;
  }
  let up = normalize(frame.camera.xyz);
  let ratio = FILM_RADIUS / length(frame.camera.xyz);
  let past = -sqrt(max(1.0 - ratio * ratio, 0.0)) - dot(direction, up);
  return Plain(color, metres, smoothstep(0.0, 0.0009, past) * mix(onPlain, 1.0, over), salt, onPlain);
}

fn limbToward(direction: vec3f, aloft: f32) -> vec3f {
  let along = dot(frame.camera.xyz, direction);
  if (aloft <= 0.0 || along > 0.0) {
    return vec3f(0.0);
  }
  let nearest = frame.camera.xyz - direction * along;
  let over = max(length(nearest) - FILM_RADIUS, 0.0);
  return ${vec3([...ROOTS_LOOK.far.air])} * exp(-over / ${f(ROOTS_LOOK.far.airTall)}) * smoothstep(-0.25, 0.35, dot(normalize(nearest), frame.sun.xyz)) * frame.sun.w * 0.12 * aloft;
}

fn belowShell(direction: vec3f) -> f32 {
  let shell = roots.up.w + ${f(ROOTS_LOOK.far.mistFrom)};
  if (length(frame.camera.xyz) <= shell) {
    return 0.0;
  }
  return metresToBall(direction, shell);
}

fn directionAt(ndc: vec2f) -> vec3f {
  return normalize(unproject(ndc, 0.0001) - frame.camera.xyz);
}

${VOID_MARK_WGSL}
fn ndcAt(at: vec4f) -> vec2f {
  let uv = at.xy / frame.screen.xy;
  return vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
}

fn groundHaze(local: vec3f, metres: f32) -> f32 {
  let lies = smoothstep(${f(GORGE.rim - 16)}, ${f(GORGE.rim - 9)}, local.y) * (1.0 - smoothstep(${f(GORGE.rim + ROOTS_LOOK.groundHaze.tall[0])}, ${f(GORGE.rim + ROOTS_LOOK.groundHaze.tall[1])}, local.y));
  let drifts = 0.65 + 0.7 * grainAt(vec3f(local.x, frame.camera.w * 0.6, local.z) / ${f(ROOTS_LOOK.groundHaze.patch)});
  return clamp(lies * drifts * smoothstep(${f(ROOTS_LOOK.groundHaze.from[0])}, ${f(ROOTS_LOOK.groundHaze.from[1])}, metres) * ${f(ROOTS_LOOK.groundHaze.most)}, 0.0, 1.0);
}

fn sunkenShare(way: vec3f, metres: f32) -> f32 {
  let there = roots.eye.xyz + way * metres;
  return (1.0 - smoothstep(0.12, 0.45, way.y)) * smoothstep(${f(GORGE.rim - 10)}, ${f(GORGE.rim - 70)}, there.y) * (1.0 - smoothstep(${f(GORGE.half + 40)}, ${f(GORGE.half + 110)}, abs(there.x))) * smoothstep(${f(GORGE.ends.near[0])}, ${f(GORGE.ends.near[1])}, there.z) * (1.0 - smoothstep(${f(GORGE.ends.far[0])}, ${f(GORGE.ends.far[1])}, there.z)) * (1.0 - smoothstep(${f(GORGE.half + 60)}, ${f(GORGE.half + 160)}, abs(roots.eye.x)));
}

${RIFT_HAZE_WGSL}
${RIFT_HAZE_PAINT_WGSL}
${GREAT_MIST_WGSL}
fn mistJitter(direction: vec3f) -> f32 {
  return f32(hash3(bitcast<vec3i>(direction), bitcast<u32>(frame.screen.z)) >> 8u) / 16777216.0;
}

fn mistOver(direction: vec3f, metres: f32) -> vec4f {
  let inFar = farShare(roots.eye.xyz);
  if (inFar <= 0.0) {
    return mistOutside(direction, metres);
  }
  let deep = greatMist(roots.eye.xyz, rootsWay(direction), 0.0, metres, mistJitter(direction));
  if (inFar >= 1.0) {
    return deep;
  }
  let outside = mistOutside(direction, metres);
  let share = mix(outside.a, deep.a, inFar);
  return vec4f(mix(outside.rgb * outside.a, deep.rgb * deep.a, inFar) / max(share, 1e-4), share);
}

fn mistOutside(direction: vec3f, metres: f32) -> vec4f {
  if (isMirrored()) {
    return riftMist(direction, 0.0, metres);
  }
  let way = rootsWay(direction);
  let level = ${f(GREAT_CAVE_LOOK.shows[0])};
  let toLevel = (level - roots.eye.y) / select(way.y, -1e-5, abs(way.y) < 1e-5);
  let isBelow = roots.eye.y < level;
  let crosses = toLevel > 0.0 && toLevel < metres;
  if (!isBelow && !(crosses && greatShare(roots.eye.xyz + way * toLevel - vec3f(0.0, 21.0, 0.0)) > 0.5)) {
    return riftMist(direction, 0.0, metres);
  }
  let turns = select(select(0.0, metres, isBelow), toLevel, crosses);
  let jitter = mistJitter(direction);
  if (!isBelow) {
    return overMist(riftMist(direction, 0.0, turns), greatMist(roots.eye.xyz, way, turns, metres, jitter));
  }
  let above = riftMist(direction, turns, metres);
  let gathers = ${f(GREAT_CAVE_LOOK.mist.mouth.covers)} * smoothstep(0.0, ${f(GREAT_CAVE_LOOK.mist.mouth.soft)}, metres - turns) * smoothstep(0.0, ${f(GREAT_CAVE_LOOK.mist.mouth.soft)}, level - roots.eye.y);
  let mouth = vec4f(mix(above.rgb, skylightDay() * ${f(GREAT_CAVE_LOOK.mist.mouth.light)}, ${f(GREAT_CAVE_LOOK.mist.mouth.share)} * gathers / ${f(GREAT_CAVE_LOOK.mist.mouth.covers)}), max(above.a, gathers));
  return overMist(greatMist(roots.eye.xyz, way, 0.0, turns, jitter), mouth);
}

fn overMist(near: vec4f, far: vec4f) -> vec4f {
  let share = 1.0 - (1.0 - near.a) * (1.0 - far.a);
  return vec4f((near.rgb * near.a + far.rgb * far.a * (1.0 - near.a)) / max(share, 1e-4), share);
}

fn riftMist(direction: vec3f, begins: f32, metres: f32) -> vec4f {
  if (metres <= begins) {
    return vec4f(0.0);
  }
  let way = rootsWay(direction);
  let shell = belowShell(direction);
  if (shell < 0.0) {
    return vec4f(0.0);
  }
  let start = max(max(entryMetres(frame.camera.xyz, direction), shell), begins);
  let gone = max(metres - start, 0.0);
  let eye = roots.eye.xyz + way * start;
  let rise = way.y / ${f(mist.thickens)};
  let over = select((1.0 - exp(-clamp(rise * gone, -8.0, 40.0))) / rise, gone, abs(rise) < 1e-5);
  let thick = exp(clamp(-(eye.y + 62.0) / ${f(mist.thickens)}, -3.0, 0.5));
  var wisps = 0.0;
  let wispy = smoothstep(6.0, 50.0, gone);
  for (var step = 0; step < 4 && wispy > 0.0; step++) {
    let share = (f32(step) + 0.6) / 4.0;
    let there = min(gone, 110.0) * share;
    let drift = vec3f(frame.camera.w * 0.5, frame.camera.w * -0.12, frame.camera.w * 0.32);
    wisps += grainAt((eye + way * there + drift) / ${f(mist.wispMetres * 2.6)} * vec3f(1.0, 2.1, 1.0)) - 0.5;
  }
  let veil = max(1.0 + wisps * ${f(mist.wisps)} * wispy, 0.2);
  let past = max(over, 0.0);
  let share = 1.0 - exp(-past * past / (past + ${f(mist.clearNear)}) * thick * veil / ${f(mist.metres)});
  let light = mix(mistToward(way) * (1.0 + wisps * 0.12), ${vec3([...mist.dark])} * roots.across.w, sunkenShare(way, metres) * smoothstep(${f(mist.darkFrom[0])}, ${f(mist.darkFrom[1])}, gone));
  return vec4f(light, share);
}

fn hazeToward(rise: f32) -> vec3f {
  return ${vec3([...jove.salmon])} * ${f(jove.haze.gain)} * exp(-abs(rise) / ${f(jove.haze.tall)}) * roots.across.w;
}

fn sunDisc(direction: vec3f, evening: f32) -> vec3f {
  let disc = smoothstep(0.99955, 0.9998, dot(direction, frame.sun.xyz)) * 60.0 * frame.sun.w;
  let reddened = roots.sunlight.rgb / max(max(roots.sunlight.r, max(roots.sunlight.g, roots.sunlight.b)), 1e-4) * ${f(EVENING_SKY.discDims)};
  return SUN_COLOR * disc * mix(vec3f(1.0), reddened * reddened, evening);
}

fn heavenToward(direction: vec3f) -> vec3f {
  let way = rootsWay(direction);
  let up = normalize(frame.camera.xyz);
  let rise = dot(direction, up);
  let hole = holeToward(way, frame.camera.w);
  let globe = giantGlobe(way, frame.camera.w, roots.sunWay.xyz);
  let place = up * (PLANET_RADIUS + 2.0);
  let toward = normalize(direction + up * max(0.004 - rise, 0.0));
  let evening = eveningShare(place, frame.sun.xyz);
  var air = airAcross(place, place, toward, SKY_FARTHEST, true, frame.sun.xyz);
  let lowAir = (1.0 - smoothstep(${f(ROOTS_LOOK.lowAir.upTo[0])}, ${f(ROOTS_LOOK.lowAir.upTo[1])}, rise)) * smoothstep(${ROOTS_LOOK.lowAir.toward.map(f).join(', ')}, dot(way, roots.sunWay.xyz));
  air.light = mix(air.light, sunHued(air.light, way), lowAir * ${f(ROOTS_LOOK.lowAir.most)});
  let aloft = aloftShare();
  air.light *= 1.0 - aloft;
  air.transmittance = mix(air.transmittance, vec3f(1.0), aloft);
  let skyPixel = pixelSpread(frame.camera.xyz);
  let faint = (stars(direction, skyPixel) + meteor(direction, frame.camera.w, skyPixel)) * hole.passes * (1.0 - smoothstep(0.01, 0.12, dot(air.light, ${LUMA})));
  let beyond = faint + nightHeaven(direction) * (1.0 - aloft) + hole.light * ${f(jove.hole.gain)} + sunDisc(direction, evening) * hole.passes;
  let thin = 1.0 - ${f(jove.globe.showsByDay)} * globe.a * clamp(dot(globe.rgb, vec3f(0.4, 0.8, 0.2)), 0.0, 1.0) * smoothstep(0.0, 0.25, rise);
  return mix(beyond, globe.rgb * mix(1.0, ${f(jove.globe.brighterByDay)}, roots.across.w), globe.a) * air.transmittance + air.light * thin + hazeToward(rise) * (1.0 - 0.7 * roots.across.w) * (1.0 - aloft) + limbToward(direction, aloft);
}

fn airBeforeLand(direction: vec3f, metres: f32) -> Air {
  let entry = entryPoint(frame.camera.xyz, direction);
  let across = frame.camera.xyz + direction * metres - entry;
  let place = normalize(entry) * (PLANET_RADIUS + max(length(entry) - FILM_RADIUS, 0.0) * AIR_SHARE);
  return airAcross(place, place, across / max(length(across), 1e-3), length(across) * AIR_SHARE, false, frame.sun.xyz);
}

${LAND_FOG_WGSL}
struct UnderCrowns {
  over: f32,
  clears: f32,
  rays: vec3f,
}

fn inSunHue(light: vec3f, direction: vec3f) -> vec3f {
  let onLand = smoothstep(${f(GORGE.rim - 14)}, ${f(GORGE.rim - 8)}, roots.eye.y);
  return mix(light, sunHued(light, rootsWay(direction)), onLand);
}

fn underCrowns(direction: vec3f, metres: f32, jitter: f32) -> UnderCrowns {
  if (roots.sunlight.w <= 0.0) {
    return UnderCrowns(0.0, 1.0, vec3f(0.0));
  }
  let far = min(metres, ${f(ROOTS_LOOK.rays.reach)});
  let there = rootsLocal(frame.camera.xyz + direction * far);
  let near = min(metres, ${f(ROOTS_LOOK.crowns.reach)});
  let onLand = smoothstep(${f(GORGE.rim - 14)}, ${f(GORGE.rim - 8)}, roots.eye.y);
  var over = 0.0;
  for (var look = 0; look < ${ROOTS_LOOK.crowns.looks} && onLand > 0.0; look++) {
    over += crownsOver(frame.camera.xyz + direction * near * (f32(look) + jitter) / ${f(ROOTS_LOOK.crowns.looks)}) * onLand / ${f(ROOTS_LOOK.crowns.looks)};
  }
  let isOverBank = over <= 0.0 && min(roots.eye.y, there.y) > ${f(ROOTS_LOOK.rays.settlesOver + ROOTS_LOOK.rays.tall * ROOTS_LOOK.rays.goneByTalls)};
  if (isOverBank) {
    return UnderCrowns(0.0, 1.0, vec3f(0.0));
  }
  var lit = 0.0;
  let steps = ${marchStepsWgsl('far', ROOTS_LOOK.rays.march)};
  for (var step = 0; step < steps; step++) {
    let share = (f32(step) + jitter) / f32(steps);
    let p = mix(roots.eye.xyz, there, share * share);
    let bank = exp(-max(p.y - ${f(ROOTS_LOOK.rays.settlesOver)}, 0.0) / ${f(ROOTS_LOOK.rays.tall)}) * (1.0 - 0.85 * saltAt(p.xz));
    let thick = mix(${f(ROOTS_LOOK.rays.below)}, ${f(ROOTS_LOOK.rays.thick)}, smoothstep(${f(GORGE.rim - 30)}, ${f(GORGE.rim)}, p.y)) * bank + ${f(ROOTS_LOOK.crowns.rays)} * over;
    lit += sunInGorge(p) * sunPierces(frame.camera.xyz + direction * far * share * share) * thick * exp(-hazeBefore(p)) * 2.0 * share * far / f32(steps);
  }
  let facing = max(dot(direction, frame.sun.xyz), 0.0);
  return UnderCrowns(over, 1.0 - ${f(ROOTS_LOOK.crowns.haze.clears)} * over, roots.sunlight.rgb * lit * (${f(ROOTS_LOOK.rays.around)} + ${f(ROOTS_LOOK.rays.toward)} * pow(max(facing, 0.0), ${f(ROOTS_LOOK.rays.narrow)})));
}

${beyond.recipe.isUninhabited === true ? NO_BELT_WGSL : BELT_WGSL}
${bridgeAirWgsl(beyond)}
${SALT_MARK_WGSL}
fn saltMirrored() -> f32 {
  return select(0.0, frame.mirror.z, abs(frame.mirror.y - FILM_RADIUS) < 0.01);
}

struct Film {
  at: vec3f,
  up: vec3f,
  wet: f32,
  depth: f32,
  column: f32,
}

fn depthUnderWader(local: vec3f) -> f32 {
  let near = 1.0 - smoothstep(${ROOTS_LOOK.salt.wader.within.map(f).join(', ')}, distance(local.xz, roots.being.xz));
  let overBed = smoothstep(${ROOTS_LOOK.salt.wader.overBed.map(f).join(', ')}, local.y - roots.being.y);
  return near * overBed * (${f(FAR_PLAIN)} - roots.being.y);
}

fn filmBefore(direction: vec3f, world: vec3f, local: vec3f, metres: f32, relief: f32) -> Film {
  let toFilm = metresToBall(direction, FILM_RADIUS);
  let isThrough = toFilm > 0.0 && toFilm < metres;
  let up = normalize(select(world, frame.camera.xyz + direction * toFilm, isThrough));
  let under = ${f(FAR_PLAIN)} - local.y;
  let way = rootsWay(up);
  let laid = saltFilmDeep(way);
  let slack = ${f(ROOTS_LOOK.salt.slack.metres)} + metres * ${f(ROOTS_LOOK.salt.slack.perMetre)};
  let lowLand = 1.0 - smoothstep(${ROOTS_LOOK.salt.fillsInland.map(f).join(', ')}, saltInland(way));
  let filled = max(under - slack, 0.0) * lowLand;
  let isClear = (1.0 - smoothstep(0.0, slack, -under - slack)) * select(1.0, 0.0, isMirrored());
  let wet = isClear * max(wetShare(SALAR_WATER, laid - relief * ${f(SALT_GROUND.reliefMetres)}), lowLand * smoothstep(0.0, ${f(ROOTS_LOOK.salt.fillsOver)}, filled));
  return Film(up * FILM_RADIUS, up, wet, max(max(filled, laid), depthUnderWader(local) * lowLand), select(0.0, filled / max(under, 1e-3) * (metres - toFilm), isThrough));
}

fn underFilm(seen: vec3f, film: Film) -> vec3f {
  let daylight = roots.sunlight.rgb * max(roots.sunWay.y, 0.0) + roots.skyFill.rgb;
  let wetted = seen * mix(vec3f(1.0), ${f(SALT_MIRROR.wetSalt)} * ${vec3([...SALT_MIRROR.waterTint])}, film.wet);
  return mix(wetted, throughWater(SALAR_WATER, wetted, film.column, film.depth, daylight), film.wet);
}

fn overSalt(seen: vec3f, film: Film, local: vec3f, direction: vec3f, metres: f32) -> vec3f {
  if (film.wet <= 0.0) {
    return seen;
  }
  let up = film.up;
  let rings = rippleWave(film.at, up, vec3f(0.0));
  let skin = salarSkinOnBall(frame.camera.xyz, film.at - frame.camera.xyz, up, footOn(direction, up, distance(film.at, frame.camera.xyz) * 2.0 / frame.screen.y), Stir(windShare(frame.windCentre.w), 0.0), frame.camera.w);
  let n = normalize(up - rings.slope * ${f(ROOTS_LOOK.salt.rings)} - skin.slope);
  let mirrored = reflect(direction, n);
  let toward = normalize(mirrored + up * max(${f(SALT_MIRROR.liftsOffSalt)} - dot(mirrored, up), 0.0));
  let share = film.wet * mirrorShare(SALAR_WATER, film.depth, max(-dot(direction, n), 0.0), skin.rough) * (1.0 - aloftShare());
  var shown = vec3f(0.0);
  let held = saltMirrored();
  if (held < 1.0) {
    shown = atMidnight(heavenToward(toward), toward, 4000.0, true) * (1.0 - held);
  }
  if (held > 0.0) {
    shown += mirroredAlong(film.at, toward) * held;
  }
  let glint = (roots.sunlight.rgb * max(roots.sunWay.y, 0.0) + roots.skyFill.rgb) * max(rings.crest, 0.0) * ${f(SALT_MIRROR.ringLight)} * film.wet;
  return mix(seen, shown, share) + glint;
}

${isClosing ? landClosingWgsl(beyond) : ''}
struct Veils {
  mist: f32,
  bank: f32,
  sunken: f32,
  film: f32,
  haze: f32,
}

fn levelledAt(spot: vec2f) -> f32 {
  let rolling = (1.0 - smoothstep(${f(GORGE.levels.across[0])}, ${f(GORGE.levels.across[1])}, abs(spot.x))) * (1.0 - smoothstep(${f(GORGE.levels.far[0])}, ${f(GORGE.levels.far[1])}, spot.y)) * smoothstep(${f(GORGE.levels.near[0])}, ${f(GORGE.levels.near[1])}, spot.y);
  return 1.0 - rolling;
}

fn cloudsBefore(direction: vec3f, limit: f32, behind: vec3f) -> vec4f {
  return cloudsFar(frame.camera.xyz, direction, limit, frame.sun.xyz, behind, roots.sunlight.rgb, roots.skyFill.rgb, eveningShare(normalize(frame.camera.xyz) * (PLANET_RADIUS + 2.0), frame.sun.xyz));
}

fn isDownTheChord(world: vec3f) -> bool {
  let apart = rootsWay(world) - ${vec3([...chord.start])};
  let along = dot(apart, ${vec3([...chord.way])});
  return length(world) < ${f(PLATEAU_BALL + CHORD.exit.level - 0.3)} && along > 120.0 && length(apart - along * ${vec3([...chord.way])}) < ${f(CHORD.radius + CHORD.shy)};
}

fn skyFromTheChord(direction: vec3f) -> vec3f {
  let heaven = heavenToward(direction);
  let clouds = cloudsBefore(direction, ${f(ROOT_SPACE.sky)}, heaven);
  return mix(heaven * clouds.a + clouds.rgb, heaven, cloudsPartedAt(rootsWay(direction), dot(direction, normalize(frame.camera.xyz))));
}

@fragment
fn airFragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let ndc = ndcAt(at);
  let direction = directionAt(ndc);
  let scene = textureLoad(sceneColor, vec2i(at.xy), 0);
  let depth = textureLoad(sceneDepth, vec2i(at.xy), 0);
  if (depth > 0.0 && scene.a < VOID_MARK_BELOW) {
    return vec4f(vec3f(0.0), scene.a);
  }
  if (depth > 0.0 && (roots.eye.w > 0.0 || isDownTheChord(unproject(ndc, depth)))) {
    return vec4f(scene.rgb, 1.0);
  }
  if (roots.eye.w > 0.0) {
    return vec4f(skyFromTheChord(direction), 1.0);
  }
  let way = rootsWay(direction);
  let jitter = interleaved(at.xy, frame.screen.z % 64.0);
  let aloft = aloftShare();
  let isSky = depth <= 0.0;
  let toLand = metresToBall(direction, FILM_RADIUS);
  let sinks = smoothstep(0.05, -0.12, dot(direction, normalize(frame.camera.xyz))) * (1.0 - aloft);
  let shines = select(clamp((scene.a - 1.0) / ${f(BEING_MARK.above)}, 0.0, 1.0), 0.0, isSky);
  var seen = scene.rgb;
  var metres = max(${f(RIFT_HAZE.emptyFrom)}, toLand);
  var veils = Veils(sinks, 0.0, 0.0, 0.0, 0.0);
  var toPlain = 1.0;
  var cloudsTo = 0.0;
  var landed = select(1.0, 0.0, isSky);
  if (isSky) {
    if (hazeBefore(rootsLocal(frame.camera.xyz + direction * metres)) < ${f(RIFT_HAZE.hidesFrom / (1 - RIFT_HAZE.uneven))}) {
      seen = heavenToward(direction);
      cloudsTo = select(${f(ROOT_SPACE.sky)}, metres, toLand > 0.0);
    }
    let isUnder = roots.eye.y < ${f(GREAT_CAVE_LOOK.shows[0])} || farShare(roots.eye.xyz) > 0.5;
    veils.sunken = select(max(sunkenShare(way, ${f(mist.darkFrom[1])}), sunkenShare(way, ${f(mist.darkFrom[1] * 0.4)})) * (1.0 - aloft), 0.0, isUnder);
    veils.mist = select(sinks, 1.0, isUnder);
    veils.bank = skyIsFogged(roots.eye.xyz) * (1.0 - aloft);
  } else {
    metres = dot(unproject(ndc, depth) - frame.camera.xyz, direction);
    let local = rootsLocal(frame.camera.xyz + direction * metres);
    let isBeyondLand = toLand > 0.0 && toLand < metres;
    let entered = select(local.xz, rootsLocal(frame.camera.xyz + direction * toLand).xz, isBeyondLand);
    let height = length(frame.camera.xyz) - FILM_RADIUS;
    let closes = landCloses(height, select(metres, toLand, isBeyondLand));
    let isOpened = select(1.0 - landNears(entered, metresInBox(entered), closes, height), 0.0, height >= ${f(SEEN_UNTIL)});
    let overLand = mix(1.0, isOpened, min(closes * 8.0, 1.0));
    let intoRoots = metresInBox(local.xz) + ${f(EDGE.ragged)} * (grainAt(vec3f(local.x, 0.0, local.z) / ${f(EDGE.patch)}) - 0.5);
    veils = Veils(overLand, smoothstep(0.0, ${f(EDGE.over)}, intoRoots) * overLand, 0.0, 1.0, overLand * (1.0 - aloft));
    let isLevel = local.y > ${f(GORGE.rim - 12)} && local.y < ${f(GORGE.rim + 9)};
    toPlain = max(smoothstep(0.02, ${f(ROOTS_LOOK.far.solidsUntil)}, aloft) * step(local.y, ${f(GORGE.rim + 40)}), smoothstep(${f(ROOTS_LOOK.far.landFrom)}, ${f(ROOTS_LOOK.far.landTo)}, metres) * select(0.0, 1.0, isLevel));
    if (isBeyondLand) {
      toPlain = max(toPlain, levelledAt(entered) * smoothstep(0.4, 2.5, metres - toLand));
    }
    let off = offMouth(local.xz);
    let offLip = mix(step(0.0, off), smoothstep(${ROOTS_LOOK.fromAbove.plainFrom.map(f).join(', ')}, off), min(closes * 8.0, 1.0));
    toPlain *= (1.0 - shines) * isOpened * offLip;
    cloudsTo = select(0.0, metres, aloft < 1.0);
  }
  var clouds = vec4f(0.0, 0.0, 0.0, 1.0);
  if (cloudsTo > 0.0) {
    clouds = cloudsBefore(direction, cloudsTo, seen);
  }
  if (isSky) {
    seen = mix(seen * clouds.a + clouds.rgb, seen, cloudsPartedAt(way, dot(direction, normalize(frame.camera.xyz))));
  }
${isClosing ? LAND_CLOSING_BLEND_WGSL : ''}  if (toPlain > 0.0 && toLand > 0.0 && !isMirrored()) {
    let plain = plainToward(direction, seen, aloft);
    let shown = toPlain * plain.share;
    seen = mix(seen, plain.color, shown);
    metres = mix(metres, plain.metres, shown);
    landed = max(landed, shown);
    veils.mist = mix(veils.mist, sinks * (1.0 - plain.salt), shown);
    veils.bank = mix(veils.bank, 1.0 - aloft, shown);
    veils.sunken *= 1.0 - shown;
    veils.haze *= 1.0 - shown;
    veils.film = mix(veils.film, plain.top, shown);
  }
  let risen = smoothstep(${ROOTS_LOOK.fromAbove.risen.map(f).join(', ')}, roots.eye.y);
  let world = frame.camera.xyz + direction * metres;
  let local = rootsLocal(world);
  var film = Film(vec3f(0.0), vec3f(0.0), 0.0, 0.0, 0.0);
  if (veils.film > 0.0) {
    film = filmBefore(direction, world, local, metres, select(saltReliefFrom(scene.a), 0.0, isSky));
    seen = mix(seen, underFilm(seen, film), veils.film);
  }
  veils.bank *= 1.0 - risen;
  veils.haze *= 1.0 - risen;
  veils.mist *= 1.0 - max(${f(ROOTS_LOOK.fromAbove.thins)}, step(0.0, offMouth(local.xz))) * risen;
  if (veils.bank > 0.0) {
    let shell = max(belowShell(direction), 0.0);
    let bank = fogOnLand(roots.eye.xyz + way * shell, local, max(metres - shell, 0.0), jitter);
    veils.bank *= bank.a;
    seen = mix(seen, bank.rgb, veils.bank);
  }
  let under = underCrowns(direction, metres, jitter);
  seen = select(seen, mix(seen, inSunHue(seen, direction), under.over), isSky);
  if (veils.mist > 0.0) {
    let mist = mistOver(direction, metres);
    seen = mix(seen, inSunHue(mist.rgb, direction) * (1.0 - ${f(ROOTS_LOOK.crowns.haze.dims)} * under.over), mist.a * veils.mist * under.clears);
    veils.mist *= mist.a;
  }
  if (veils.haze > 0.0) {
    seen = mix(seen, inSunHue(mistToward(way), direction) * ${f(ROOTS_LOOK.groundHaze.light)} * (1.0 - ${f(ROOTS_LOOK.crowns.haze.dims)} * under.over), groundHaze(local, metres) * veils.haze * under.clears);
  }
  let airMetres = select(metres, 4000.0, isSky && veils.film <= 0.0);
  let drifting = spanHaze(direction, airMetres, jitter);
  seen = mix(seen, drifting.rgb, drifting.a) + towerRays(direction, airMetres, jitter);
  seen = mix(seen, ${vec3([...ROOTS_LOOK.mist.dark])} * roots.across.w, veils.sunken);
  let haze = riftHaze(local, way, hazeBefore(local));
  seen = mix(seen, haze.rgb, haze.a);
  let hazed = under.over * (1.0 - exp(-min(metres, ${f(ROOTS_LOOK.crowns.reach)}) / ${f(ROOTS_LOOK.crowns.haze.metres)}));
  seen = mix(seen, inSunHue(${vec3([...ROOTS_LOOK.crowns.haze.light])} * roots.across.w, direction), hazed) + under.rays * (1.0 - veils.sunken * (1.0 - haze.a));
  let isOpenSky = isSky && veils.film <= 0.0 && max(max(veils.mist, veils.sunken), max(veils.bank, haze.a)) < 0.5;
  seen = mix(atMidnight(seen, direction, metres, isOpenSky), seen, shines);
  if (veils.film > 0.0) {
    seen = mix(seen, overSalt(seen, film, local, direction, metres), veils.film);
  }
  let airy = landed * (1.0 - aloft) * smoothstep(${f(GORGE.rim - 14)}, ${f(GORGE.rim - 8)}, roots.eye.y);
  if (airy > 0.0) {
    let air = airBeforeLand(direction, metres);
    seen = mix(seen, seen * air.transmittance + air.light, airy);
  }
  if (!isSky || toLand > 0.0) {
    seen = mix(seen * clouds.a + clouds.rgb, seen, aloft);
  }
  let belt = beltOver(direction, select(metres, 40000.0, isOpenSky), jitter);
  return vec4f(seen * (1.0 - belt.a * (1.0 - 0.55 * shines)) + belt.rgb, saltUnmarked(scene.a));
}

@fragment
fn openingFragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let direction = directionAt(ndcAt(at));
  let way = rootsWay(direction);
  let metres = (select(0.0, ${f(PASS_AHEAD)}, way.z > 0.0) - roots.eye.z) / way.z;
  if (textureLoad(sceneColor, vec2i(at.xy), 0).r >= 0.0 || metres <= 0.0) {
    discard;
    return vec4f(0.0);
  }
  let mist = mistOver(direction, metres);
  let opening = roots.eye.xyz + way * metres;
  let haze = riftHaze(opening, way, hazeBefore(opening));
  let share = 1.0 - (1.0 - mist.a) * (1.0 - haze.a);
  return vec4f((haze.rgb * haze.a + mist.rgb * mist.a * (1.0 - haze.a)) / max(share, 1e-4), share);
}
`;
