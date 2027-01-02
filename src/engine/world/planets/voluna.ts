/** @central The recipe of Voluna, the planetoid behind the rift, for the same engine that draws the first planet. It is eleven times as wide and green all over: a cloud forest on low hills, a plateau around the rift, and the great salt flat, whose film is the sea itself, lying at the level of the bed as on any salt flat of this engine. Over the stone roots the ground is left open, because they bring their own. Height zero is the plain at the head of the rift. A recipe is asked for with the frame of the rift, for where that opens is not Voluna's to choose. The biomes say what may stand where, with the very rooms the jungle is sown by, and nothing grows on wet salt. The clouds are ten times as wide as over a small planet, for the shell that holds them has as many cells on any. They part over the roots, whose own mist settles under them, and fray as they near it. */
import { GRAVITY } from '../../gravity/pull.ts';
import { planetMass } from '../masses.ts';
import { clearingsIn } from '../clearings.ts';
import { add, cross, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import type { CliffRock } from '../cliff-rock.ts';
import { airshipIn } from '../airship/index.ts';
import { chaletIn } from '../chalet/index.ts';
import type { Film } from '../../techniques/film.ts';
import type { Cloudscape } from '../cloudscape.ts';
import type { GroundTone, MeadowPaint } from '../meadow-paint.ts';
import type { BiomeRules, ElementRule, PlacedOn } from '../placement-rules.ts';
import type { DistanceAir } from '../distance-air.ts';
import type { NightAir } from '../night-sight.ts';
import { type Frame, type PlanetSky, skyIn } from '../planet-sky.ts';
import { heightOf, type Mechanics, type NamedPlaces, type PlanetRecipe, type Reading, type Reshape, mostOfBoth, shareOfBoth, twin } from '../planet-recipe.ts';
import { gradientNoise3, smoothstep } from '../noise.ts';
import { directionIn, riversIn, type RiverLand, withLakes } from '../rivers/index.ts';
import { erodedRanges, type LandGrowth, softRanges } from '../../techniques/index.ts';
import { STORYBOOK_BIOMES } from '../woodland/storybook.ts';
import { type Grasslands, type GrasslandPlan, grasslandsIn } from '../grasslands.ts';
import { groundsUnder, underCrown } from '../woodland/grounds.ts';
import { TALL_GROVES, tallGrovesOn } from '../woodland/tall-groves.ts';
import { STORYBOOK_LAYERS } from '../woodland/layers.ts';
import { landmarksIn } from './voluna-landmarks.ts';
import type { TrailLand } from '../trails/index.ts';
import { volunaTrails } from './voluna-ways.ts';
import { countryAt } from '../woodland/habitats.ts';
import { JUNGLE, JUNGLE_KINDS, type JungleKind } from '../roots/jungle.ts';
import { chordLandIn } from '../roots/chord-mouth.ts';
import { FAR_PLAIN, PLATEAU_BALL, SALAR, salarIn, wayTo } from '../roots/salar.ts';
import { crossesAt, MOUTH, offMouth, RIFT_MOUTH_WGSL } from '../roots/rift-mouth.ts';
import { LAND_CLOSES, LAND_CLOSES_FROM, SEEN_UNTIL } from '../roots/surface-light.ts';
import type { SaltLand } from '../salt-land.ts';
import { dryWgsl, FRINGE_MUD, muddyWgsl, SALT_FRINGE } from '../salt-fringe.ts';
import { SURFACE_VIEWS } from '../roots/surface-views.ts';
import { ROOT_STONE } from '../roots/root-shape.ts';
import type { BiomeTable, PlanetShape, TerrainTable } from '../terrain-params.ts';

export const VOLUNA_SHAPE: PlanetShape = {
  radius: PLATEAU_BALL + SALAR.level,
  terrainCeiling: 600,
  chunksPerFace: 128,
  chunkQuads: 32,
  skirtDepth: 2,
  atmosphereHeight: 95,
  sunGoneAt: -14,
  sunWholeFrom: -1,
  lastLight: { thickAirFrom: [0, 0.2], waitsForHorizon: 0.35, fades: [-0.06, 0.08] },
};

const VOLUNA_MECHANICS: Mechanics = { gravity: GRAVITY };

export const VOLUNA_TERRAIN: TerrainTable = {
  baseHeight: 9,
  continentFrequency: 0.0016,
  continentOctaves: 4,
  continentAmplitude: 8,
  basinFloor: -0.3,
  basinSmoothing: 0.35,
  mountainFrequency: 0.006,
  mountainOctaves: 5,
  mountainAmplitude: 0,
  mountainErosion: 1.2,
  mountainMaskFrequency: 0.0011,
  mountainMaskLow: 0.12,
  mountainMaskHigh: 0.5,
  craterCell: 34,
  craterChance: 0,
  craterMinRadius: 4,
  craterMaxRadius: 12,
  craterDepth: 0.28,
  craterFloor: -0.55,
  craterRimWidth: 0.35,
  craterRimSteepness: 0.6,
  craterSmoothing: 0.3,
  warpFrequency: 0.006,
  warpAmplitude: 30,
  duneFrequency: 0.021,
  duneAmplitude: 0,
  duneStretch: 1.9,
  duneDetailWeight: 0.25,
  duneWindwardSharpness: 1.2,
  duneLeeSharpness: 2.2,
  duneSideSoftness: 0.9,
  ridgeSharpness: 1.6,
  ridgeExponent: 1.7,
  swellFrequency: 0.05,
  swellAmplitude: 1,
  swellOctaves: 3,
  moistureFrequency: 0.0032,
  moistureOctaves: 3,
  moistureNoise: 0.25,
  desertBeltInner: 0.3,
  desertBeltOuter: 0.62,
  desertBeltDryness: 0,
  wetEdge: 0.12,
  dryEdge: 0.72,
  hillFrequency: 0.018,
  hillOctaves: 4,
  hillAmplitude: 4.5,
  seaLevel: SALAR.filmDeep,
  snowLatitude: 2,
  snowLapse: 0.0085,
  windX: 0.62,
  windY: 0.35,
  windZ: 0.7,
};

export const VOLUNA_MASS = planetMass({ shape: VOLUNA_SHAPE, terrain: VOLUNA_TERRAIN, mechanics: VOLUNA_MECHANICS });

export const VOLUNA_COVER: BiomeTable = {
  rockSteepStart: 0.2,
  rockSteepEnd: 0.36,
  slopeSpan: 4,
  rockNoise: 0.14,
  rockNoiseFrequency: 0.2,
  meadowDryStart: 0.3,
  meadowDryEnd: 1.2,
  edgeNoise: 0.22,
  edgeNoiseFrequency: 0.035,
  edgeDetail: 0.3,
  edgeDetailFrequency: 0.08,
  snowBand: 0.14,
  snowNoise: 0.06,
  snowNoiseFrequency: 0.15,
  snowReferenceHeight: 8,
  snowSteepStart: 0.3,
  snowSteepEnd: 0.55,
  screeBand: 0.16,
  tundraBand: 0.22,
  tundraGap: 0.03,
};

export const PLATEAU = { overWater: 0.05, rises: 2, risesOver: 120, wildFrom: 300, wildAt: 1800, opensWithin: { least: 20, most: 40, patch: 13, noise: 1303 } } as const;

export const VOLUNA_RANGES = { tall: 130, countryMetres: 1100, countryFrom: [-0.2, 0.3], crestMetres: 460, round: 0.24, wornMetres: 210, worn: 0.32, salt: 500, risesFrom: [130, 760], sinksToSalt: 420, onPrairie: 0.2 } as const;

export const VOLUNA_PEAKS = { tall: 620, foldMetres: 520, folds: 6, erosion: 1.1, foot: 0.3, sharp: 1.35, salt: 820, risesFrom: [500, 1300], offRivers: [1250, 2000] } as const;

export const VOLUNA_CLIFFS = {
  stone: [[0.085, 0.09, 0.092], [0.2, 0.2, 0.19]],
  beds: { metres: 1.9, blocks: 1.5, stand: 0.55, hollow: 0.4, seenAs: 0.6 },
  layers: { metres: 2.6, bends: 3.2, bendMetres: 38, tints: [[0.78, 0.82, 0.88], [1.3, 1.26, 1.16]], afar: { metres: 34, bends: 46, bendMetres: 240, takesOver: [0.03, 0.12] } },
  cracks: { metres: 1.5, tall: 7, dark: 0.22, fades: [0.04, 0.14] },
  moss: { from: 0.5, full: 0.8, tint: [0.095, 0.15, 0.045], patchMetres: 5 },
  daylight: 2.5,
  endsAt: [0.88, 0.96],
} as const satisfies CliffRock;

export const VOLUNA_CLEARINGS = { metres: 120, opens: [0.2, 0.34], salt: 610 } as const;

export const VOLUNA_GRASSLANDS = {
  metres: 1100,
  opens: [0.06, 0.18],
  highlands: [-0.42, -0.12],
  salt: 696,
  startsFrom: [150, 420],
  offRivers: [180, 420],
  calms: { share: 0.7, to: SALAR.filmDeep + 3 },
  swells: [{ tall: 15, metres: 240, salt: 645 }, { tall: 4, metres: 84, salt: 642 }],
  everywhere: { shade: [0.058, 0.108, 0.034], sunny: [0.104, 0.156, 0.046], afar: { shade: [0.066, 0.108, 0.03], sunny: [0.104, 0.15, 0.042] } },
  patches: {
    deep: { metres: 170, from: [0.02, 0.1], salt: 643, shade: [0.034, 0.078, 0.04], sunny: [0.062, 0.108, 0.048], afar: { shade: [0.054, 0.096, 0.03], sunny: [0.086, 0.132, 0.04] } },
    golden: { metres: 210, from: [0.12, 0.2], salt: 644, shade: [0.095, 0.112, 0.034], sunny: [0.155, 0.16, 0.048], afar: { shade: [0.08, 0.108, 0.03], sunny: [0.118, 0.144, 0.042] } },
  },
} as const satisfies GrasslandPlan & Readonly<Record<'startsFrom' | 'offRivers', readonly [number, number]>>;

export const VOLUNA_RIVERS = { middle: [-1150, 1000], half: 1400, step: 40, offRoots: 60, lakes: 1 } as const;

const { min, max } = ROOT_STONE.bounds;
const MIDDLE = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2] as const;
const HALF = [(max[0] - min[0]) / 2, (max[2] - min[2]) / 2] as const;
const FAR_SIDE = 1e6;

