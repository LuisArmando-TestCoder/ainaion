/** @central The bare colour of every ground a foot can stand on. The land is painted with it, and whatever the ground throws up when it is struck takes it from here too, so dust over snow is snow; In `DUST`, `shines` says how much brighter or darker the loose grains look in the air than lying, and `loose` how readily each ground gives them. Ground is seldom one thing: where snow lies between stones `dustOf` mixes both by their shares, as the land itself is painted. Grass gives the earth its turf stands in, which each planet may name for itself. */
import { add, scale, type Vec3 } from '../math/vec3.ts';
import { sharesIn, type GroundKind, type GroundMix } from './ground-kind.ts';
import { TRODDEN_EARTH, type Paint } from './meadow-paint.ts';

export const GROUND_COLOURS = {
  sand: [0.8, 0.6, 0.42],
  gravel: [0.6, 0.58, 0.55],
  rock: [0.56, 0.37, 0.27],
  snow: [0.3, 0.34, 0.42],
  wood: [0.43, 0.32, 0.215],
} as const satisfies Record<Exclude<GroundKind, 'grass'>, Paint>;

export function groundColour(kind: GroundKind, earth: Paint = TRODDEN_EARTH): Paint {
  return kind === 'grass' ? earth : GROUND_COLOURS[kind];
}

export const DUST = {
  shines: { sand: 0.45, grass: 0.3, gravel: 0.45, rock: 0.5, snow: 2, wood: 0.5 },
  loose: { sand: 1, snow: 0.9, gravel: 0.65, grass: 0.45, rock: 0.35, wood: 0.15 },
} as const satisfies Readonly<Record<string, Record<GroundKind, number>>>;

export interface RaisedDust {
  readonly colour: Vec3;
  readonly thick: number;
}

export function dustOf(mix: GroundMix, earth?: Paint): RaisedDust {
  const raised = sharesIn(mix).map(([kind, share]) => ({ thick: share * DUST.loose[kind], colour: scale(groundColour(kind, earth), DUST.shines[kind]) }));
  const thick = raised.reduce((sum, each) => sum + each.thick, 0);
  return { thick, colour: raised.reduce((sum: Vec3, each) => add(sum, scale(each.colour, each.thick / thick)), [0, 0, 0]) };
}
