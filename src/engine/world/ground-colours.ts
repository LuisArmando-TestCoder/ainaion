/** @central The bare colour of every ground a foot can stand on. The land is painted with it, and whatever the ground throws up when it is struck takes it from here too, so dust over snow is snow; Every ground turns to dust by one rule and not by a number of its own: grains in the air pass light among them, so `powdered` keeps the hue and draws the brightness towards `pale`, by the share `evens`. A new ground or another planet's earth needs only its colour. `loose` says how readily each ground gives its grains. Ground is seldom one thing: where snow lies between stones `dustOf` mixes both by their shares, as the land itself is painted. Grass gives the earth its turf stands in, which each planet may name for itself. */
import { add, dot, scale, type Vec3 } from '../math/vec3.ts';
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
  pale: 0.5,
  evens: 0.8,
  loose: { sand: 1, snow: 0.9, gravel: 0.65, grass: 0.45, rock: 0.35, wood: 0.15 },
} as const satisfies { readonly pale: number; readonly evens: number; readonly loose: Record<GroundKind, number> };

export interface RaisedDust {
  readonly colour: Vec3;
  readonly thick: number;
}

const brightnessOf = (colour: Paint): number => dot(colour, [0.2126, 0.7152, 0.0722]);

export function powdered(colour: Paint): Vec3 {
  return scale(colour, (DUST.pale / Math.max(brightnessOf(colour), 1e-3)) ** DUST.evens);
}

export function dustOf(mix: GroundMix, earth?: Paint): RaisedDust {
  const raised = sharesIn(mix).map(([kind, share]) => ({ thick: share * DUST.loose[kind], colour: powdered(groundColour(kind, earth)) }));
  const thick = raised.reduce((sum, each) => sum + each.thick, 0);
  return { thick, colour: raised.reduce((sum: Vec3, each) => add(sum, scale(each.colour, each.thick / thick)), [0, 0, 0]) };
}
