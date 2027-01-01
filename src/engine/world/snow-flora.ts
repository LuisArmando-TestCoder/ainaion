/** @central What grows and burns on open snow. Three trees and four bushes are built from overlapping blade leaves in dark grey-purples, violets and blues, every leaf a neighbour of the next in hue, the way an Impressionist builds one colour from many; the GPU lays sparkling snow on whatever faces up. Between them, far apart, stand fires, each with a street lamp beside it. SNOW_WILD_KINDS lists them; the shares say how much of the open snow each takes. */
import type { Vec3 } from '../math/index.ts';
import { CAMP_FIRE_PARTS, FIRE_BASKET_PARTS } from './fire.ts';
import { gardenPart, ownPaint, type GardenPart, type PartPaint } from './garden-part.ts';
import type { GrassLayer } from './grass-field.ts';
import { LAMP_LIGHTS } from './lamp-lights.ts';
import type { BarkHabitName } from '../mappings/textures/index.ts';
import { along, lathe, type Loft } from './loft.ts';
import { LIMB_LOFT, limbLoft, type LoftedLimb } from './limb-loft.ts';
import type { BiomeRules, ElementRule } from './placement-rules.ts';
import type { SolidSet } from './solid-set.ts';
import { STREET_LAMP_POST_PARTS, STREET_LANTERN_PARTS } from './street-lamp.ts';

export const SNOW_WILD_LAYER: GrassLayer = {
  name: 'snow wild',
  spacing: 2,
  snapCells: 6,
  growsFrom: 0,
  grownBy: 0,
  fadeStart: 110,
  fadeEnd: 130,
  width: 0,
  tufts: 1,
  tallness: 1,
  groundLight: 0,
  cameraFadeStart: 260,
  cameraFadeEnd: 300,
  visibleFrom: 600,
  salt: 71,
};

export const SNOW_WILD = {
  snowAtLeast: 0.7,
  aboveSea: 0.5,
  treeShare: 0.016,
  bushShare: 0.11,
  fireShare: 0.0022,
  thicketMetres: 17,
  thicketFrom: -0.25,
  thicketFull: 0.35,
  sparsest: 0.12,
  nudge: 1.6,
  leastSize: 0.72,
  mostSize: 1.3,
} as const;

export const LEAF_PAINTS = {
  plumGrey: [0.075, 0.062, 0.115],
  slate: [0.105, 0.11, 0.17],
  violet: [0.115, 0.06, 0.27],
  indigo: [0.045, 0.05, 0.21],
  mauve: [0.27, 0.18, 0.4],
  cobalt: [0.03, 0.09, 0.5],
  cornflower: [0.14, 0.24, 0.66],
  glacier: [0.2, 0.42, 0.72],
  bark: [0.05, 0.043, 0.075],
  berry: [0.95, 0.52, 0.12],
} as const;

const TRUNK = { pine: 0.26, crown: 0.3, cypress: 0.2, bush: 0.12 } as const;
const standing = (stem: number, tall: number): ElementRule => ({ room: { stem, spread: stem, from: 0, to: tall }, suits: [({ wet }) => wet === 0] });

export const SNOW_THICKET: BiomeRules = {
  borders: [],
  elements: {
    'violet pine': standing(TRUNK.pine, 5.6),
    'plum crown': standing(TRUNK.crown, 4.7),
    'night cypress': standing(TRUNK.cypress, 3),
    'mauve dome': standing(TRUNK.bush, 0.7),
    'spear bush': standing(TRUNK.bush, 0.8),
    'cane bush': standing(TRUNK.bush, 0.5),
    'berry bush': standing(TRUNK.bush, 0.6),
  },
};

type PaintName = keyof typeof LEAF_PAINTS;