const f = (value: number): string => value.toFixed(7);
const written = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

interface Plateau {
  readonly level: Reshape;
  readonly opening: Reading;
  readonly mouth: Reading;
  readonly crossing: Reading;
  readonly overMist: (up: Vec3) => number;
  readonly woodsOpen: Reading;
  readonly ranges: Reshape;
  readonly peaks: Reshape;
  readonly grasslands: Grasslands;
  readonly metresOut: (up: Vec3) => number;
}

export const FOREST_VIEW = { edge: 42, deep: 80, step: 12, pitch: 0.06, overGround: 0.1 } as const;

export const PRAIRIE_VIEW = { reach: 1800, step: 100, around: 160, looks: 8, pitch: -0.04, overGround: 0.1 } as const;

export const VOLUNA_CROWNS = { sky: 0.36 } as const;

export const WOODS_BEYOND = { from: 0, full: 105, wanders: 46, patch: 38, noise: 97 } as const;

function metresOutOf({ across, up, inward }: Frame): (direction: Vec3) => number {
  return (direction) => {
    const rise = dot(direction, up);
    if (rise < 0.5) return FAR_SIDE;
    const [x, z] = [across, inward].map((axis, index) => Math.abs((dot(direction, axis) / rise) * PLATEAU_BALL - MIDDLE[index]!) - HALF[index]!) as [number, number];
    return Math.max(x, z);
  };
}

