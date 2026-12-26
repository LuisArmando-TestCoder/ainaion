/** @central The public entry of engine/matter: atoms, how they hold each other, the molecules they settle into, and the hold that counts them. The ship needs only the `take` of a hold. */
export * from './amounts.ts';
export * from './assembly.ts';
export * from './asteroid.ts';
export { BONDING, holdingOf, pairStrength } from './bonding.ts';
export * from './elements.ts';
export * from './hold.ts';
export * from './identity.ts';
export { arrangementsOfLife, BUILT_BY_LIFE, isBuiltByLife } from './life.ts';
export * from './molecule.ts';
export * from './naming/index.ts';
export * from './nature.ts';
export * from './record.ts';
export * from './shape.ts';
export * from './valence.ts';
