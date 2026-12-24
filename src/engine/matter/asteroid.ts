/** @central What asteroids are made of, element by element, and how many atoms a rock of a given size holds. STONE_PARTS is how many parts in a million of a CI chondrite's mass each element is, as measured in fallen meteorites (Lodders, "Solar system abundances of the elements", 2010, table 2). ROCK_MAKEUP says how each kind of rock is mixed: most of Saturn's ring matter is water ice with a little stone in it, and iron ones follow the metal of the IIIAB iron meteorites. */
import { AVOGADRO } from './amounts.ts';
import { elementOf } from './elements.ts';

export type Shares = Readonly<Record<string, number>>;
export type Atoms = Readonly<Record<string, number>>;

export const STONE_PARTS = {
  H: 19700, Li: 1.47, Be: 0.021, B: 0.775, C: 34800, N: 2950, O: 459000, F: 58.2, Na: 4990, Mg: 95800, Al: 8500, Si: 107000,
  P: 967, S: 53500, Cl: 698, K: 544, Ca: 9220, Sc: 5.9, Ti: 451, V: 54.3, Cr: 2650, Mn: 1930, Fe: 185000, Co: 506,
  Ni: 10800, Cu: 131, Zn: 323, Ga: 9.71, Ge: 32.6, As: 1.74, Se: 20.3, Br: 3.26, Rb: 2.31, Sr: 7.81, Y: 1.53, Zr: 3.62,
  Nb: 0.279, Mo: 0.973, Ru: 0.686, Rh: 0.139, Pd: 0.558, Ag: 0.201, Cd: 0.674, In: 0.0778, Sn: 1.63, Sb: 0.145, Te: 2.28, I: 0.53,
  Cs: 0.188, Ba: 2.41, La: 0.242, Ce: 0.622, Pr: 0.0946, Nd: 0.471, Sm: 0.152, Eu: 0.0578, Gd: 0.205, Tb: 0.0384, Dy: 0.255, Ho: 0.0572,
  Er: 0.163, Tm: 0.0261, Yb: 0.169, Lu: 0.0253, Hf: 0.106, Ta: 0.0145, W: 0.096, Re: 0.0393, Os: 0.493, Ir: 0.469, Pt: 0.947, Au: 0.146,
  Hg: 0.35, Tl: 0.142, Pb: 2.63, Bi: 0.11, Th: 0.031, U: 0.0081,
} as const;

export const ROCK_MAKEUP = {
  ice: { density: 950, water: 0.95 },
  stone: { density: 2100, water: 0 },
  iron: { density: 7800, metal: { Ni: 79900, Co: 5130, P: 3000, Ge: 40, Ga: 20.9, As: 6.24, Au: 0.83, Ir: 0.774 } },
} as const;
export type RockKind = keyof typeof ROCK_MAKEUP;
export const ROCKS = Object.keys(ROCK_MAKEUP) as readonly RockKind[];

const MILLION = 1e6;
const GRAMS_PER_KILOGRAM = 1000;
const wholeOf = (parts: Shares): number => Object.values(parts).reduce((sum, part) => sum + part, 0);
const scaled = (parts: Shares, by: number): Shares => Object.fromEntries(Object.entries(parts).map(([symbol, part]) => [symbol, part * by]));

const inStone = scaled(STONE_PARTS, 1 / wholeOf(STONE_PARTS));

export function massShares(kind: RockKind): Shares {
  if (kind === 'stone') return inStone;
  if (kind === 'iron') {
    const { metal } = ROCK_MAKEUP.iron;
    return { ...scaled(metal, 1 / MILLION), Fe: 1 - wholeOf(metal) / MILLION };
  }
  const { water } = ROCK_MAKEUP.ice;
  const hydrogen = 2 * elementOf('H').mass;
  const oxygen = elementOf('O').mass;
  const stone = scaled(inStone, 1 - water);
  return { ...stone, H: stone.H! + (water * hydrogen) / (hydrogen + oxygen), O: stone.O! + (water * oxygen) / (hydrogen + oxygen) };
}

export const rockKilograms = (kind: RockKind, radius: number): number => (4 / 3) * Math.PI * radius ** 3 * ROCK_MAKEUP[kind].density;

export function atomsIn(kind: RockKind, radius: number): Atoms {
  const grams = rockKilograms(kind, radius) * GRAMS_PER_KILOGRAM;
  return Object.fromEntries(Object.entries(massShares(kind)).map(([symbol, share]) => [symbol, ((grams * share) / elementOf(symbol).mass) * Number(AVOGADRO)]));
}