const { least, most, patch, noise } = PLATEAU.opensWithin;

export const landReachesIn = (x: number, z: number): number => least + (most - least) * Math.min(1, Math.max(0, 0.5 + gradientNoise3(x / patch, 0.5, z / patch, noise)));

export const LAND_REACHES_IN_WGSL = `
${RIFT_MOUTH_WGSL}
fn landReachesIn(spot: vec2f) -> f32 {
  return ${f(least)} + ${f(most - least)} * clamp(0.5 + gradientNoise3(vec3f(spot.x / ${f(patch)}, 0.5, spot.y / ${f(patch)}), ${noise}u), 0.0, 1.0);
}

fn landCloses(aloft: f32, away: f32) -> f32 {
  return smoothstep(${f(LAND_CLOSES.from)}, ${f(LAND_CLOSES.until)}, aloft * (1.0 + max(away - ${f(LAND_CLOSES.sooner.beyond)}, 0.0) / ${f(LAND_CLOSES.sooner.every)}));
}

fn landMargin(spot: vec2f, inside: f32, closes: f32, aloft: f32) -> f32 {
  let ragged = ${f(LAND_CLOSES.ragged)} * gradientNoise3(vec3f(spot.x / ${f(LAND_CLOSES.patch)}, 1.5, spot.y / ${f(LAND_CLOSES.patch)}), ${LAND_CLOSES.noise}u);
  let land = landReachesIn(spot) + closes * ${f(Math.min(...HALF) + LAND_CLOSES.past)} + min(closes * 8.0, 1.0) * ragged - inside;
  return min(land, (offMouth(spot) - ${f(MOUTH.lip)} + mouthCloses(aloft) * ${f(MOUTH.over)}) * ${f(MOUTH.steep)});
}

fn landCovers(spot: vec2f, inside: f32, closes: f32, aloft: f32) -> bool {
  return landMargin(spot, inside, closes, aloft) > 0.0;
}

fn landNears(spot: vec2f, inside: f32, closes: f32, aloft: f32) -> f32 {
  let margin = landMargin(spot, inside, closes, aloft);
  return mix(step(0.0, margin), smoothstep(${f(-LAND_CLOSES.fadesOver)}, 0.0, margin), min(closes * 8.0, 1.0));
}
`;

const woodsWander = (x: number, z: number): number => WOODS_BEYOND.wanders * gradientNoise3(x / WOODS_BEYOND.patch, 0.5, z / WOODS_BEYOND.patch, WOODS_BEYOND.noise);

