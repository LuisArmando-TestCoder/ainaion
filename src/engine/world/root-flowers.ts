/** @central How the little flowers stand in the lawns of the rift and of the mouth of its caves: `share` of the tufts bear one, the first of every plot, as the tufts are ranked. The bouquet itself is in bouquets.ts, and the manners shared with the meadows are in wildflowers.ts. `flowersAmong` counts those of a plot from the ranks of its tufts. */
export const ROOT_FLOWERS = {
  share: 0.04,
  stem: 0.004,
  stemGreen: [0.05, 0.1, 0.025],
  taller: 1.35,
  overClumps: { from: 5, by: 16, times: 1.25 },
  fades: [36, 44],
  roundRay: 1.6,
  amongShade: [0.25, 0.7],
  groundLight: 0.4,
  glow: 3,
} as const;

export const flowersAmong = (ranks: readonly number[]): number => ranks.filter((rank) => rank < ROOT_FLOWERS.share).length;
