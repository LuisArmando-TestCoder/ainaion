/** @central How the little flowers stand in the lawns of the rift and of the mouth of its caves: `share` of the sods bear one, the first of every plot (mesh/strewn/sods.ts). The bouquet itself is in bouquets.ts, and the manners shared with the meadows are in wildflowers.ts. */
export const ROOT_FLOWERS = {
  share: 0.049,
  stem: 0.004,
  stemGreen: [0.05, 0.1, 0.025],
  taller: 1.35,
  overClumps: { from: 5, by: 16, times: 1.25 },
  fades: [36, 44],
  roundRay: 1.6,
  amongShade: [0.25, 0.7],
  groundLight: 0.4,
  glow: 3,
  lets: 0.7,
  standsUnder: 0.7,
} as const;