function plateauIn(rift: Frame, salt: SaltLand): Plateau {
  const { across, up, inward } = rift;
  const metresOut = metresOutOf(rift);
  const spotOf = (direction: Vec3): readonly [number, number] => {
    const rise = dot(direction, up);
    return [(dot(direction, across) / rise) * PLATEAU_BALL, (dot(direction, inward) / rise) * PLATEAU_BALL];
  };
  const isOverRoots = (direction: Vec3): boolean => metresOut(direction) < -most || (metresOut(direction) < -least && metresOut(direction) < -landReachesIn(...spotOf(direction)));
  const { overWater, rises, risesOver, wildFrom, wildAt } = PLATEAU;
  const levelled = (height: number, direction: Vec3): number => {
    const out = metresOut(direction);
    const plain = SALAR.filmDeep + overWater + rises * smoothstep(0, risesOver, out);
    return plain + (height - plain) * smoothstep(wildFrom, wildAt, out);
  };
  const wgsl = `${LAND_REACHES_IN_WGSL}
fn plateauSpot(direction: vec3f) -> vec2f {
  return vec2f(dot(direction, ${written(across)}), dot(direction, ${written(inward)})) / dot(direction, ${written(up)}) * ${f(PLATEAU_BALL)};
}

fn metresFromRoots(direction: vec3f) -> f32 {
  let rise = dot(direction, ${written(up)});
  if (rise < 0.5) {
    return ${f(FAR_SIDE)};
  }
  let spot = plateauSpot(direction);
  let out = abs(spot - vec2f(${MIDDLE.map(f).join(', ')})) - vec2f(${HALF.map(f).join(', ')});
  return max(out.x, out.y);
}

fn ontoPlateau(height: f32, direction: vec3f) -> f32 {
  let out = metresFromRoots(direction);
  let plain = ${f(SALAR.filmDeep + overWater)} + ${f(rises)} * smoothstep(0.0, ${f(risesOver)}, out);
  return plain + (height - plain) * smoothstep(${f(wildFrom)}, ${f(wildAt)}, out);
}

fn woodsBeyond(direction: vec3f) -> f32 {
  let out = metresFromRoots(direction);
  if (out <= 0.0 || out >= ${f(WOODS_BEYOND.full + WOODS_BEYOND.wanders)}) {
    return select(0.0, 1.0, out > 0.0);
  }
  let spot = plateauSpot(direction) / ${f(WOODS_BEYOND.patch)};
  return smoothstep(${f(WOODS_BEYOND.from)}, ${f(WOODS_BEYOND.full)}, out + ${f(WOODS_BEYOND.wanders)} * gradientNoise3(vec3f(spot.x, 0.5, spot.y), ${WOODS_BEYOND.noise}u) * smoothstep(0.0, ${f(WOODS_BEYOND.wanders)}, out));
}

fn rangesBeyond(direction: vec3f) -> f32 {
  return smoothstep(${VOLUNA_RANGES.risesFrom.map(f).join(', ')}, metresFromRoots(direction));
}

fn peaksBeyond(direction: vec3f) -> f32 {
  return smoothstep(${VOLUNA_PEAKS.risesFrom.map(f).join(', ')}, metresFromRoots(direction));
}

fn metresOffRivers(direction: vec3f) -> f32 {
  if (dot(direction, ${written(up)}) < 0.5) {
    return ${f(FAR_SIDE)};
  }
  let away = abs(plateauSpot(direction) - vec2f(${VOLUNA_RIVERS.middle.map(f).join(', ')}));
  return max(away.x, away.y) - ${f(VOLUNA_RIVERS.half)};
}

fn offRiverCountry(direction: vec3f) -> f32 {
  return smoothstep(${VOLUNA_GRASSLANDS.offRivers.map(f).join(', ')}, metresOffRivers(direction));
}

fn peaksOffRivers(direction: vec3f) -> f32 {
  return smoothstep(${VOLUNA_PEAKS.offRivers.map(f).join(', ')}, metresOffRivers(direction));
}

fn grassBeyond(direction: vec3f) -> f32 {
  return smoothstep(${VOLUNA_GRASSLANDS.startsFrom.map(f).join(', ')}, metresFromRoots(direction));
}

fn overTheRoots(direction: vec3f) -> f32 {
  let inside = -metresFromRoots(direction);
  if (inside < ${f(least)}) {
    return 0.0;
  }
  return select(0.0, 1.0, inside > landReachesIn(plateauSpot(direction)));
}

fn landClosesOver(direction: vec3f, eye: vec3f) -> bool {
  let aloft = length(eye) - ${f(PLATEAU_BALL + FAR_PLAIN)};
  let closes = landCloses(aloft, distance(eye, direction * ${f(PLATEAU_BALL + FAR_PLAIN)}));
  return landCovers(plateauSpot(direction), -metresFromRoots(direction), closes, aloft);
}

fn inRiftMouth(direction: vec3f) -> f32 {
  if (metresFromRoots(direction) > 0.0) {
    return 0.0;
  }
  return 1.0 - smoothstep(${MOUTH.painted.map(f).join(', ')}, offMouth(plateauSpot(direction)));
}

fn onCrossingRoot(direction: vec3f) -> f32 {
  if (metresFromRoots(direction) > 0.0) {
    return 0.0;
  }
  let spot = plateauSpot(direction);
  if (offMouth(spot) > 0.0) {
    return 0.0;
  }
  return crossesAt(spot);
}
`;
  const overMist = (direction: Vec3): number => 1 - smoothstep(...MIST.partsClouds, metresOut(direction));
  const beyond = (called: string, [from, to]: readonly [number, number]): Reading => twin(called, (direction) => smoothstep(from, to, metresOut(direction)), () => wgsl);
  const metresOffRivers = (direction: Vec3): number => {
    if (dot(direction, up) < 0.5) return FAR_SIDE;
    const [x, z] = spotOf(direction);
    return Math.max(Math.abs(x - VOLUNA_RIVERS.middle[0]), Math.abs(z - VOLUNA_RIVERS.middle[1])) - VOLUNA_RIVERS.half;
  };
  const offRivers = twin('offRiverCountry', (direction: Vec3) => smoothstep(...VOLUNA_GRASSLANDS.offRivers, metresOffRivers(direction)), () => wgsl);
  const grasslands = grasslandsIn(VOLUNA_GRASSLANDS, VOLUNA_SHAPE.radius, { grows: beyond('grassBeyond', VOLUNA_GRASSLANDS.startsFrom), swells: offRivers });
  const { risesFrom, sinksToSalt, onPrairie } = VOLUNA_RANGES;
  const lowOnPrairie = twin('lowOnPrairie', (direction: Vec3, seed: number) => onPrairie + (1 - onPrairie) * grasslands.offSwells.measure(direction, seed), () => `
fn lowOnPrairie(direction: vec3f) -> f32 {
  return mix(${f(onPrairie)}, 1.0, offSwells(direction));
}
`, [grasslands.offSwells]);
  const inland = salt.inland(sinksToSalt);
  const offTheEdges = shareOfBoth('rangesOffTheEdges', beyond('rangesBeyond', risesFrom), inland);
  const ranges = softRanges(VOLUNA_RANGES, VOLUNA_SHAPE.radius, shareOfBoth('rangesMayRise', offTheEdges, lowOnPrairie));
  const peaksOffRivers = twin('peaksOffRivers', (direction: Vec3) => smoothstep(...VOLUNA_PEAKS.offRivers, metresOffRivers(direction)), () => wgsl);
  const peaksMayRise = shareOfBoth('peaksMayRise', shareOfBoth('peaksOffRoots', beyond('peaksBeyond', VOLUNA_PEAKS.risesFrom), peaksOffRivers), shareOfBoth('peaksInHighlands', inland, grasslands.highlands));
  const peaks = erodedRanges(VOLUNA_PEAKS, VOLUNA_SHAPE.radius, peaksMayRise);
  const woodsBeyond = (direction: Vec3): number => {
    const out = metresOut(direction);
    const { from, full, wanders } = WOODS_BEYOND;
    if (out <= 0 || out >= full + wanders) return Number(out > 0);
    return smoothstep(from, full, out + woodsWander(...spotOf(direction)) * smoothstep(0, wanders, out));
  };
  return { metresOut, grasslands, ranges, peaks, overMist, level: twin('ontoPlateau', levelled, () => wgsl), mouth: twin('inRiftMouth', (direction) => (metresOut(direction) > 0 ? 0 : 1 - smoothstep(...MOUTH.painted, offMouth(...spotOf(direction)))), () => wgsl), crossing: twin('onCrossingRoot', (direction) => (metresOut(direction) > 0 || offMouth(...spotOf(direction)) > 0 ? 0 : crossesAt(...spotOf(direction))), () => wgsl), opening: twin('overTheRoots', (direction) => Number(isOverRoots(direction)), () => wgsl), woodsOpen: twin('woodsBeyond', woodsBeyond, () => wgsl) };
}

