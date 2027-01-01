/** @central The paints of the meadow trees. The greens are the meadow's own, so a wood belongs to the ground it stands on in any palette. A leaner is bright moss, fresh leaf and pale hanging strands over dark wet wood; a wild crown is olive and gold leaf over dry grey wood; the others lie between them. */
import { blended, linearOf, type Colour } from './colour.ts';
import type { BarkHabitName } from '../mappings/textures/index.ts';
import type { TreeKind } from './forest.ts';
import { paintOf } from './palettes.ts';
import { floraPaintOf } from './sanctuary-paint.ts';

export interface TreePaint {
  readonly leaves: readonly Colour[];
  readonly bark: readonly [Colour, Colour];
  readonly moss: Colour;
  readonly habit: BarkHabitName;
}

const { greens, flowers } = floraPaintOf('meadow');
const own = paintOf('meadow', 'leaf').lit;
const toward = (hex: string, share: number): Colour => blended(own, linearOf(hex), share);

export const FOREST_PAINT = {
  leaner: { leaves: [toward('#7fae3c', 0.85), toward('#5c9a3a', 0.85), toward('#a6c54a', 0.85), greens[0]!], bark: [linearOf('#6b6152'), linearOf('#2c2721')], moss: toward('#7a9a2c', 0.85), habit: 'ridged' },
  umbrella: { leaves: [toward('#4f8038', 0.85), toward('#6d9a3a', 0.85), toward('#3b6b34', 0.85)], bark: [linearOf('#8c7b68'), linearOf('#3d3028')], moss: toward('#6d8a34', 0.85), habit: 'scaly' },
  weeper: { leaves: [toward('#93b34a', 0.85), toward('#a9c25a', 0.85), toward('#75983f', 0.85)], bark: [linearOf('#7f7867'), linearOf('#35312a')], moss: toward('#7a9a2c', 0.85), habit: 'stringy' },
  sapling: { leaves: [toward('#8fbf43', 0.85), toward('#b0cf55', 0.85), toward('#73a83c', 0.85)], bark: [linearOf('#8b8070'), linearOf('#4a4037')], moss: toward('#7a9a2c', 0.85), habit: 'smooth' },
  crown: { leaves: [toward('#7d8f2f', 0.8), toward('#5f7d2e', 0.85), toward('#a3a23c', 0.8), toward('#4c6b2c', 0.85)], bark: [linearOf('#9a9184'), linearOf('#463e36')], moss: toward('#6d8a34', 0.85), habit: 'ridged' },
} as const satisfies Record<TreeKind, TreePaint>;

export const GREENERY_PAINT = {
  strand: [linearOf('#a9b37c'), linearOf('#8d9c60'), linearOf('#c2c59c')],
  tuft: [toward('#93ae34', 0.85), toward('#6f8f2b', 0.85), toward('#b3bd4d', 0.85)],
  fern: [toward('#4f9136', 0.85), toward('#6ea83c', 0.85)],
  rosette: [toward('#5d9a48', 0.85), linearOf('#b5535c'), linearOf('#e08a6d')],
  bloom: flowers,
} as const satisfies Record<string, readonly Colour[]>;
