/** @central Everything a tree wears, in one piece for its shader: bark and moss from `livingWood`, leaves, needles and petals from `livingLeaf`, `livingNeedle` and `livingPetal`. Every shader that draws a tree takes this piece, and lint/one-element.js refuses one that does not, so a new kind of tree has all of it from its first day. */
import { LIVING_LEAF_WGSL } from './living-leaf.wgsl.ts';
import { livingWoodWgsl } from './living-wood.wgsl.ts';
import type { MaterialKit } from './material-grammar.wgsl.ts';

export const livingTreeWgsl = (kit: MaterialKit = {}): string => `${livingWoodWgsl(kit)}${LIVING_LEAF_WGSL}`;
