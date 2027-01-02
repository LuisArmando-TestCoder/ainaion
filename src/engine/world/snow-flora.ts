/** @central What grows and burns on open snow. Three kinds of tree, each in the two lives the cold leaves it, and four bushes are built from overlapping blade leaves in dark grey-purples, violets and blues, every leaf a neighbour of the next in hue, the way an Impressionist builds one colour from many; the GPU lays sparkling snow on whatever faces up. Between them, far apart, stand fires, each with a street lamp beside it. SNOW_WILD_KINDS lists them; the shares say how much of the open snow each takes. */
import type { Vec3 } from '../math/index.ts';
import type { Place } from '../mappings/places/index.ts';
import { CAMP_FIRE_PARTS, FIRE_BASKET_PARTS } from './fire.ts';
import { gardenPart, ownPaint, type GardenPart, type PartPaint } from './garden-part.ts';
import type { GrassLayer } from './grass-field.ts';
import { LAMP_LIGHTS } from './lamp-lights.ts';
import type { BarkHabitName } from '../mappings/textures/index.ts';
import { along, lathe, type Loft } from './loft.ts';
import { LIMB_LOFT, limbLoft, type LoftedLimb } from './limb-loft.ts';
import type { BiomeRules, ElementRule } from './placement-rules.ts';
import { TREE_LIVES } from './tree-lives.ts';
import type { SolidSet } from './solid-set.ts';
import { STREET_LAMP_POST_PARTS, STREET_LANTERN_PARTS } from './street-lamp.ts';
import { WOOD_STANCE } from './wood-stance.ts';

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

const TRUNK = { pine: 0.26, crown: 0.3, old: 0.34, cypress: 0.2, bush: 0.12 } as const;
const standing = (stem: number, tall: number): ElementRule => ({ room: { stem, spread: stem, from: 0, to: tall }, suits: [({ wet }) => wet === 0] });

