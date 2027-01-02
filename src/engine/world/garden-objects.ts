/** @central The objects that furnish a garden, each placed by the garden's own plan and painted from the palette that rules the biome it stands in. Lamp posts and benches stand on the lawn or a bed right beside a path, so they line the walks; rail fences run along the pond banks; a torii spans every gate in the hedge; paper lanterns float on the ponds. Lanterns glow once the sun is low; lamps glow until dawn, when their lanterns lift off the posts to float through the day (floating-lanterns.ts). GARDEN_GROUND holds how much room each of them takes, so nothing stands in the pillar of a gate. Each object is a list of painted lofts in its own frame: x towards what it faces, y up, z along its length. */
import { gardenPart, ownPaint, palettePaint } from './garden-part.ts';
import type { GrassLayer } from './grass-field.ts';
import { along, lathe, moved, type Loft, type Turned } from './loft.ts';
import { LAMP_LIGHTS } from './lamp-lights.ts';
import { apartIn, type BiomeRules, type ElementRule } from './placement-rules.ts';
import type { SolidSet } from './solid-set.ts';
import { STREET_LAMP_POST_PARTS, STREET_LANTERN_PARTS } from './street-lamp.ts';
import { TORII_PARTS } from './torii.ts';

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

export const GARDEN_OBJECT_KINDS = ['lamp post', 'pond lantern', 'fence', 'garden gate', 'bench', 'lantern'] as const;
export type GardenObjectKind = (typeof GARDEN_OBJECT_KINDS)[number];
export type GardenFurnishing = Exclude<GardenObjectKind, 'garden gate' | 'lantern'>;

const BAMBOO = ownPaint([0.36, 0.33, 0.12], 0.55, 'support');
const WOOD = ownPaint([0.2, 0.09, 0.04], 0.6, 'support');

function cane(length: number, radius: number): Loft {
  const joints = Math.round(length / 0.3);
  const profile = Array.from({ length: joints }, (_, joint): readonly Turned[] => {
    const low = (joint / joints) * length;
    const high = ((joint + 1) / joints) * length;
    return [[low + 0.012, radius], [high - 0.018, radius * 0.96], [high - 0.004, radius * 1.16]];
  }).flat();
  return lathe(profile, 10);
}

const lying = (loft: Loft, height: number): Loft => ({ ...loft, rings: loft.rings.map((ring) => ({ ...ring, at: [0, height + ring.at[0], ring.at[1]] as const, wide: [ring.wide[0], 0, 0] as const, tall: [0, ring.tall[2], 0] as const })) });
const rail = (height: number): Loft => moved(lying(cane(2.24, 0.03), height), [0, 0, -1.12]);
export const GARDEN_BENCH = { top: 0.46, thick: 0.025, half: 0.75, planks: [-0.17, 0, 0.17], wide: 0.075 } as const;
const plank = (x: number, height: number, half: number, wide: number, thick: number): Loft => along([-1, -0.96, 0, 0.96, 1].map((share) => ({ at: [x, height, share * half] as const, wide: wide * (Math.abs(share) === 1 ? 0.8 : 1), tall: thick, square: 0.7 })), 16);
const benchLeg = (x: number, z: number): Loft => lathe([[-0.2, 0.035], [0.2, 0.026], [0.43, 0.034]], 10, [x, 0, z]);

export const GARDEN_FURNITURE: SolidSet<GardenObjectKind> = {
  'lamp post': { parts: STREET_LAMP_POST_PARTS, motion: 'still', reachMetres: 140 },
  lantern: { parts: STREET_LANTERN_PARTS, motion: 'float', reachMetres: 140, light: LAMP_LIGHTS.street },
  'pond lantern': { motion: 'bob', reachMetres: 140, light: LAMP_LIGHTS.pond, parts: [
    gardenPart(lathe([[0.03, 0.15], [0.08, 0.185], [0.17, 0.2], [0.26, 0.185], [0.31, 0.15]], 16), palettePaint('light'), { matter: 'lamp' }),
    gardenPart(lathe([[-0.04, 0.2], [0.03, 0.21], [0.04, 0.16]], 16), WOOD, { matter: 'post' }),
    gardenPart(lathe([[0.3, 0.155], [0.33, 0.155], [0.34, 0.11]], 16), WOOD, { matter: 'post' }),
  ] },
  fence: { motion: 'still', reachMetres: 140, parts: [gardenPart(moved(cane(1.2, 0.05), [0, -0.3, -1]), BAMBOO, { matter: 'post' }), gardenPart(moved(cane(1.2, 0.05), [0, -0.3, 1]), BAMBOO, { matter: 'post' }), gardenPart(rail(0.72), BAMBOO, { matter: 'beam' }), gardenPart(rail(0.4), BAMBOO, { matter: 'beam' })] },
  'garden gate': { parts: TORII_PARTS, motion: 'still', reachMetres: 140 },
  bench: { motion: 'still', reachMetres: 140, parts: [...GARDEN_BENCH.planks.map((x) => gardenPart(plank(x, GARDEN_BENCH.top, GARDEN_BENCH.half, GARDEN_BENCH.wide, GARDEN_BENCH.thick), WOOD, { matter: 'beam' })), ...[-0.15, 0.15].flatMap((x) => [-0.58, 0.58].map((z) => gardenPart(benchLeg(x, z), WOOD, { matter: 'post' })))] },
};

export const furnitureNumber = (kind: GardenObjectKind): number => Object.keys(GARDEN_FURNITURE).indexOf(kind);

export const GARDEN_OBJECTS = {
  lampShare: 0.16,
  benchShare: 0.05,
  besidePathMetres: 1,
  lanternShare: 0.3,
  fenceFromBankMetres: 1.5,
  gateFromRimMetres: 0.5,
  gateSearchMetres: 3,
  aboveSea: 0.2,
  leansNowhere: 1e-4,
} as const;

const standing = (reach: number): ElementRule => ({ room: { stem: reach, spread: reach, from: 0, to: 1 }, suits: [] });

export const GARDEN_GROUND: BiomeRules = {
  borders: [],
  elements: {
    'gate pillar': standing(0.3),
    'lamp post': standing(0.2),
    bench: standing(0.73),
    fence: standing(0.35),
    'pond lantern': standing(0.21),
  },
};

const furnitureApart = apartIn(GARDEN_GROUND);
export const metresFromPillar = (kind: GardenFurnishing): number => furnitureApart({ kind, size: 1 }, { kind: 'gate pillar', size: 1 });