const isDryGround = ({ wet }: PlacedOn): boolean => wet < 0.1;
const isByWater = ({ wet }: PlacedOn): boolean => wet < 0.45;
const isLevel = ({ slope }: PlacedOn): boolean => slope < 0.5;
const ON_LAND: ElementRule['suits'] = [isDryGround, isLevel];
const ON_SHORE: ElementRule['suits'] = [isByWater, isLevel];

const ruled = (kinds: readonly JungleKind[], suits: ElementRule['suits']): Record<string, ElementRule> => Object.fromEntries(kinds.map((kind) => [kind, { room: JUNGLE[kind].room, suits }]));

export const VOLUNA_BIOMES: Readonly<Record<string, BiomeRules>> = {
  jungle: { borders: ['shore', 'rift'], elements: ruled(JUNGLE_KINDS, ON_LAND) },
  shore: { borders: ['jungle', 'salt', 'rift'], elements: ruled(['funnel', 'spike'], ON_SHORE) },
  salt: { borders: ['shore'], elements: {} },
  rift: { borders: ['jungle', 'shore'], elements: {} },
  grassland: { borders: [], elements: {} },
};

export const PLATEAU_LAWN = { ground: [0.078, 0.101, 0.028], tips: [0.17, 0.235, 0.062] } as const;

export const VOLUNA_GROWTH = {
  bands: [
    { name: 'drift', like: 'the faint paler and deeper drifts on a grazed hill under broken cloud', metres: 11, stands: 0.3, weighs: 0.5 },
    { name: 'thicket', like: 'the slightly longer grass that gathers here and there on a pasture', metres: 4.3, stands: 0.1, weighs: 0.36 },
    { name: 'tussock', like: 'the rough nap of a hay meadow just before it turns smooth with distance', metres: 1.7, stands: 0.035, weighs: 0.24 },
  ],
  nap: 0.06,
  crisp: 0.4,
  scrub: { like: 'the quiet olive of a steppe hill where it turns steep', steepness: [0.02, 0.2], tint: [0.84, 0.88, 0.84] },
} as const satisfies LandGrowth;

