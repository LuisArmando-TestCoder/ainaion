/** @central How far the shade that moves every frame reaches, how sharp it is and how dark. */
export const PASSING_SHADE = {
  meadow: { pixels: 2048, reach: 15, tallest: 2, deep: 40, fadesFrom: 0.8, bias: 0.045, blurTexels: 1.3, darkest: 0.3, sunFrom: 0.03, sunBy: 0.1, seenWithin: 60 },
  clouds: { pixels: 384, reach: 560, steps: 8, thickness: 0.16, strength: 0.72, sunFrom: 0.04, sunBy: 0.24, drawnFromSun: -0.12, redrawnAfter: { sunTurns: 0.002, drifts: 0.002, thickens: 0.004 } },
} as const;
