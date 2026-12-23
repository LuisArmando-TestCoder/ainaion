/** @central The objects that furnish a garden, each placed by the garden's own plan and painted from the palette that rules the biome it stands in. Lamp posts and benches stand on the lawn or a bed right beside a path, so they line the walks; rail fences run along the pond banks; a flower arch spans every gate in the hedge; paper lanterns float on the ponds. Lanterns glow once the sun is low; lamps glow for as long as they are lamps, because by day each one is a bird (lamp-birds.ts). Each object is a few boxes, listed here in its own frame: x towards what it faces, y up, z along its length. */
import type { GrassLayer } from './grass-field.ts';
import { BIRD_PIVOT_HEIGHT, LAMP_BIRD_PARTS } from './lamp-birds.ts';
import { lampLight } from './lamp-light.ts';
import type { ROLE_NAMES } from './palette-harmony.ts';

type RoleName = (typeof ROLE_NAMES)[number];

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

export const GARDEN_OBJECT_KINDS = ['lamp post', 'pond lantern', 'fence', 'flower arch', 'bench'] as const;
export type GardenObjectKind = (typeof GARDEN_OBJECT_KINDS)[number];

export interface GardenObjectPart {
  readonly half: readonly [number, number, number];
  readonly middle: readonly [number, number, number];
  readonly role: RoleName;
  readonly shade: number;
  readonly glows: boolean;
}

const part = (half: GardenObjectPart['half'], middle: GardenObjectPart['middle'], role: RoleName, shade: number, glows = false): GardenObjectPart => ({ half, middle, role, shade, glows });
const NOTHING = part([0, 0, 0], [0, 0, 0], 'dark', 0);

export const GARDEN_OBJECT_PARTS = LAMP_BIRD_PARTS.length;

const furnish = (...parts: readonly GardenObjectPart[]): readonly GardenObjectPart[] => [...parts, ...Array.from({ length: GARDEN_OBJECT_PARTS - parts.length }, () => NOTHING)];

export const GARDEN_FURNITURE: Readonly<Record<GardenObjectKind, readonly GardenObjectPart[]>> = {
  'lamp post': furnish(part([0.05, 1.2, 0.05], [0, 1.2, 0], 'dark', 0.45), part([0.16, 0.2, 0.16], [0, 2.6, 0], 'light', 1, true), part([0.25, 0.05, 0.125], [0, 2.85, -0.125], 'accent', 1), part([0.25, 0.05, 0.125], [0, 2.85, 0.125], 'accent', 1), part([0.08, 0.08, 0.08], [0, BIRD_PIVOT_HEIGHT, 0], 'light', 1), part([0.04, 0.02, 0.02], [0, BIRD_PIVOT_HEIGHT, 0], 'accent', 1)),
  'pond lantern': furnish(part([0.2, 0.15, 0.2], [0, 0.15, 0], 'light', 1, true)),
  fence: furnish(part([0.06, 0.45, 0.06], [0, 0.45, -1], 'dark', 0.6), part([0.06, 0.45, 0.06], [0, 0.45, 1], 'dark', 0.6), part([0.035, 0.05, 1.1], [0, 0.72, 0], 'support', 0.8)),
  'flower arch': furnish(part([0.12, 1.4, 0.12], [0, 1.4, -1.35], 'support', 0.7), part([0.12, 1.4, 0.12], [0, 1.4, 1.35], 'support', 0.7), part([0.32, 0.26, 1.67], [0, 2.9, 0], 'accent', 1)),
  bench: furnish(part([0.24, 0.04, 0.7], [0, 0.46, 0], 'support', 0.9), part([0.04, 0.24, 0.7], [-0.24, 0.74, 0], 'support', 0.9), part([0.16, 0.21, 0.58], [0, 0.21, 0], 'dark', 0.5)),
};

export const GARDEN_OBJECTS = {
  lampShare: 0.16,
  benchShare: 0.05,
  besidePathMetres: 1,
  lanternShare: 0.3,
  fenceFromBankMetres: 1.5,
  archFromRimMetres: 0.5,
  archSearchMetres: 3,
  floatBobMetres: 0.03,
  floatBobSeconds: 3.4,
  glow: lampLight(9),
  glowFollowsPalette: 0.35,
  glowsBelowSun: 0.16,
  fullGlowBelowSun: -0.02,
  aboveSea: 0.2,
} as const;

export const GARDEN_OBJECT_VERTICES = GARDEN_OBJECT_PARTS * 36;
export const GARDEN_OBJECT_FLOATS = 12;
