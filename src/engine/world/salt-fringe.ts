/** @central The country between a salt flat and the green land behind it, as round the Salar de Uyuni: past the crust comes grey mud that dried and cracked, then straw-coloured bunches of dry grass and low scrub, and only then the wood. Everything is told by one number, the metres one stands inland of the ragged edge of the salt, so that the paint of the ground, the grass and every plant change along the same line, each by degrees and none all at once. Whatever grows here names two distances, where its first ones stand and where it is whole. */
import { smoothstep } from '../math/smoothstep.ts';
import type { PlanetRecipe } from './planet-recipe.ts';

export const SALT_FRINGE = {
  salts: [0, 10],
  barren: 6,
  mud: [16, 40],
  dry: [44, 82],
  mudShade: [0.128, 0.105, 0.078],
  mudSunny: [0.186, 0.156, 0.118],
  dryShade: [0.135, 0.118, 0.052],
  drySunny: [0.235, 0.198, 0.088],
  rises: { by: 1.3, over: 46, soft: 1.6, letsGo: [56, 90] },
  tussocks: { from: 5, full: 50, metres: 4.2, cut: 0.28, noise: 1861, taller: 1.2 },
  smallest: 0.42,
  woods: [30, 88],
  frays: { by: 16, metres: 19, noise: 1871 },
} as const;

export const FRINGE_MUD = 'mudByTheSalt';

export const hasFringe = ({ cover }: Pick<PlanetRecipe, 'cover'>): boolean => cover.bare.some(({ called }) => called === FRINGE_MUD);

export interface FringeShares {
  readonly salt: number;
  readonly mud: number;
  readonly dry: number;
  readonly green: number;
}

const beyond = ([from, to]: readonly [number, number], metres: number): number => smoothstep(from, to, metres);

export function fringeAt(inland: number): FringeShares {
  const [offSalt, offMud, offDry] = [beyond(SALT_FRINGE.salts, inland), beyond(SALT_FRINGE.mud, inland), beyond(SALT_FRINGE.dry, inland)];
  return { salt: 1 - offSalt, mud: offSalt * (1 - offMud), dry: offMud * (1 - offDry), green: offMud * offDry };
}

const f = (value: number): string => value.toFixed(6);
const beyondWgsl = ([from, to]: readonly [number, number], metres: string): string => `smoothstep(${f(from)}, ${f(to)}, ${metres})`;

export const offMudWgsl = (metres: string): string => beyondWgsl(SALT_FRINGE.mud, metres);
export const offDryWgsl = (metres: string): string => beyondWgsl(SALT_FRINGE.dry, metres);
export const muddyWgsl = (metres: string): string => `(1.0 - ${offMudWgsl(metres)})`;
export const dryWgsl = (metres: string): string => `(1.0 - ${offDryWgsl(metres)})`;

export const shoreFloor = (inland: number): number => SALT_FRINGE.rises.by * smoothstep(0, SALT_FRINGE.rises.over, inland);
