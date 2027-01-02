/** @central The mappings engine: what things are made of, written as formulas and lists and never as stored pictures or shapes, from a single object up to a universe. Each kind of mapping has a folder and one door, and stands by itself so it can become a library. `textures` is what surfaces are made of, `geometry` is what things are shaped like, `collision` is how things are touched, `rigging` is how bodies move, `swaying` is how plants move in the wind, `lights` is how small lights wake and fade, `lens` is how things dissolve before a camera, `places` is what a place tells whatever is in it, `levels` is what accepts what, from single objects upward, `fire` is what burns and how, `cloth` is how what is woven falls, folds and is worn. A mapping needs no parent: a parent is added above it when there is one. */
export * as geometry from './geometry/index.ts';
export * as collision from './collision/index.ts';
export * as rigging from './rigging/index.ts';
export * as swaying from './swaying/index.ts';
export * as textures from './textures/index.ts';
export * as lights from './lights/index.ts';
export * as lens from './lens/index.ts';
export * as places from './places/index.ts';
export * as levels from './levels/index.ts';
export * as fire from './fire/index.ts';
export * as cloth from './cloth/index.ts';
