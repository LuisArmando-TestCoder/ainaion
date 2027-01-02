/** @central The garden lamp post, a cast iron gas lamp of the old London kind: a moulded base, a fluted tapering column, a ladder bar, four scrolled brackets, and a glass lantern wider at the top than the foot, under a cresting of iron leaves, a hipped roof, a vent and a finial. The post and the lantern are two things, because by day the lantern leaves its post. */
import type { Vec3 } from '../math/index.ts';
import { gardenPart, ownPaint, palettePaint, type GardenPart } from './garden-part.ts';
import { along, lathe, type Loft, type Strip, type Turned } from './loft.ts';

export const STREET_LAMP = {
  lanternFoot: 2.68,
  lanternEaves: 3.22,
  footHalf: 0.125,
  eavesHalf: 0.215,
  ladderBarHeight: 2.42,
  ladderBarHalf: 0.44,
  standsWide: 0.25,
} as const;

export const STREET_LAMP_IRON = [0.02, 0.026, 0.026] as const;

const L = STREET_LAMP;
const iron = ownPaint(STREET_LAMP_IRON, 0.8);
const FLUTED = { flute: 0.2 };

const COLUMN: readonly Turned[] = [
  [-0.4, 0.21], [0.1, 0.21], [0.12, 0.175], [0.3, 0.16], [0.34, 0.185], [0.4, 0.185], [0.44, 0.13], [0.62, 0.105], [0.66, 0.128], [0.71, 0.128], [0.75, 0.085, FLUTED],
  [1.22, 0.076, FLUTED], [1.25, 0.1], [1.31, 0.1], [1.34, 0.072, FLUTED], [2.18, 0.052, FLUTED], [2.21, 0.082], [2.27, 0.082], [2.3, 0.05], [2.52, 0.044], [2.58, 0.075], [2.64, 0.12],
  [2.68, 0.135], [2.69, 0.13],
];

const ladderBar = (): Loft => along(([[-1, 0.012], [-0.98, 0.028], [-0.93, 0.03], [-0.89, 0.014], [-0.1, 0.014], [0.1, 0.014], [0.89, 0.014], [0.93, 0.03], [0.98, 0.028], [1, 0.012]] as const).map(([share, wide]): Strip => ({ at: [0, L.ladderBarHeight, share * L.ladderBarHalf], wide })), 8);

const glass = (): Loft => lathe([[L.lanternFoot, L.footHalf, { square: 1 }], [L.lanternFoot + 0.18, L.footHalf + 0.03, { square: 1 }], [L.lanternFoot + 0.36, L.footHalf + 0.06, { square: 1 }], [L.lanternEaves, L.eavesHalf, { square: 1 }]], 8);

const roof = (): Loft => {
  const E = L.lanternEaves;
  const sharp = { square: 1 };
  return lathe([[E, 0.25, sharp], [E + 0.03, 0.25, sharp], [E + 0.05, 0.215, sharp], [E + 0.12, 0.15, sharp], [E + 0.19, 0.1, sharp], [E + 0.21, 0.075], [E + 0.27, 0.07], [E + 0.285, 0.1], [E + 0.3, 0.095], [E + 0.345, 0.03]], 16);
};

const finial = (): Loft => {
  const top = L.lanternEaves + 0.33;
  return lathe([[top, 0.03], [top + 0.03, 0.018], [top + 0.055, 0.036], [top + 0.085, 0.036], [top + 0.11, 0.014], [top + 0.23, 0.002]], 8);
};

const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

const cornerBar = ([x, z]: readonly [number, number]): Loft =>
  along([0, 0.33, 0.67, 1].map((share): Strip => {
    const half = L.footHalf + (L.eavesHalf - L.footHalf) * share;
    return { at: [x * half, L.lanternFoot + (L.lanternEaves - L.lanternFoot) * share, z * half], wide: 0.015 };
  }), 6, [1, 0, 0]);

const eaves = (side: number, axis: 'x' | 'z'): Loft =>
  along([-1, 1].map((share): Strip => {
    const run = share * (L.eavesHalf + 0.02);
    const out = side * (L.eavesHalf + 0.012);
    return { at: axis === 'z' ? [run, L.lanternEaves - 0.02, out] : [out, L.lanternEaves - 0.02, run], wide: 0.02, square: 1 };
  }), 8);

const SCROLL: readonly (readonly [out: number, height: number, wide: number])[] = [[0.045, 2.33, 0.02], [0.15, 2.37, 0.017], [0.205, 2.47, 0.015], [0.15, 2.56, 0.014], [0.14, 2.62, 0.014], [0.17, 2.68, 0.012]];
const bracket = ([x, z]: readonly [number, number]): Loft => along(SCROLL.map(([out, height, wide]): Strip => ({ at: [(x * out) / Math.SQRT2, height, (z * out) / Math.SQRT2], wide })), 4, [-z, 0, x]);

const LEAF: readonly (readonly [rise: number, wide: number])[] = [[0, 0.012], [0.018, 0.021], [0.038, 0.022], [0.056, 0.015], [0.072, 0.008], [0.085, 0.001]];
const LEAVES_EACH_SIDE = 8;
const leaf = (index: number): Loft => {
  const side = Math.floor(index / LEAVES_EACH_SIDE);
  const run = (((index % LEAVES_EACH_SIDE) + 0.5) / LEAVES_EACH_SIDE - 0.5) * 0.48;
  const place = ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const)[side]!;
  const at = (rise: number): Vec3 => [place[0] * (0.245 + rise * 0.25) + place[1] * run, L.lanternEaves + 0.025 + rise, place[1] * (0.245 + rise * 0.25) - place[0] * run];
  return along(LEAF.map(([rise, wide]): Strip => ({ at: at(rise), wide, tall: 0.005 })), 4, [place[0], 0, place[1]]);
};

export const STREET_LAMP_POST_PARTS: readonly GardenPart[] = [gardenPart(lathe(COLUMN, 16), iron, { faceted: true }), gardenPart(ladderBar(), iron), ...corners.map((corner) => gardenPart(bracket(corner), iron))];

export const STREET_LANTERN_PARTS: readonly GardenPart[] = [
  gardenPart(lathe([[L.lanternFoot - 0.03, 0.05], [L.lanternFoot - 0.01, 0.13, { square: 1 }], [L.lanternFoot + 0.01, 0.14, { square: 1 }]], 8), iron, { faceted: true }),
  gardenPart(glass(), palettePaint('light'), { faceted: true, matter: 'lamp' }),
  gardenPart(roof(), iron, { faceted: true }),
  gardenPart(finial(), iron),
  ...corners.map((corner) => gardenPart(cornerBar(corner), iron)),
  ...([[-1, 'z'], [1, 'z'], [-1, 'x'], [1, 'x']] as const).map(([side, axis]) => gardenPart(eaves(side, axis), iron, { faceted: true })),
  ...Array.from({ length: LEAVES_EACH_SIDE * 4 }, (_, index) => gardenPart(leaf(index), iron, { faceted: true })),
];
