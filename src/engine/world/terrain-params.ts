import type { LastLight } from './last-light.ts';

export const WORLD_SEED = 7;

export const PLANET = {
  radius: 420,
  terrainCeiling: 64,
  chunksPerFace: 16,
  chunkQuads: 32,
  skirtDepth: 2,
  atmosphereHeight: 95,
  sunGoneAt: -4,
  sunWholeFrom: 10,
} as const;

export const TERRAIN = {
  baseHeight: 4.5,
  continentFrequency: 0.0045,
  continentOctaves: 4,
  continentAmplitude: 7,
  basinFloor: -0.3,
  basinSmoothing: 0.35,
  mountainFrequency: 0.011,
  mountainOctaves: 5,
  mountainAmplitude: 40,
  mountainErosion: 1.2,
  mountainMaskFrequency: 0.0042,
  mountainMaskLow: 0.08,
  mountainMaskHigh: 0.42,
  craterCell: 34,
  craterChance: 0.12,
  craterMinRadius: 4,
  craterMaxRadius: 12,
  craterDepth: 0.28,
  craterFloor: -0.55,
  craterRimWidth: 0.35,
  craterRimSteepness: 0.6,
  craterSmoothing: 0.3,
  warpFrequency: 0.011,
  warpAmplitude: 22,
  duneFrequency: 0.021,
  duneAmplitude: 5.5,
  duneStretch: 1.9,
  duneDetailWeight: 0.25,
  duneWindwardSharpness: 1.2,
  duneLeeSharpness: 2.2,
  duneSideSoftness: 0.9,
  ridgeSharpness: 1.6,
  ridgeExponent: 1.7,
  swellFrequency: 0.05,
  swellAmplitude: 1.0,
  swellOctaves: 3,
  moistureFrequency: 0.0032,
  moistureOctaves: 3,
  moistureNoise: 0.9,
  desertBeltInner: 0.3,
  desertBeltOuter: 0.62,
  desertBeltDryness: 0.75,
  wetEdge: 0.12,
  dryEdge: 0.72,
  hillFrequency: 0.024,
  hillOctaves: 4,
  hillAmplitude: 2.6,
  seaLevel: 5.0,
  snowLatitude: 0.8,
  snowLapse: 0.025,
  windX: 0.62,
  windY: 0.35,
  windZ: 0.70,
} as const;

type Tuned<Table> = { readonly [Knob in keyof Table]: number };
export type PlanetShape = Tuned<typeof PLANET> & { readonly lastLight?: LastLight };
export type TerrainTable = Tuned<typeof TERRAIN>;

export const FOOTPRINT = {
  length: 0.15,
  width: 0.065,
  depth: 0.05,
  capacity: 128,
  fillSeconds: 300,
} as const;

export const TRAIL = {
  width: 0.075,
  depth: 0.026,
  slideWidth: 0.11,
  slideDepth: 0.05,
  dragHeight: 0.22,
  shortestStep: 0.005,
  longestStep: 2,
} as const;

export const BIOME = {
  rockSteepStart: 0.1,
  rockSteepEnd: 0.48,
  slopeSpan: 4,
  rockNoise: 0.14,
  rockNoiseFrequency: 0.2,
  meadowDryStart: 0.08,
  meadowDryEnd: 0.92,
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
} as const;

export type BiomeTable = Tuned<typeof BIOME>;