const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));
const FOLLOWS_OWN = 0.78;
const painted = (name: PaintName, role: PartPaint['role'] = 'support'): PartPaint => ownPaint(LEAF_PAINTS[name], FOLLOWS_OWN, role);
const scatterOf = (index: number, salt: number): number => {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

interface Blade {
  readonly root: Vec3;
  readonly turn: number;
  readonly rise: number;
  readonly droop: number;
  readonly length: number;
  readonly wide: number;
}

const BLADE = [[0, 0.35], [0.4, 1], [0.78, 0.7], [1, 0.05]] as const;

function blade({ root, turn, rise, droop, length, wide }: Blade): Loft {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return along(BLADE.map(([reach, share]) => {
    const out = Math.cos(rise) * reach * length;
    return { at: [root[0] + c * out, root[1] + Math.sin(rise) * reach * length - droop * length * reach * reach, root[2] + s * out] as const, wide: wide * share, tall: 0.012 + wide * 0.05 * share };
  }), 4, rise > 1.2 ? [-s, 0, c] : [0, 1, 0]);
}

const leaves = (count: number, paints: readonly PaintName[], at: (index: number, share: number) => Blade): readonly GardenPart[] =>
  Array.from({ length: count }, (_, index) => gardenPart(blade(at(index, index / (count - 1))), painted(paints[Math.floor(scatterOf(index, 3) * paints.length)]!), { faceted: true, matter: 'leaf' }));

const woodOf = (bark: BarkHabitName) => (limb: LoftedLimb): GardenPart => gardenPart(limbLoft(limb), painted('bark', 'dark'), { matter: 'bark', bark });
const scaly = woodOf('scaly');
const ringed = woodOf('ringed');

const violetPine = [
  scaly({ form: 'standing', own: 0.37, sunk: 0.4, points: [[0, -0.1, 0], [0.03, 0.5, 0.01], [-0.04, 1.4, 0.05], [0.03, 2.5, -0.02], [-0.01, 3.9, 0.02], [0, 5.4, 0]], girths: [0.21, 0.19, 0.165, 0.13, 0.08, 0.02] }),
  ...leaves(84, ['plumGrey', 'plumGrey', 'violet', 'slate', 'indigo'], (index, share) => {
    const span = 1 - share;
    return { root: [0, 1 + 4.5 * share, 0], turn: index * GOLDEN_TURN, rise: 0.12 + 0.5 * share, droop: 0.42 - 0.2 * share, length: 0.35 + 1.75 * span ** 0.85 * (0.85 + 0.3 * scatterOf(index, 5)), wide: 0.08 + 0.2 * span };
  }),
];

const plumCrown = [
  ringed({ form: 'standing', own: 0.71, sunk: 0.4, points: [[0, -0.1, 0], [0.05, 0.4, -0.02], [0.02, 1, 0.05], [0.09, 1.7, 0.03], [0.15, 2.6, 0.05]], girths: [0.23, 0.205, 0.18, 0.155, 0.11] }),
  ringed({ form: 'bough', own: 0.13, points: [[0.09, 1.7, 0.03], [0.32, 2.3, 0.18], [0.62, 2.9, 0.3], [1.09, 3.7, 0.43]], girths: [0.12, 0.1, 0.08, 0.025] }),
  ringed({ form: 'bough', own: 0.57, points: [[0.09, 1.7, 0.03], [-0.1, 2.3, -0.22], [-0.38, 2.9, -0.44], [-0.75, 3.7, -0.69]], girths: [0.12, 0.1, 0.08, 0.025] }),
  ...leaves(92, ['plumGrey', 'violet', 'indigo', 'mauve', 'slate', 'plumGrey'], (index, share) => {
    const height = 1 - 1.25 * share;
    const ring = Math.sqrt(Math.max(0, 1 - height * height));
    const turn = index * GOLDEN_TURN;
    return { root: [0.12 + Math.cos(turn) * ring * 1.1, 3.4 + height * 0.8, 0.04 + Math.sin(turn) * ring * 1.1], turn: turn + (scatterOf(index, 7) - 0.5), rise: height * 0.9, droop: 0.25, length: 0.75 + 0.5 * scatterOf(index, 9), wide: 0.2 + 0.08 * scatterOf(index, 11) };
  }),
];

const nightCypress = leaves(70, ['indigo', 'cobalt', 'violet', 'plumGrey', 'indigo'], (index, share) => {
  const turn = index * GOLDEN_TURN;
  const body = 0.42 * Math.sin(Math.PI * (0.16 + 0.8 * share)) ** 0.8;
  return { root: [Math.cos(turn) * body * 0.6, 0.05 + 2.5 * share, Math.sin(turn) * body * 0.6], turn, rise: 1.02, droop: 0, length: 0.55, wide: 0.12 };
});

const domeOf = (paints: readonly PaintName[], count: number, radius: number, height: number, long: number): readonly GardenPart[] =>
  leaves(count, paints, (index, share) => {
    const up = 1 - 0.98 * share;
    const ring = Math.sqrt(1 - up * up);
    const turn = index * GOLDEN_TURN;
    return { root: [Math.cos(turn) * ring * radius * 0.7, up * height * 0.75, Math.sin(turn) * ring * radius * 0.7], turn: turn + 0.7 * (scatterOf(index, 13) - 0.5), rise: 0.12 + up * 0.8, droop: 0.3, length: long, wide: long * 0.32 };
  });

const spearBush = leaves(34, ['cobalt', 'cornflower', 'glacier', 'cobalt', 'indigo'], (index, share) => ({ root: [0, -0.04, 0], turn: index * GOLDEN_TURN, rise: 1.36 - 1.05 * share, droop: 0.08 + 0.12 * share, length: 0.72 + 0.35 * scatterOf(index, 17), wide: 0.065 }));

const caneBush = leaves(36, ['mauve', 'violet', 'plumGrey', 'mauve'], (index, share) => ({ root: [0, -0.02, 0], turn: index * GOLDEN_TURN, rise: 1.18 - 0.35 * share, droop: 0.62 + 0.3 * share, length: 1.15 + 0.4 * scatterOf(index, 19), wide: 0.04 }));

const berries = Array.from({ length: 12 }, (_, index) => {
  const turn = index * GOLDEN_TURN;
  const up = 0.9 - 0.06 * index;
  const ring = Math.sqrt(1 - up * up);
  return gardenPart(lathe([[0, 0.02], [0.02, 0.035], [0.045, 0.034], [0.062, 0.018]], 6, [Math.cos(turn) * ring * 0.62, up * 0.58, Math.sin(turn) * ring * 0.62]), painted('berry', 'accent'));
});

export const SNOW_TREES = ['violet pine', 'plum crown', 'night cypress'] as const;
export const SNOW_BUSHES = ['mauve dome', 'spear bush', 'cane bush', 'berry bush'] as const;
export const SNOW_WILD_KINDS = [...SNOW_TREES, ...SNOW_BUSHES, 'camp fire', 'fire basket', 'lamp post', 'lantern'] as const;
export type SnowWildKind = (typeof SNOW_WILD_KINDS)[number];

export const SNOW_WILD_SOLIDS: SolidSet<SnowWildKind> = {
  'violet pine': { parts: violetPine, motion: 'sway', reachMetres: 130, plainFromMetres: LIMB_LOFT.until },
  'plum crown': { parts: plumCrown, motion: 'sway', reachMetres: 130, plainFromMetres: LIMB_LOFT.until },
  'night cypress': { parts: nightCypress, motion: 'sway', reachMetres: 110 },
  'mauve dome': { parts: domeOf(['mauve', 'violet', 'plumGrey', 'violet'], 44, 0.6, 0.62, 0.42), motion: 'sway', reachMetres: 62 },
  'spear bush': { parts: spearBush, motion: 'sway', reachMetres: 62 },
  'cane bush': { parts: caneBush, motion: 'sway', reachMetres: 62 },
  'berry bush': { parts: [...domeOf(['indigo', 'cobalt', 'cornflower', 'slate'], 40, 0.62, 0.6, 0.36), ...berries], motion: 'sway', reachMetres: 62 },
  'camp fire': { parts: CAMP_FIRE_PARTS, motion: 'still', reachMetres: 130, light: LAMP_LIGHTS.campFire },
  'fire basket': { parts: FIRE_BASKET_PARTS, motion: 'still', reachMetres: 130, light: LAMP_LIGHTS.fireBasket },
  'lamp post': { parts: STREET_LAMP_POST_PARTS, motion: 'still', reachMetres: 130 },
  lantern: { parts: STREET_LANTERN_PARTS, motion: 'float', reachMetres: 130, light: LAMP_LIGHTS.street },
};
