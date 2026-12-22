import { FOOTPRINT, PLANET } from './terrain-params.ts';

export const SAND = {
  size: 768,
  cellMetres: 0.03,
  reposeSlope: 0.55,
  slumpRate: 0.2,
  deepest: 0.09,
  highest: 0.06,
  stampReach: 0.6,
  stampsPerFrame: FOOTPRINT.capacity + 2,
  stampFloats: 16,
  headerFloats: 12,
  faceReach: 0.3,
} as const;

export const SAND_CELLS_PER_UNIT = PLANET.radius / SAND.cellMetres;
export const SAND_FLOATS = SAND.headerFloats + SAND.stampsPerFrame * SAND.stampFloats;
