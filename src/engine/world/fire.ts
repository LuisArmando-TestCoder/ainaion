/** @central Fire made cheap: a fire is a handful of closed flame tongues, solid geometry with no blending. The GPU bends each tongue with waves that climb it, tears its tip away with noise that climbs at the same speed, and colours it by height from a pale core through orange to a red tip, so a fire costs a few hundred triangles and no fluid grid. The fires themselves are a camp fire of logs in a ring of stones, and an iron basket on a stand. */
import { gardenPart, ownPaint, type GardenPart } from './garden-part.ts';
import { along, lathe, moved, type Loft } from './loft.ts';
import { STREET_LAMP_IRON } from './street-lamp.ts';

export const FIRE = {
  tongues: 7,
  risesPerSecond: 1.7,
  bendMetres: 0.13,
  wavesPerMetre: 5.5,
  tornFrom: 0.35,
  tearsPerMetre: 7,
  brightness: 5,
  campHeight: 1,
  basketHeight: 0.75,
  basketAt: 1.18,
} as const;

export const FIRE_COLOURS = {
  core: [1, 0.72, 0.28],
  body: [1, 0.3, 0.05],
  tip: [0.75, 0.07, 0.02],
} as const;

const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));
const iron = ownPaint(STREET_LAMP_IRON, 0.85);
const stone = ownPaint([0.2, 0.2, 0.27], 0.6, 'dominant');
const charred = ownPaint([0.05, 0.03, 0.03], 0.85);
const flamePaint = ownPaint(FIRE_COLOURS.body, 1);

function tongue(index: number, height: number, spread: number, base: number): GardenPart {
  const out = index === 0 ? 0 : spread * Math.sqrt(index / FIRE.tongues);
  const turn = index * GOLDEN_TURN;
  const tall = height * (1 - 0.45 * (index / FIRE.tongues));
  const wide = spread * (0.62 - 0.03 * index);
  const profile = [[0, 0.5], [0.12, 0.9], [0.26, 1], [0.42, 0.84], [0.58, 0.6], [0.74, 0.36], [0.88, 0.16], [1, 0.03]] as const;
  const lean = [-Math.cos(turn) * out * 0.45, -Math.sin(turn) * out * 0.45] as const;
  const shape = lathe(profile.map(([rise, share]) => [rise * tall, share * wide]), 8, [Math.cos(turn) * out, base, Math.sin(turn) * out], lean);
  return gardenPart(shape, flamePaint, { matter: 'flame' });
}

const tongues = (height: number, spread: number, base: number): readonly GardenPart[] => Array.from({ length: FIRE.tongues }, (_, index) => tongue(index, height, spread, base));

function ringOfStones(count: number, radius: number): readonly GardenPart[] {
  return Array.from({ length: count }, (_, index) => {
    const turn = (index / count) * 2 * Math.PI;
    const size = 0.1 + 0.035 * Math.sin(index * 2.7);
    return gardenPart(lathe([[-0.05, size * 0.9], [size * 0.5, size], [size, size * 0.72], [size * 1.25, size * 0.3]], 7, [Math.cos(turn) * radius, 0, Math.sin(turn) * radius]), stone, { faceted: true, matter: 'cobble' });
  });
}

function log(turn: number): Loft {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return along([[-0.42, 0.05], [-0.1, 0.2], [0.12, 0.34]].map(([out, height]) => ({ at: [c * out!, height!, s * out!] as const, wide: 0.055 })), 7);
}

export const CAMP_FIRE_PARTS: readonly GardenPart[] = [
  ...ringOfStones(9, 0.52),
  ...[0, 1, 2, 3, 4].map((index) => gardenPart(log((index / 5) * 2 * Math.PI), charred, { faceted: true })),
  ...tongues(FIRE.campHeight, 0.27, 0.06),
];

const basketBar = (turn: number): Loft => {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return along([[0.06, 0], [0.18, 0.06], [0.25, 0.2], [0.29, 0.38]].map(([out, rise]) => ({ at: [c * out!, FIRE.basketAt - 0.1 + rise!, s * out!] as const, wide: 0.014 })), 5, [-s, 0, c]);
};
const hoop = (radius: number, height: number): Loft => ({ rings: Array.from({ length: 17 }, (_, index) => {
  const turn = (index / 16) * 2 * Math.PI;
  return { at: [Math.cos(turn) * radius, height, Math.sin(turn) * radius] as const, wide: [Math.cos(turn) * 0.016, 0, Math.sin(turn) * 0.016] as const, tall: [0, 0.016, 0] as const };
}), sides: 5 });
const foot = (index: number): Loft => {
  const turn = (index / 3) * 2 * Math.PI;
  return along([[0.02, 0.62], [0.1, 0.3], [0.34, -0.1]].map(([out, height]) => ({ at: [Math.cos(turn) * out!, height!, Math.sin(turn) * out!] as const, wide: 0.022 })), 6, [-Math.sin(turn), 0, Math.cos(turn)]);
};

export const FIRE_BASKET_PARTS: readonly GardenPart[] = [
  gardenPart(lathe([[0.45, 0.028], [0.7, 0.028], [0.72, 0.05], [0.78, 0.05], [0.8, 0.028], [FIRE.basketAt - 0.1, 0.03], [FIRE.basketAt - 0.08, 0.1]], 10), iron, { faceted: true }),
  ...[0, 1, 2].map((index) => gardenPart(foot(index), iron)),
  ...Array.from({ length: 10 }, (_, index) => gardenPart(basketBar((index / 10) * 2 * Math.PI), iron)),
  gardenPart(hoop(0.25, FIRE.basketAt + 0.1), iron),
  gardenPart(hoop(0.29, FIRE.basketAt + 0.28), iron),
  gardenPart(moved(lathe([[0, 0.15], [0.08, 0.2], [0.14, 0.12]], 8), [0, FIRE.basketAt - 0.06, 0]), charred, { faceted: true }),
  ...tongues(FIRE.basketHeight, 0.19, FIRE.basketAt + 0.02),
];
