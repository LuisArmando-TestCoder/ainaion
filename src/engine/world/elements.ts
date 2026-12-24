/** @central What the meteorites are made of, element by element. `stone` is how many parts in a million of a CI chondrite's mass each element is, as measured in fallen meteorites (Lodders, "Solar system abundances of the elements", 2010, table 2); `weight` is its atomic weight. ROCK_MAKEUP says how each kind of rock is mixed: most of Saturn's ring matter is water ice with a little stone in it, and iron ones follow the metal of the IIIAB iron meteorites. `atomsIn` turns the size of a rock into a number of atoms for each element. */
export const ELEMENTS = {
  H: { name: 'Hydrogen', weight: 1.008, stone: 19700 },
  Li: { name: 'Lithium', weight: 6.94, stone: 1.47 },
  Be: { name: 'Beryllium', weight: 9.0122, stone: 0.021 },
  B: { name: 'Boron', weight: 10.81, stone: 0.775 },
  C: { name: 'Carbon', weight: 12.011, stone: 34800 },
  N: { name: 'Nitrogen', weight: 14.007, stone: 2950 },
  O: { name: 'Oxygen', weight: 15.999, stone: 459000 },
  F: { name: 'Fluorine', weight: 18.998, stone: 58.2 },
  Na: { name: 'Sodium', weight: 22.99, stone: 4990 },
  Mg: { name: 'Magnesium', weight: 24.305, stone: 95800 },
  Al: { name: 'Aluminium', weight: 26.982, stone: 8500 },
  Si: { name: 'Silicon', weight: 28.085, stone: 107000 },
  P: { name: 'Phosphorus', weight: 30.974, stone: 967 },
  S: { name: 'Sulfur', weight: 32.06, stone: 53500 },
  Cl: { name: 'Chlorine', weight: 35.45, stone: 698 },
  K: { name: 'Potassium', weight: 39.098, stone: 544 },
  Ca: { name: 'Calcium', weight: 40.078, stone: 9220 },
  Sc: { name: 'Scandium', weight: 44.956, stone: 5.9 },
  Ti: { name: 'Titanium', weight: 47.867, stone: 451 },
  V: { name: 'Vanadium', weight: 50.942, stone: 54.3 },
  Cr: { name: 'Chromium', weight: 51.996, stone: 2650 },
  Mn: { name: 'Manganese', weight: 54.938, stone: 1930 },
  Fe: { name: 'Iron', weight: 55.845, stone: 185000 },
  Co: { name: 'Cobalt', weight: 58.933, stone: 506 },
  Ni: { name: 'Nickel', weight: 58.693, stone: 10800 },
  Cu: { name: 'Copper', weight: 63.546, stone: 131 },
  Zn: { name: 'Zinc', weight: 65.38, stone: 323 },
  Ga: { name: 'Gallium', weight: 69.723, stone: 9.71 },
  Ge: { name: 'Germanium', weight: 72.63, stone: 32.6 },
  As: { name: 'Arsenic', weight: 74.922, stone: 1.74 },
  Se: { name: 'Selenium', weight: 78.971, stone: 20.3 },
  Br: { name: 'Bromine', weight: 79.904, stone: 3.26 },
  Rb: { name: 'Rubidium', weight: 85.468, stone: 2.31 },
  Sr: { name: 'Strontium', weight: 87.62, stone: 7.81 },
  Y: { name: 'Yttrium', weight: 88.906, stone: 1.53 },
  Zr: { name: 'Zirconium', weight: 91.224, stone: 3.62 },
  Nb: { name: 'Niobium', weight: 92.906, stone: 0.279 },
  Mo: { name: 'Molybdenum', weight: 95.95, stone: 0.973 },
  Ru: { name: 'Ruthenium', weight: 101.07, stone: 0.686 },
  Rh: { name: 'Rhodium', weight: 102.91, stone: 0.139 },
  Pd: { name: 'Palladium', weight: 106.42, stone: 0.558 },
  Ag: { name: 'Silver', weight: 107.87, stone: 0.201 },
  Cd: { name: 'Cadmium', weight: 112.41, stone: 0.674 },
  In: { name: 'Indium', weight: 114.82, stone: 0.0778 },
  Sn: { name: 'Tin', weight: 118.71, stone: 1.63 },
  Sb: { name: 'Antimony', weight: 121.76, stone: 0.145 },
  Te: { name: 'Tellurium', weight: 127.6, stone: 2.28 },
  I: { name: 'Iodine', weight: 126.9, stone: 0.53 },
  Cs: { name: 'Caesium', weight: 132.91, stone: 0.188 },
  Ba: { name: 'Barium', weight: 137.33, stone: 2.41 },
  La: { name: 'Lanthanum', weight: 138.91, stone: 0.242 },
  Ce: { name: 'Cerium', weight: 140.12, stone: 0.622 },
  Pr: { name: 'Praseodymium', weight: 140.91, stone: 0.0946 },
  Nd: { name: 'Neodymium', weight: 144.24, stone: 0.471 },
  Sm: { name: 'Samarium', weight: 150.36, stone: 0.152 },
  Eu: { name: 'Europium', weight: 151.96, stone: 0.0578 },
  Gd: { name: 'Gadolinium', weight: 157.25, stone: 0.205 },
  Tb: { name: 'Terbium', weight: 158.93, stone: 0.0384 },
  Dy: { name: 'Dysprosium', weight: 162.5, stone: 0.255 },
  Ho: { name: 'Holmium', weight: 164.93, stone: 0.0572 },
  Er: { name: 'Erbium', weight: 167.26, stone: 0.163 },
  Tm: { name: 'Thulium', weight: 168.93, stone: 0.0261 },
  Yb: { name: 'Ytterbium', weight: 173.05, stone: 0.169 },
  Lu: { name: 'Lutetium', weight: 174.97, stone: 0.0253 },
  Hf: { name: 'Hafnium', weight: 178.49, stone: 0.106 },
  Ta: { name: 'Tantalum', weight: 180.95, stone: 0.0145 },
  W: { name: 'Tungsten', weight: 183.84, stone: 0.096 },
  Re: { name: 'Rhenium', weight: 186.21, stone: 0.0393 },
  Os: { name: 'Osmium', weight: 190.23, stone: 0.493 },
  Ir: { name: 'Iridium', weight: 192.22, stone: 0.469 },
  Pt: { name: 'Platinum', weight: 195.08, stone: 0.947 },
  Au: { name: 'Gold', weight: 196.97, stone: 0.146 },
  Hg: { name: 'Mercury', weight: 200.59, stone: 0.35 },
  Tl: { name: 'Thallium', weight: 204.38, stone: 0.142 },
  Pb: { name: 'Lead', weight: 207.2, stone: 2.63 },
  Bi: { name: 'Bismuth', weight: 208.98, stone: 0.11 },
  Th: { name: 'Thorium', weight: 232.04, stone: 0.031 },
  U: { name: 'Uranium', weight: 238.03, stone: 0.0081 },
} as const satisfies Readonly<Record<string, { readonly name: string; readonly weight: number; readonly stone: number }>>;
export type ElementSymbol = keyof typeof ELEMENTS;
export type Atoms = Readonly<Partial<Record<ElementSymbol, number>>>;

