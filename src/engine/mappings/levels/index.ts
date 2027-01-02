/** @central The one door to the levels: what accepts what, and where the accepted comes to lie. The levels are a flat row of numbers and never a tree: 0 holds single objects, and each next number holds what is made of the ones below. A level needs no parent, and only whoever is above names what is beneath. It imports only math and itself, so it can be lifted out as a library; the lint keeps it so. */
export * from './accepting.ts';
export * from './snapping.ts';
export * from './filling.ts';
export * from './0/seats-beds-tables.ts';
export * from './1/colour-map.ts';
export * from './2/floor-plan.ts';
