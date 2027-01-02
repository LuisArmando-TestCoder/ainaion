/** @central The one door to layered geometry: every shape is a plain body and a stack of forms that stand out of it, each of them a formula and never a stored mesh, and each going when its height is lost in a pixel. `stands-out.ts` says when that is, `form-grammar.ts` holds the general forms, `limb-skin.ts` and `sheet-form.ts` lay round and thin things, `settles.wgsl.ts` joins one level to the next, and `forms/` holds what things are shaped like. Layers listen to those above them by the heeds that layered textures use. It imports only math and that contract, so it can be lifted out as a library; the lint keeps it so. */
export * from './corners-for.ts';
export * from './form-grammar.ts';
export * from './joins.ts';
export * from './limb-nearness.ts';
export * from './limb-skin.ts';
export * from './settles.wgsl.ts';
export * from './sheet-form.ts';
export * from './stands-out.ts';
export * from './forms/leaves.ts';
export * from './forms/wood.ts';
export * from './limb-line.ts';
export * from './sawn-form.ts';
export * from './forms/sticks.ts';