export const ELEMENT_SYMBOLS = Object.keys(ELEMENTS) as readonly ElementSymbol[];
export const ROCK_KINDS_FAR = ['ice', 'stone', 'iron'] as const;
export type FarRockKind = (typeof ROCK_KINDS_FAR)[number];

const MILLION = 1e6;
export const AVOGADRO = 6.02214076e23;
export const ROCK_MAKEUP = {
  ice: { density: 950, water: 0.95 },
  stone: { density: 2100, water: 0 },
  iron: { density: 7800, metal: { Ni: 79900, Co: 5130, P: 3000, Ge: 40, Ga: 20.9, As: 6.24, Au: 0.83, Ir: 0.774 } },
} as const;

const WATER_WEIGHT = 2 * ELEMENTS.H.weight + ELEMENTS.O.weight;
const stoneShares = ELEMENT_SYMBOLS.map((symbol) => [symbol, ELEMENTS[symbol].stone] as const);
const stoneWhole = stoneShares.reduce((sum, [, parts]) => sum + parts, 0);
const inStone = Object.fromEntries(stoneShares.map(([symbol, parts]) => [symbol, parts / stoneWhole])) as Readonly<Record<ElementSymbol, number>>;
const metal: Readonly<Partial<Record<ElementSymbol, number>>> = ROCK_MAKEUP.iron.metal;
const besideIron = Object.values(metal).reduce((sum, parts) => sum + parts, 0);

export function massShares(kind: FarRockKind): Readonly<Partial<Record<ElementSymbol, number>>> {
  if (kind === 'stone') return inStone;
  if (kind === 'iron') return { ...Object.fromEntries(Object.entries(metal).map(([symbol, parts]) => [symbol, parts / MILLION])), Fe: 1 - besideIron / MILLION };
  const { water } = ROCK_MAKEUP.ice;
  const wet = { H: (2 * ELEMENTS.H.weight) / WATER_WEIGHT, O: ELEMENTS.O.weight / WATER_WEIGHT };
  return Object.fromEntries(ELEMENT_SYMBOLS.map((symbol) => [symbol, (1 - water) * inStone[symbol] + (symbol === 'H' || symbol === 'O' ? water * wet[symbol] : 0)]));
}

export const rockKilograms = (kind: FarRockKind, radius: number): number => (4 / 3) * Math.PI * radius ** 3 * ROCK_MAKEUP[kind].density;

export function atomsIn(kind: FarRockKind, radius: number): Atoms {
  const grams = rockKilograms(kind, radius) * 1000;
  return Object.fromEntries(Object.entries(massShares(kind)).map(([symbol, share]) => [symbol, (grams * share * AVOGADRO) / ELEMENTS[symbol as ElementSymbol].weight]));
}

export function addedAtoms(one: Atoms, other: Atoms): Atoms {
  const sum: Partial<Record<ElementSymbol, number>> = { ...one };
  for (const [symbol, count] of Object.entries(other)) sum[symbol as ElementSymbol] = (sum[symbol as ElementSymbol] ?? 0) + count;
  return sum;
}
