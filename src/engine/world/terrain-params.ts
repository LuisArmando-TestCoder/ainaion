export const WORLD_SEED = 7;

export const PLANET = {
  frequency: 96,
  chunkFrequency: 8,
  radius: 137,
  layerHeight: 0.5,
  layers: 32,
  atmosphereHeight: 95,
} as const;

export const TERRAIN = {
  baseHeight: 3,
  warpFrequency: 0.011,
  warpAmplitude: 22,
  duneFrequency: 0.021,
  duneAmplitude: 5.5,
  duneStretch: 1.9,
  duneDetailWeight: 0.25,
  ridgeSharpness: 1.6,
  ridgeExponent: 1.7,
  swellFrequency: 0.05,
  swellAmplitude: 1.0,
  swellOctaves: 3,
  overhangBand: 3,
  overhangFrequency: 0.26,
  overhangAmplitude: 1.9,
  windX: 0.62,
  windY: 0.35,
  windZ: 0.70,
} as const;

export const FOOTPRINT = {
  length: 0.15,
  width: 0.065,
  depth: 0.05,
  capacity: 128,
  fillSeconds: 120,
} as const;