export const VOLUNA_MEADOW = {
  shade: PLATEAU_LAWN.ground,
  sunny: [0.11, 0.155, 0.042],
  afar: { shade: PLATEAU_LAWN.ground, sunny: [0.11, 0.146, 0.042] },
  straw: PLATEAU_LAWN.tips,
  blades: {
    root: [0.6, 0.66, 0.6],
    tip: [1.45, 1.6, 0.95],
    deepClump: [0.74, 0.86, 0.9],
    sunnyClump: [1.2, 1.08, 0.95],
    glow: [0.78, 1, 0.24],
  },
  shades: { metres: 46, finer: 11, deep: [0.52, 0.66, 0.78], light: [1.5, 1.32, 1], afar: { deep: [0.88, 0.9, 0.88], light: [1.08, 1.07, 1] } },
  grows: VOLUNA_GROWTH,
  smooths: { lens: [30, 75], tuftsLeft: 0.25 },
} as const satisfies MeadowPaint;

export const VOLUNA_KEEPS_PATHS = [0.05, 0.35] as const;

export const VOLUNA_PATH_EARTH = [0.2, 0.122, 0.055] as const;

export const FALLING_LEAVES = [[0.42, 0.05, 0.02], [0.3, 0.026, 0.018], [0.5, 0.16, 0.028], [0.5, 0.25, 0.04], [0.46, 0.085, 0.022]] as const;

export const VOLUNA_SKY = {
  upright: [0, 1, 0],
  hole: { toward: [0.2, 0.53, 0.82], horizonKilometres: 60268, awayKilometres: 646e6, gain: 0.9, glint: { wide: 0.0035, gain: 0.5, tint: [0.75, 0.85, 1] } },
  globe: { toward: [-0.55, 0.24, 0.8], reach: 0.56, axis: [0.3, 0.93, -0.2], sun: [-0.62, 0.5, -0.6], gain: 0.95, showsByDay: 0.62, brighterByDay: 2.2, partsClouds: { share: 0.9, rise: [0.06, 0.3], round: [1.3, 0.85] } },
  spot: { across: 0.35, up: -0.36, wide: 0.27, tall: 0.13, spins: -14, tint: [0.72, 0.22, 0.1] },
  bands: { across: 3.4, shift: 0.12 },
  haze: { gain: 0.34, tall: 0.09 },
  cream: [1.5, 1.22, 0.9],
  ochre: [0.86, 0.5, 0.25],
  salmon: [0.98, 0.55, 0.4],
  umber: [0.42, 0.22, 0.13],
} as const satisfies PlanetSky;

export const VOLUNA_NIGHT = {
  silver: [0.55, 0.9, 1.5],
  gain: { land: 2.3, sky: 1.35 },
  zenith: [0.007, 0.02, 0.06],
  horizon: [0.045, 0.09, 0.17],
  horizonFalls: 0.25,
  underGiant: 0.8,
  far: { metres: 700, most: 0.75 },
  leavesAloft: [900, 2400],
} as const satisfies NightAir;

export const VOLUNA_DISTANCE = {
  metres: 800,
  grows: 1.25,
  most: 0.94,
  pools: { share: 0.8, over: 10, tall: 45 },
  day: { first: [0.12, 0.27, 0.44], middle: [0.27, 0.5, 0.88], last: [0.72, 0.93, 1.12] },
  lowSun: { first: [0.27, 0.14, 0.34], middle: [0.52, 0.24, 0.42], last: { sunward: [2.4, 1.25, 0.7], across: [0.8, 0.58, 0.95] } },
  sunward: 0.6,
  sky: { share: 0.55, rises: 0.07 },
} as const satisfies DistanceAir;

export const VOLUNA_SUN = { light: [1.06, 0.86, 0.6] } as const;

export const MIST = { settlesUnder: 260, partsClouds: [420, 1500] } as const;

export const VOLUNA_FILM: Partial<Film> = { shadowTint: [0.95, 0.985, 1.07], lightTint: [1.055, 1.0, 0.925], saturation: 1.14, vignette: 0.3 };

export const VOLUNA_CLOUDS: Cloudscape = {
  bottom: MIST.settlesUnder,
  top: 700,
  towers: { apart: 620, share: 0.56, tall: [160, 420], stout: [70, 120], leans: 0.35 },
  deck: { apart: 140, share: 0.72, tall: [40, 100], stout: [80, 130] },
  thickness: 0.09,
};

function placesIn(rift: Frame): NamedPlaces {
  const surface = Object.entries(SURFACE_VIEWS).map(([name, { stands: [x, z], faces: [toX, toZ], looksUp }]) => {
    const up = wayTo(rift, x, z);
    return [name, { up, toward: normalize(tangentPart(sub(wayTo(rift, toX, toZ), up), up)), pitch: looksUp }] as const;
  });
  return Object.fromEntries(surface);
}

