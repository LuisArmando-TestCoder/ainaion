/** @central The fires that burn in the open: a camp fire of logs leaning together in a ring of stones, and an iron basket on a stand. Their wood wears the charred skin of mappings/fire, and what burns on it is told as lines to kindle, so the one fire of every place draws it and lights whoever steps in. */
import type { Kindled } from '../mappings/fire/index.ts';
import { gardenPart, ownPaint, type GardenPart } from './garden-part.ts';
import { along, lathe, moved, type Loft } from './loft.ts';
import { STREET_LAMP_IRON } from './street-lamp.ts';

export const FIRE = {
  logs: { count: 5, wide: 0.052, outline: [[-0.44, 0.05], [-0.26, 0.115], [-0.06, 0.215], [0.12, 0.33]] },
  coals: [[0, 0.3], [0.035, 0.25], [0.07, 0.14], [0.085, 0.01]],
  campFlames: [[0.2, 0.17, 1], [0.24, 0.13, 0.78], [0.16, 0.2, 0.86]],
  basketFlames: [[0.13, 0.05, 0.8], [0.16, 0.03, 0.62]],
  basketAt: 1.18,
} as const;

const iron = ownPaint(STREET_LAMP_IRON, 0.85);
const stone = ownPaint([0.2, 0.2, 0.27], 0.6, 'dominant');
const charred = ownPaint([0.05, 0.03, 0.03], 0.85);

function ringOfStones(count: number, radius: number): readonly GardenPart[] {
  return Array.from({ length: count }, (_, index) => {
    const turn = (index / count) * 2 * Math.PI;
    const size = 0.1 + 0.035 * Math.sin(index * 2.7);
    return gardenPart(lathe([[-0.05, size * 0.9], [size * 0.5, size], [size, size * 0.72], [size * 1.25, size * 0.3]], 7, [Math.cos(turn) * radius, 0, Math.sin(turn) * radius]), stone, { faceted: true, matter: 'cobble' });
  });
}

function log(turn: number): Loft {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return along(FIRE.logs.outline.map(([out, height]) => ({ at: [c * out, height, s * out] as const, wide: FIRE.logs.wide })), 12);
}

const crossing = (flames: readonly (readonly [out: number, up: number, share: number])[], base: number): readonly Kindled[] => flames.map(([out, up, share], nth) => {
  const turn = (nth / flames.length) * Math.PI;
  const [x, z] = [Math.cos(turn) * out, Math.sin(turn) * out];
  return { burns: 'campFire', from: [-x, base + up, -z], to: [x, base + up, z], share };
});

export const CAMP_FIRE_FLAMES = crossing(FIRE.campFlames, 0);
export const FIRE_BASKET_FLAMES = crossing(FIRE.basketFlames, FIRE.basketAt);

export const CAMP_FIRE_PARTS: readonly GardenPart[] = [
  ...ringOfStones(9, 0.52),
  ...Array.from({ length: FIRE.logs.count }, (_, index) => gardenPart(log((index / FIRE.logs.count) * 2 * Math.PI), charred, { matter: 'charred' })),
  gardenPart(lathe(FIRE.coals, 14), charred, { matter: 'charred' }),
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
  gardenPart(moved(lathe([[0, 0.15], [0.08, 0.2], [0.14, 0.12]], 14), [0, FIRE.basketAt - 0.06, 0]), charred, { matter: 'charred' }),
];
