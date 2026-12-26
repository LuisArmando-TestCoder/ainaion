/** @central The public entry of engine/mesh: turning world data into vertex bytes. Code outside the engine imports this layer only through here. */
export * from './chunk-indices.ts';
export * from './solid-mesh.ts';
export * from './pit-mesh.ts';
export * from './sanctuary/model.ts';
export * from './rock-mesh.ts';
export * from './forest/tree-model.ts';
export * from './cave/bat-mesh.ts';
export * from './cave/cave-dens.ts';
export * from './cave/cave-load.ts';
export * from './cave/cave-mesh.ts';
export * from './cave/cave-growth.ts';
export * from './cave/gallery-mesh.ts';
export * from './cave/mouth-mesh.ts';
export { blade, GROWTH_FLOATS, newGrowth } from './cave/growth-shapes.ts';
export * from './cave/writing-mesh.ts';
export * from './cave/shared-corners.ts';
export * from './script/sign-atlas.ts';
export * from './cave/book-mesh.ts';
