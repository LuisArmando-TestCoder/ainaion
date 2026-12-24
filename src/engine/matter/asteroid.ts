/** @central What asteroids are made of, as shares of their mass, and how many atoms a piece of one really holds. The shares are those of the meteorites that fall from each kind; the rarest elements follow the Earth's crust. */
import { atomsInGrams } from './amounts.ts';
import { ELEMENTS } from './elements.ts';
import type { Load } from './hold.ts';

export type Shares = Readonly<Record<string, number>>;

export const ASTEROIDS = {
  carbonaceous: { O: 0.459, Fe: 0.185, Si: 0.107, Mg: 0.0958, S: 0.0535, C: 0.0348, H: 0.0197, Ni: 0.0108, Ca: 0.00922, Al: 0.0085, Na: 0.00499, N: 0.00295, Cr: 0.00265, Mn: 0.00193, P: 0.000985, Cl: 0.000698, K: 0.000544, Co: 0.000506, Ti: 0.000447, Zn: 0.00031, Cu: 0.000131, F: 0.00006 },
  stony: { O: 0.357, Fe: 0.275, Si: 0.169, Mg: 0.14, S: 0.02, Ni: 0.016, Ca: 0.0125, Al: 0.0113, Na: 0.0064, Cr: 0.00366, Mn: 0.00232, C: 0.0011, P: 0.00108, Co: 0.00081, K: 0.00078, Ti: 0.0006, Cl: 0.00008 },
  metallic: { Fe: 0.91, Ni: 0.08, Co: 0.005, P: 0.002, S: 0.001, C: 0.0001, Cu: 0.00015, Ge: 0.0001, Ga: 0.00006, Pt: 0.00001, Ir: 0.000004, Au: 0.000001 },
  icy: { O: 0.62, C: 0.15, H: 0.09, Si: 0.05, Fe: 0.03, Mg: 0.03, N: 0.02, S: 0.01, He: 0.00001, Ar: 0.00001, Kr: 0.000001, Xe: 0.000001 },
} as const satisfies Readonly<Record<string, Shares>>;

export type AsteroidKind = keyof typeof ASTEROIDS;
export const ASTEROID_KINDS = Object.keys(ASTEROIDS) as readonly AsteroidKind[];
const CRUST_PER_MILLION = 1e6;
const GRAMS_PER_KILOGRAM = 1000;

export function atomsMined(kind: AsteroidKind, kilograms: number): Load {
  const listed: Shares = ASTEROIDS[kind];
  const shares = ELEMENTS.map(({ symbol, crust }) => listed[symbol] ?? (kind === 'icy' ? 0 : crust / CRUST_PER_MILLION / 10));
  const whole = shares.reduce((sum, share) => sum + share, 0);
  return Object.fromEntries(
    ELEMENTS.flatMap(({ symbol, mass }, index) => {
      const atoms = atomsInGrams((kilograms * GRAMS_PER_KILOGRAM * shares[index]!) / whole, mass);
      return atoms > 0n ? [[symbol, atoms]] : [];
    }),
  );
}
