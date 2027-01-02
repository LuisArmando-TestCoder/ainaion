/** @central Every ground there is, on any planet, and the layers it wears, in one list. `GroundName` is put together from the lists the engine already keeps: the kinds of ground a foot can meet, the grass that grows on each of them, every way earth is laid open, and the grounds that are only drawn. So a new kind of ground, a new wild grass or a new way to dig does not compile until this list says what it is made of. `layers` is its grammar from coarse to fine, `drawnBy` the one function that paints it, `in` the shaders that lay it. tests/grounds.test.ts holds every planet to it, and the lint rule `grounds-wear-layers` refuses a shader that paints ground past this list. */
import { BEDROCK_GRAMMAR, type LayeredGrammar, ROOTED_SOIL_GRAMMAR, SALT_GRAMMAR, SAND_GRAMMAR, SCREE_GRAMMAR, SNOW_GRAMMAR, SOIL_GRAMMAR, THATCH_LITTER, TIMBER_GRAMMAR } from '../../mappings/textures/index.ts';
import type { GroundKind } from '../../world/ground-kind.ts';
import type { WildGround } from '../../world/wild-turf.ts';
import type { PACKED } from './ground-layers.wgsl.ts';
import { SOD } from './thatched.wgsl.ts';

export const DRAWN_GROUNDS = ['cave floor', 'sod on stone', 'salt crust', 'cliff', 'striped range'] as const;

export type GroundName = GroundKind | `grass on ${WildGround}` | `earth, ${keyof typeof PACKED}` | (typeof DRAWN_GROUNDS)[number];

export interface GroundLayersOf {
  readonly layers: readonly { readonly metres: number }[];
  readonly drawnBy: string;
  readonly in: readonly string[];
}

const earth = (...shaders: readonly string[]): GroundLayersOf => ({ layers: SOIL_GRAMMAR.bands, drawnBy: 'earthAt', in: shaders });
const grammar = ({ bands }: LayeredGrammar, drawnBy: string, ...shaders: readonly string[]): GroundLayersOf => ({ layers: bands, drawnBy, in: shaders });

export const GROUNDS: Readonly<Record<GroundName, GroundLayersOf>> = {
  grass: grammar(ROOTED_SOIL_GRAMMAR, 'rootedAt', 'terrain'),
  sand: grammar(SAND_GRAMMAR, 'duneAt', 'terrain'),
  rock: grammar(BEDROCK_GRAMMAR, 'rockGroundAt', 'terrain'),
  gravel: grammar(SCREE_GRAMMAR, 'rockGroundAt', 'terrain'),
  snow: grammar(SNOW_GRAMMAR, 'snowGroundAt', 'terrain'),
  wood: grammar(TIMBER_GRAMMAR, 'weatheredWood', 'timber'),
  'grass on sand': grammar(SAND_GRAMMAR, 'duneAt', 'terrain'),
  'grass on snow': grammar(SNOW_GRAMMAR, 'snowGroundAt', 'terrain'),
  'grass on rock': grammar(ROOTED_SOIL_GRAMMAR, 'rootedAt', 'terrain'),
  'earth, path': earth('terrain'),
  'earth, turf': grammar(ROOTED_SOIL_GRAMMAR, 'rootedAt', 'terrain'),
  'earth, bed': earth('terrain'),
  'earth, torn': earth('terrain'),
  'earth, dug': earth('pits'),
  'salt crust': grammar(SALT_GRAMMAR, 'saltGroundAt', 'terrain'),
  cliff: grammar(BEDROCK_GRAMMAR, 'rockGroundAt', 'terrain'),
  'striped range': grammar(BEDROCK_GRAMMAR, 'rockGroundAt', 'terrain'),
  'cave floor': grammar(SOIL_GRAMMAR, 'soilGrown', 'cave rock', 'stone roots'),
  'sod on stone': { layers: [...SOD.lumps, ...THATCH_LITTER.things.map(({ metres, wide }) => ({ metres: metres * wide }))], drawnBy: 'sodded', in: ['cave rock', 'stone roots', 'sanctuary', 'temples'] },
};
