/** @central The objects that furnish a garden, each placed by the garden's own plan and painted from the palette that rules the biome it stands in. Lamp posts stand on the lawn or a bed right beside a path, so they line the walks; paper lanterns float on the ponds. Both glow once the sun is low. */
import type { GrassLayer } from './grass-field.ts';

export const GARDEN_OBJECT_LAYER: GrassLayer = {
  name: 'garden objects',
  spacing: 2,
  snapCells: 6,
  growsFrom: 0,
  grownBy: 0,
  fadeStart: 120,
  fadeEnd: 140,
  width: 0,
  tufts: 1,
  tallness: 1,
  groundLight: 0,
  cameraFadeStart: 260,
  cameraFadeEnd: 300,
  visibleFrom: 600,
  salt: 59,
};

export const GARDEN_OBJECT_KINDS = ['lamp post', 'pond lantern'] as const;

export const GARDEN_OBJECTS = {
  lampShare: 0.16,
  lampBesidePathMetres: 1,
  lanternShare: 0.3,
  poleHalfWidth: 0.05,
  poleHeight: 2.4,
  lampHalfWidth: 0.16,
  lampHeight: 0.4,
  capHalfWidth: 0.25,
  capHeight: 0.1,
  floatHalfWidth: 0.2,
  floatHeight: 0.3,
  floatBobMetres: 0.03,
  floatBobSeconds: 3.4,
  poleShade: 0.45,
  glow: [9, 4.6, 1.6],
  glowFollowsPalette: 0.35,
  glowsBelowSun: 0.16,
  fullGlowBelowSun: -0.02,
  aboveSea: 0.2,
} as const;

export const GARDEN_OBJECT_PARTS = 3;
export const GARDEN_OBJECT_VERTICES = GARDEN_OBJECT_PARTS * 36;
export const GARDEN_OBJECT_FLOATS = 12;