export const SNOW_THICKET: BiomeRules = {
  borders: [],
  elements: {
    'violet pine': standing(TRUNK.pine, 5.6),
    'bent pine': standing(TRUNK.pine, 4.4),
    'plum crown': standing(TRUNK.crown, 4.7),
    'old plum': standing(TRUNK.old, 3.8),
    'night cypress': standing(TRUNK.cypress, 3),
    'bent cypress': standing(TRUNK.cypress, 2.6),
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

const woodOf = (bark: BarkHabitName) => (limb: LoftedLimb): GardenPart => gardenPart(limbLoft(limb), painted('bark', 'dark'), { matter: 'bark', bark, stance: WOOD_STANCE[limb.form] });
const scaly = woodOf('scaly');
const ringed = woodOf('ringed');

const lifeOf = (life: 'young' | 'old' | 'windblown'): Place => TREE_LIVES.find(({ name }) => name === life)!.place;

interface PineGrown {
  readonly place: Place;
  readonly own: number;
  readonly points: readonly Vec3[];
  readonly stout: number;
  readonly needles: { readonly count: number; readonly from: number; readonly long: number; readonly droop: number; readonly swept: number };
}

const PINE_GIRTHS = [0.21, 0.19, 0.165, 0.13, 0.08, 0.02] as const;

function spotUp(points: readonly Vec3[], height: number): Vec3 {
  const next = Math.max(1, points.findIndex(([, y]) => y >= height));
  const [low, high] = [points[next - 1]!, points[next]!];
  const share = Math.min(1, Math.max(0, (height - low[1]) / (high[1] - low[1])));
  return [low[0] + (high[0] - low[0]) * share, height, low[2] + (high[2] - low[2]) * share];
}

const pineOf = ({ place, own, points, stout, needles: { count, from, long, droop, swept } }: PineGrown): readonly GardenPart[] => [
  scaly({ form: 'standing', own, sunk: 0.4, place, points, girths: PINE_GIRTHS.map((girth) => girth * stout) }),
  ...leaves(count, ['plumGrey', 'plumGrey', 'violet', 'slate', 'indigo'], (index, share) => {
    const span = 1 - share;
    const turn = index * GOLDEN_TURN;
    const lee = 1 + swept * Math.cos(turn);
    return { root: spotUp(points, from + (points.at(-1)![1] + 0.1 - from) * share), turn, rise: 0.12 + 0.5 * share, droop: droop - 0.2 * share, length: lee * (0.35 + long * span ** 0.85 * (0.85 + 0.3 * scatterOf(index, 5))), wide: 0.08 + 0.2 * span };
  }),
];

const violetPine = pineOf({ place: lifeOf('young'), own: 0.37, stout: 1, points: [[0, -0.1, 0], [0.03, 0.5, 0.01], [-0.04, 1.4, 0.05], [0.03, 2.5, -0.02], [-0.01, 3.9, 0.02], [0, 5.4, 0]], needles: { count: 84, from: 1, long: 1.75, droop: 0.42, swept: 0 } });

const bentPine = pineOf({ place: lifeOf('windblown'), own: 0.83, stout: 1.2, points: [[0, -0.1, 0], [-0.07, 0.45, 0.03], [-0.02, 1.1, 0.1], [0.2, 1.9, 0.06], [0.52, 2.9, -0.04], [0.95, 4.1, 0.02]], needles: { count: 72, from: 0.9, long: 1.5, droop: 0.5, swept: 0.38 } });

interface PlumGrown {
  readonly place: Place;
  readonly stem: Omit<LoftedLimb, 'form' | 'sunk' | 'place'>;
  readonly boughs: readonly Omit<LoftedLimb, 'form' | 'place'>[];
  readonly crown: { readonly at: Vec3; readonly wide: number; readonly tall: number; readonly count: number };
}

const plumOf = ({ place, stem, boughs, crown: { at, wide, tall, count } }: PlumGrown): readonly GardenPart[] => [
  ringed({ ...stem, form: 'standing', sunk: 0.4, place }),
  ...boughs.map((bough) => ringed({ ...bough, form: 'bough', place })),
  ...leaves(count, ['plumGrey', 'violet', 'indigo', 'mauve', 'slate', 'plumGrey'], (index, share) => {
    const height = 1 - 1.25 * share;
    const ring = Math.sqrt(Math.max(0, 1 - height * height));
    const turn = index * GOLDEN_TURN;
    return { root: [at[0] + Math.cos(turn) * ring * wide, at[1] + height * tall, at[2] + Math.sin(turn) * ring * wide], turn: turn + (scatterOf(index, 7) - 0.5), rise: height * 0.9, droop: 0.25, length: 0.75 + 0.5 * scatterOf(index, 9), wide: 0.2 + 0.08 * scatterOf(index, 11) };
  }),
];

const plumCrown = plumOf({
  place: lifeOf('young'),
  stem: { own: 0.71, points: [[0, -0.1, 0], [0.05, 0.4, -0.02], [0.02, 1, 0.05], [0.09, 1.7, 0.03], [0.15, 2.6, 0.05]], girths: [0.23, 0.205, 0.18, 0.155, 0.11] },
  boughs: [
    { own: 0.13, points: [[0.09, 1.7, 0.03], [0.32, 2.3, 0.18], [0.62, 2.9, 0.3], [1.09, 3.7, 0.43]], girths: [0.12, 0.1, 0.08, 0.025] },
    { own: 0.57, points: [[0.09, 1.7, 0.03], [-0.1, 2.3, -0.22], [-0.38, 2.9, -0.44], [-0.75, 3.7, -0.69]], girths: [0.12, 0.1, 0.08, 0.025] },
  ],
  crown: { at: [0.12, 3.4, 0.04], wide: 1.1, tall: 0.8, count: 92 },
});

const oldPlum = plumOf({
  place: lifeOf('old'),
  stem: { own: 0.29, points: [[0, -0.1, 0], [-0.08, 0.35, 0.05], [-0.16, 0.8, 0.02], [-0.06, 1.3, -0.08], [0.1, 1.9, -0.06]], girths: [0.29, 0.26, 0.235, 0.2, 0.13] },
  boughs: [
    { own: 0.91, points: [[-0.1, 1.15, -0.06], [-0.5, 1.6, 0.1], [-0.85, 2.3, 0.05], [-1.2, 2.8, 0.2]], girths: [0.15, 0.125, 0.09, 0.03] },
    { own: 0.44, points: [[0.1, 1.85, -0.06], [0.45, 2.2, -0.3], [0.7, 2.75, -0.42], [1.15, 3.1, -0.5]], girths: [0.125, 0.1, 0.075, 0.025] },
  ],
  crown: { at: [0, 2.75, -0.05], wide: 1.3, tall: 0.62, count: 88 },
});

interface CypressGrown {
  readonly count: number;
  readonly tall: number;
  readonly stout: number;
  readonly leans: number;
}

const cypressOf = ({ count, tall, stout, leans }: CypressGrown): readonly GardenPart[] => leaves(count, ['indigo', 'cobalt', 'violet', 'plumGrey', 'indigo'], (index, share) => {
  const turn = index * GOLDEN_TURN;
  const body = stout * Math.sin(Math.PI * (0.16 + 0.8 * share)) ** 0.8;
  return { root: [Math.cos(turn) * body * 0.6 + leans * share * share, 0.05 + tall * share, Math.sin(turn) * body * 0.6], turn, rise: 1.02, droop: 0, length: 0.55, wide: 0.12 };
});

const nightCypress = cypressOf({ count: 70, tall: 2.5, stout: 0.42, leans: 0 });

const bentCypress = cypressOf({ count: 62, tall: 2, stout: 0.52, leans: 0.35 });

const BUSH_PLAIN_FROM = 21;
const BUSH_BLADE = { sides: 4, curls: 0.16, thick: 0.05 } as const;
const BROAD: LeafForm = { steps: 6, foot: 0.1, widest: 0.42, sharp: 1.15 };
const STRAP: LeafForm = { steps: 7, foot: 0.5, widest: 0.36, sharp: 0.62 };
const RUSH: LeafForm = { ...STRAP, steps: 12 };

interface LeafForm {
  readonly steps: number;
  readonly foot: number;
  readonly widest: number;
  readonly sharp: number;
}

interface BushLeaf extends Blade {
  readonly form: LeafForm;
}

const widthAlong = (reach: number, { foot, widest, sharp }: LeafForm): number =>
  reach < widest ? foot + (1 - foot) * Math.sin((reach / widest) * Math.PI * 0.5) : Math.max(0.02, Math.cos(((reach - widest) / (1 - widest)) * Math.PI * 0.5) ** sharp);

function bushLeaf({ root, turn, rise, droop, length, wide, form }: BushLeaf): Loft {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const strips = Array.from({ length: form.steps }, (_, index) => {
    const reach = index / (form.steps - 1);
    const falls = rise - 2 * droop * reach;
    const out = (Math.cos(rise) + Math.cos(falls)) * 0.5 * reach * length;
    const up = (Math.sin(rise) + Math.sin(falls)) * 0.5 * reach * length;
    const aside = BUSH_BLADE.curls * length * reach * reach * Math.sin(turn * 7.3);
    const share = widthAlong(reach, form);
    return { at: [root[0] + c * out - s * aside, root[1] + up, root[2] + s * out + c * aside] as const, wide: wide * share, tall: 0.003 + wide * BUSH_BLADE.thick * (1 - 0.6 * reach) };
  });
  return along(strips, BUSH_BLADE.sides, rise > 1.1 ? [-c, 0.35, -s] : [0, 1, 0]);
}

type GrownLeaf = Omit<BushLeaf, 'form'> & { readonly tint: number };

const bushLeaves = (grown: readonly GrownLeaf[], paints: readonly PaintName[], form: LeafForm): readonly GardenPart[] =>
  grown.map(({ tint, ...leaf }) => gardenPart(bushLeaf({ ...leaf, form }), painted(paints[Math.floor(tint * paints.length)]!), { matter: form === BROAD ? 'broadleaf' : 'leaf' }));

interface Dome {
  readonly twigs: number;
  readonly leavesEach: number;
  readonly radius: number;
  readonly height: number;
  readonly leaf: number;
}

const twigRise = (index: number, twigs: number): number => 1.28 - 1.08 * Math.sqrt(index / (twigs - 1));

function twigAt({ twigs, radius, height }: Dome, index: number, reach: number): Vec3 {
  const turn = index * GOLDEN_TURN;
  const rise = twigRise(index, twigs);
  const out = Math.cos(rise) * radius * reach ** 0.85;
  const sways = 0.05 * Math.sin(reach * 5 + index * 1.7);
  return [Math.cos(turn) * out - Math.sin(turn) * sways, 0.03 + height * (0.18 + 0.82 * Math.sin(rise)) * reach ** 1.15, Math.sin(turn) * out + Math.cos(turn) * sways];
}

const twigsOf = (dome: Dome): readonly GardenPart[] =>
  Array.from({ length: dome.twigs }, (_, index) =>
    gardenPart(along([-0.15, 0.25, 0.6, 1].map((reach) => ({ at: reach < 0 ? ([0, -0.12, 0] as const) : twigAt(dome, index, reach), wide: 0.017 - 0.012 * Math.max(0, reach) })), 4, [0.3, 0.2, 1]), painted('bark', 'dark'), { matter: 'twig', bark: 'scaly' }),
  );

const leavesOfDome = (dome: Dome): readonly GrownLeaf[] =>
  Array.from({ length: dome.twigs * dome.leavesEach }, (_, index) => {
    const twig = Math.floor(index / dome.leavesEach);
    const place = index % dome.leavesEach;
    const reach = 1 - 0.68 * (place / (dome.leavesEach - 1));
    const isTip = place === 0;
    const side = place % 2 === 0 ? 1 : -1;
    const length = dome.leaf * (0.78 + 0.4 * scatterOf(index, 13));
    return {
      root: twigAt(dome, twig, reach),
      turn: twig * GOLDEN_TURN + (isTip ? 0 : side * (0.75 + 0.45 * scatterOf(index, 23))),
      rise: twigRise(twig, dome.twigs) * (isTip ? 0.9 : 0.6) + 0.15 * scatterOf(index, 29),
      droop: 0.35 + 0.3 * scatterOf(index, 31),
      length,
      wide: length * 0.3,
      tint: scatterOf(index, 3),
    };
  });

const domeBush = (dome: Dome, paints: readonly PaintName[]): readonly GardenPart[] => [...twigsOf(dome), ...bushLeaves(leavesOfDome(dome), paints, BROAD)];

const rosette = (count: number, grow: (index: number, share: number) => Omit<GrownLeaf, 'root' | 'turn' | 'tint'>): readonly GrownLeaf[] =>
  Array.from({ length: count }, (_, index) => ({ root: [0, -0.05, 0] as const, turn: index * GOLDEN_TURN + 0.3 * scatterOf(index, 37), tint: scatterOf(index, 3), ...grow(index, index / (count - 1)) }));

const MAUVE_DOME: Dome = { twigs: 15, leavesEach: 6, radius: 0.6, height: 0.56, leaf: 0.3 };
const BERRY_DOME: Dome = { twigs: 12, leavesEach: 6, radius: 0.6, height: 0.52, leaf: 0.27 };

const spearBush = bushLeaves(rosette(38, (index, share) => ({ rise: 1.42 - 1.05 * share, droop: 0.12 + 0.3 * share, length: 0.7 + 0.35 * scatterOf(index, 17), wide: 0.05 + 0.018 * scatterOf(index, 41) })), ['cobalt', 'cornflower', 'glacier', 'cobalt', 'indigo'], STRAP);

const caneBush = bushLeaves(rosette(46, (index, share) => ({ rise: 1.42 - 0.5 * share, droop: 0.85 + 0.4 * scatterOf(index, 43), length: 0.95 + 0.45 * scatterOf(index, 19), wide: 0.019 + 0.008 * scatterOf(index, 47) })), ['mauve', 'violet', 'plumGrey', 'mauve'], RUSH);

const BERRIES = { twigs: 7, each: 3, hangs: 0.045, apart: 0.032 } as const;
const berries = Array.from({ length: BERRIES.twigs * BERRIES.each }, (_, index) => {
  const [x, y, z] = twigAt(BERRY_DOME, 1 + Math.floor(index / BERRIES.each), 0.82);
  const around = index * GOLDEN_TURN;
  const size = 0.8 + 0.4 * scatterOf(index, 53);
  const foot: Vec3 = [x + Math.cos(around) * BERRIES.apart, y - BERRIES.hangs - 0.02 * (index % BERRIES.each), z + Math.sin(around) * BERRIES.apart];
  return gardenPart(lathe(([[0, 0.012], [0.014, 0.028], [0.04, 0.027], [0.055, 0.01]] as const).map(([height, radius]) => [height * size, radius * size] as const), 6, foot), painted('berry', 'accent'));
});

export const SNOW_TREES = ['violet pine', 'bent pine', 'plum crown', 'old plum', 'night cypress', 'bent cypress'] as const;
export const SNOW_BUSHES = ['mauve dome', 'spear bush', 'cane bush', 'berry bush'] as const;
export const SNOW_WILD_KINDS = [...SNOW_TREES, ...SNOW_BUSHES, 'camp fire', 'fire basket', 'lamp post', 'lantern'] as const;
export type SnowWildKind = (typeof SNOW_WILD_KINDS)[number];

export const SNOW_WILD_SOLIDS: SolidSet<SnowWildKind> = {
  'violet pine': { parts: violetPine, motion: 'sway', reachMetres: 130, plainFromMetres: LIMB_LOFT.until },
  'bent pine': { parts: bentPine, motion: 'sway', reachMetres: 130, plainFromMetres: LIMB_LOFT.until },
  'plum crown': { parts: plumCrown, motion: 'sway', reachMetres: 130, plainFromMetres: LIMB_LOFT.until },
  'old plum': { parts: oldPlum, motion: 'sway', reachMetres: 130, plainFromMetres: LIMB_LOFT.until },
  'night cypress': { parts: nightCypress, motion: 'sway', reachMetres: 110 },
  'bent cypress': { parts: bentCypress, motion: 'sway', reachMetres: 110 },
  'mauve dome': { parts: domeBush(MAUVE_DOME, ['mauve', 'violet', 'plumGrey', 'violet']), motion: 'sway', reachMetres: 62, plainFromMetres: BUSH_PLAIN_FROM },
  'spear bush': { parts: spearBush, motion: 'sway', reachMetres: 62, plainFromMetres: BUSH_PLAIN_FROM },
  'cane bush': { parts: caneBush, motion: 'sway', reachMetres: 62, plainFromMetres: BUSH_PLAIN_FROM },
  'berry bush': { parts: [...domeBush(BERRY_DOME, ['indigo', 'cobalt', 'cornflower', 'slate']), ...berries], motion: 'sway', reachMetres: 62, plainFromMetres: BUSH_PLAIN_FROM },
  'camp fire': { parts: CAMP_FIRE_PARTS, motion: 'still', reachMetres: 130, light: LAMP_LIGHTS.campFire },
  'fire basket': { parts: FIRE_BASKET_PARTS, motion: 'still', reachMetres: 130, light: LAMP_LIGHTS.fireBasket },
  'lamp post': { parts: STREET_LAMP_POST_PARTS, motion: 'still', reachMetres: 130 },
  lantern: { parts: STREET_LANTERN_PARTS, motion: 'float', reachMetres: 130, light: LAMP_LIGHTS.street },
};
