/** @central The one door to cloth: garments, and whatever else is woven and hangs, flies or is worn. `cloth.ts` says how a cloth is described and what it is told of its surroundings, `createCloth` moves it, `matters.ts` holds what wool, linen and silk are like, `levels.ts` how much of it is worked out when it is seen small, and `pulling.ts` is how threads and folds act, for everything that bends like a sheet. It imports only math and the collision of this library, and it knows no body, no planet and no wind; the lint keeps it so. */
export * from './cloth.ts';
export * from './holding.ts';
export * from './levels.ts';
export * from './matters.ts';
export * from './moving.ts';
export * from './net.ts';
export * from './pulling.ts';
export * from './riding.ts';
export * from './touching.ts';
export * from './layers-apart.ts';
