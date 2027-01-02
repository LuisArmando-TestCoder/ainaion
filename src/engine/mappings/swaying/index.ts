/** @central The one door to swaying: how anything that grows moves in the wind, whatever it is. `limb-yields.ts` says how far wood gives from its own length and thickness, `giving-wood.ts` remembers that for a whole tree so leaves follow their twigs, twigs their branches and branches their boughs, and `swayed-by.wgsl.ts` says where a place is at a given moment, for the picture and for touch alike. It knows no planet and no wind: whoever asks hands over a `Breeze`. It imports only math and the width of a pixel, so it can be lifted out as a library; the lint keeps it so. */
export * from './giving-wood.ts';
export * from './limb-yields.ts';
export * from './swayed-by.wgsl.ts';
