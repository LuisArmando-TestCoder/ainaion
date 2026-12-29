import { FOOTPRINT, PLANET } from './terrain-params.ts';

export const CRACKS_PER_FRAME = 32;

export const SAND = {
  size: 768,
  cellMetres: 0.03,
  reposeSlope: 0.55,
  slumpRate: 0.2,
  deepest: 0.09,
  highest: 0.06,
  stampReach: 0.6,
  stampsPerFrame: FOOTPRINT.capacity + 2 + CRACKS_PER_FRAME,
  stampFloats: 16,
  headerFloats: 16,
  weatherSeconds: 1,
  weatherBurst: 5,
  windSpread: 0.006,
  windAcross: 0.25,
  windDrift: 0.01,
  faceReach: 0.3,
} as const;

export const SAND_RIPPLE = {
  shallowPhasePerMetre: 26,
  steepPhasePerMetre: 18,
  strength: 0.07,
  bendFrequency: 0.12,
  bendAmplitude: 3.5,
  fineBendFrequency: 0.45,
  fineBendAmplitude: 1.2,
  steepBendShare: 0.6,
  steepStart: 0.05,
  steepEnd: 0.2,
  steepDownhillShare: 0.35,
  driftMetresPerSecond: 0.004,
  erasedAtDepth: 0.012,
} as const;

export const SAND_CELLS_PER_UNIT = PLANET.radius / SAND.cellMetres;
export const SAND_FLOATS = SAND.headerFloats + SAND.stampsPerFrame * SAND.stampFloats;