function forestEdgeIn(rift: Frame, { cover }: Pick<SaltLand, 'cover'>, level: Reshape, seed: number): NamedPlaces {
  const { edge, deep, step, pitch, overGround } = FOREST_VIEW;
  const [wide, long] = [HALF[0] + edge, HALF[1] + edge];
  const around = Array.from({ length: Math.floor((2 * long) / step) }, (_, index) => [-1, 1].map((side) => ({ side, z: MIDDLE[1] - long + index * step }))).flat().filter(({ side, z }) => [wide, wide + deep].every((out) => cover.measure(wayTo(rift, MIDDLE[0] + side * out, z), seed) === 0));
  const thickIn = ({ side, z }: (typeof around)[number]): number => countryAt(wayTo(rift, MIDDLE[0] + side * (wide + deep), z), VOLUNA_SHAPE.radius, seed).toForest;
  const best = around.reduce((most, spot) => (thickIn(spot) > thickIn(most) ? spot : most));
  const [up, ahead] = [wide, wide + deep].map((out) => wayTo(rift, MIDDLE[0] + best.side * out, best.z)) as [Vec3, Vec3];
  return { 'giant-forest': { up, toward: normalize(tangentPart(sub(ahead, up), up)), pitch, above: level.measure(0, up, seed) + overGround } };
}

interface Prairie {
  readonly rift: Frame;
  readonly offSwells: Reading;
  readonly roughHeight: (up: Vec3, seed: number) => number;
  readonly heightAt: (up: Vec3, seed: number) => number;
}

function prairieIn({ rift, offSwells, roughHeight, heightAt }: Prairie, seed: number): NamedPlaces {
  const { reach, step, around, looks, pitch, overGround } = PRAIRIE_VIEW;
  const side = Array.from({ length: Math.floor((2 * reach) / step) + 1 }, (_, index) => index * step - reach);
  const bearings = Array.from({ length: looks }, (_, index) => (2 * Math.PI * index) / looks);
  const isGrass = (up: Vec3): boolean => offSwells.measure(up, seed) === 0;
  const seen = side.flatMap((x) => side.map((z) => [MIDDLE[0] + x, MIDDLE[1] + z] as const)).filter(([x, z]) => isGrass(wayTo(rift, x, z))).map(([x, z]) => {
    const ways = bearings.map((bearing) => wayTo(rift, x + around * Math.cos(bearing), z + around * Math.sin(bearing)));
    const drops = ways.map((way) => (isGrass(way) ? roughHeight(wayTo(rift, x, z), seed) - roughHeight(way, seed) : 0));
    return { up: wayTo(rift, x, z), ahead: ways[drops.indexOf(Math.max(...drops))]!, worth: drops.reduce((sum, drop) => sum + drop, 0) };
  });
  if (seen.length === 0) return {};
  const { up, ahead } = seen.reduce((best, spot) => (spot.worth > best.worth ? spot : best));
  return { prairie: { up, toward: normalize(tangentPart(sub(ahead, up), up)), pitch, get above() { return heightAt(up, seed) + overGround; } } };
}

function riversOf(rift: Frame, metresOut: (up: Vec3) => number, landforms: readonly Reshape[]): RiverLand {
  const { middle: [x, z], half, step, offRoots } = VOLUNA_RIVERS;
  const up = wayTo(rift, x, z);
  const aside = normalize(cross(up, rift.across));
  return riversIn({ country: { up, ahead: cross(aside, up), aside, radius: VOLUNA_SHAPE.radius, half, step }, isOpen: (at) => metresOut(at) > offRoots }, { terrain: VOLUNA_TERRAIN, landforms });
}

const facingGiant = ({ across, up, inward }: Frame): Vec3 => {
  const [x, y, z] = VOLUNA_SKY.globe.toward;
  return add(scale(across, x), add(scale(up, y), scale(inward, z)));
};

