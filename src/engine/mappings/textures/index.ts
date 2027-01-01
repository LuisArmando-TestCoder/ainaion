/** @central The one door to layered textures: every surface is a stack of layers from coarse to fine, each of them a formula and never a stored picture, and each fading by how wide a pixel is on it. `material-grammar.wgsl.ts` lays them over a skin, `pelt.wgsl.ts` stands them up as fur, `heeds.ts` is how a layer listens to the ones above it, and `materials/` holds what things are made of. It imports only math, so it can be lifted out as a library; the lint keeps it so. */
export * from './heeds.ts';
export * from './lumps.wgsl.ts';
export * from './material-grammar.wgsl.ts';
export * from './pelt.wgsl.ts';
export * from './seen-from-afar.wgsl.ts';
export * from './strand-light.wgsl.ts';
export * from './materials/beak.ts';
export * from './materials/blade.ts';
export * from './materials/down.ts';
export * from './materials/feather.ts';
export * from './materials/hide.ts';
export * from './materials/sand.ts';
export * from './materials/soil.ts';
export * from './materials/whale.ts';
