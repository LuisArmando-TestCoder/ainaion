export const WORLD_SEED = 7;

export const TERRAIN = {
  warpFrequency: 0.0021,
  warpAmplitude: 150,
  duneFrequency: 0.0036,
  duneAmplitude: 32,
  duneStretch: 1.8,
  duneDetailWeight: 0.22,
  swellFrequency: 0.011,
  swellAmplitude: 5,
  swellOctaves: 3,
  ridgeSharpness: 1.6,
  ridgeExponent: 1.7,
  windX: 0.8253356149,
  windZ: 0.5646424734,
  rippleFrequency: 22,
} as const;

export const SUNLIGHT = {
  marchSteps: 40,
  firstStep: 1,
  stepGrowth: 1.15,
  penumbra: 10,
} as const;

export const FOOTPRINT = {
  length: 0.15,
  width: 0.065,
  depth: 0.05,
  capacity: 128,
  fillSeconds: 120,
} as const;