export function volunaAt(rift: Frame): PlanetRecipe {
  const salt = salarIn(rift, SALAR.filmDeep);
  const places = placesIn(rift);
  const { level, opening, mouth, crossing, overMist, woodsOpen: offTheRoots, ranges, peaks, grasslands, metresOut } = plateauIn(rift, salt);
  const { woods, dryShade, drySunny, mudShade, mudSunny } = SALT_FRINGE;
  const offTheShore = salt.inlandReading('woodsOffSalt', (metres) => smoothstep(...woods, metres), (metres) => `smoothstep(${woods.map(f).join(', ')}, ${metres})`);
  const chord = chordLandIn(rift);
  const woodsOpen = shareOfBoth('woodsOpen', shareOfBoth('woodsOffWater', offTheRoots, offTheShore), chord.offMouth);
  const mudBySalt = salt.inlandReading(FRINGE_MUD, (metres) => 1 - smoothstep(...SALT_FRINGE.mud, metres), muddyWgsl);
  const shore: readonly GroundTone[] = [
    { where: salt.inlandReading('dryByTheSalt', (metres) => 1 - smoothstep(...SALT_FRINGE.dry, metres), dryWgsl), shade: dryShade, sunny: drySunny },
    { where: mudBySalt, shade: mudShade, sunny: mudSunny },
  ];
  const wild = [level, grasslands.swells, ranges, peaks, salt.level];
  const running = riversOf(rift, metresOut, wild);
  const rivers = withLakes(running, { most: VOLUNA_RIVERS.lakes, isOpen: (at) => metresOut(at) > VOLUNA_RIVERS.offRoots, waysPatiently: (seed) => trails.waysPatiently(seed) }, { terrain: VOLUNA_TERRAIN, landforms: wild });
  const landforms = [...wild, rivers.level, salt.openMouths, chord.level];
  const heightWith = (forms: readonly Reshape[]): Prairie['heightAt'] => {
    const land = heightOf({ terrain: VOLUNA_TERRAIN, landforms: forms });
    return (up, seed) => land(...scale(up, VOLUNA_SHAPE.radius), seed);
  };
  const prairie = (seed: number): NamedPlaces => prairieIn({ rift, offSwells: grasslands.offSwells, roughHeight: heightWith(wild), heightAt: heightWith(landforms) }, seed);
  const forestEdge = (seed: number): NamedPlaces => forestEdgeIn(rift, salt, level, seed);
  const glades = clearingsIn(VOLUNA_CLEARINGS, VOLUNA_SHAPE.radius);
  const tallGroves = tallGrovesOn(VOLUNA_SHAPE.radius);
  const settled = heightOf({ terrain: VOLUNA_TERRAIN, landforms });
  const settledAt = (up: Vec3, seed: number): number => settled(...scale(up, VOLUNA_SHAPE.radius), seed);
  const chalet = chaletIn({
    radius: VOLUNA_SHAPE.radius,
    heightAt: settledAt,
    toWater: (up, seed) => rivers.riverAt(up, seed)?.toBank ?? Infinity,
    isFree: (up, metres, seed) => metresOut(up) > VOLUNA_RIVERS.offRoots + metres && settledAt(up, seed) > VOLUNA_TERRAIN.seaLevel,
    watersOf: (seed) => rivers.lakesOf(seed).map(({ middle }) => directionIn(rivers.country, middle)),
  });
  const airship = airshipIn({ radius: VOLUNA_SHAPE.radius, heightAt: settledAt, seenFrom: places.jungle!.up, looksAt: facingGiant(rift) });
  const trails: TrailLand = volunaTrails({ rift, clearings: glades, woodsOpen, metresOut, rivers: running, startsAt: (seed) => forestEdge(seed)['giant-forest']!.up, troddenOf: chalet.troddenOf }, { terrain: VOLUNA_TERRAIN, landforms: [...wild, running.level, salt.openMouths, chord.level] });
  return {
    name: 'Voluna',
    shape: VOLUNA_SHAPE,
    terrain: VOLUNA_TERRAIN,
    biome: VOLUNA_COVER,
    landforms,
    grasslands: grasslands.share,
    clearings: mostOfBoth('openToTheSky', glades, grasslands.share),
    tallGroves,
    rivers,
    trails,
    chalet,
    airship,
    cover: { bare: [rivers.cover, mudBySalt], mossed: [rivers.mossed], shore: rivers.shore, dryness: [], cold: [], salt: [salt.cover] },
    meadow: VOLUNA_MEADOW,
    driesToStraw: true,
    keepsPaths: VOLUNA_KEEPS_PATHS,
    pathEarth: VOLUNA_PATH_EARTH,
    grounds: [...groundsUnder(VOLUNA_SHAPE.radius), { where: tallGroves, ...TALL_GROVES.ground }, ...grasslands.tones, ...shore, { where: mouth, ...MOUTH.haze, isBare: true }, { where: crossing, ...MOUTH.roots, isBare: true }],
    cliffs: VOLUNA_CLIFFS,
    growsOverSea: PLATEAU.overWater / 2,
    sunlight: VOLUNA_SUN.light,
    mechanics: VOLUNA_MECHANICS,
    hasGardens: false,
    isUninhabited: true,
    openings: [opening],
    shafts: [chord.shaft],
    closing: { from: PLATEAU_BALL + FAR_PLAIN + LAND_CLOSES_FROM, shut: PLATEAU_BALL + FAR_PLAIN + SEEN_UNTIL, called: 'landClosesOver' },
    woodsOpen,
    skyUnderCrowns: VOLUNA_CROWNS.sky,
    goldenMist: true,
    film: VOLUNA_FILM,
    materials: true,
    speedBlur: true,
    wingVapour: true,
    leafFall: { shelteredWgsl: chalet.shelteredWgsl, where: shareOfBoth('leavesFall', shareOfBoth('crownStands', underCrown(VOLUNA_SHAPE.radius), woodsOpen), grasslands.offSwells), paints: FALLING_LEAVES },
    clouds: { ...VOLUNA_CLOUDS, partsOver: (up, seed) => Math.max(overMist(up), airship.partsClouds(up, seed)) },
    sky: skyIn(rift, VOLUNA_SKY),
    night: VOLUNA_NIGHT,
    distance: VOLUNA_DISTANCE,
    layers: STORYBOOK_LAYERS,
    places: (seed) => ({ ...places, ...forestEdge(seed), ...prairie(seed), ...airship.roomsOf(seed) }),
    landmarks: landmarksIn({ radius: VOLUNA_SHAPE.radius, seaLevel: VOLUNA_TERRAIN.seaLevel, heightAt: settledAt, metresFromLake: salt.inlandMetres, isOpen: (up) => metresOut(up) > VOLUNA_RIVERS.offRoots, rivers, trails, chalet, airship }),
    biomes: { ...VOLUNA_BIOMES, ...STORYBOOK_BIOMES },
  };
}
