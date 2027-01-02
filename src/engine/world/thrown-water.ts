/** @central How much of the water that thrusts throw is told to the card: at most so many places, each for so many seconds, as rows of `floatsEach` numbers after a header that holds how many there are and the beat between them. */
export const THROWN_WATER = { most: 48, seconds: 1.7, floatsEach: 24, header: 4, faintest: 0.004, reach: 5 } as const;
export const THROWN_FLOATS = THROWN_WATER.header + THROWN_WATER.most * THROWN_WATER.floatsEach;
