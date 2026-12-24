/** @central What a molecule is like. Everything here is worked out from its atoms, its bonds and its shape: where its electrons lean, how strongly it turns in an electric field, what burning it gives, and the traits other systems of the game can build on. */
import { type Arrangement, assemble, createAssembly, type Assembly, ROOM_CELSIUS } from './assembly.ts';
import { holdingOf } from './bonding.ts';
import { type Element, elementOf } from './elements.ts';
import { countAtoms, type Counts, massOf, type Molecule, neighboursOf } from './molecule.ts';
import { bondLength, lonePairsOf, type Place } from './shape.ts';
import { outerElectrons, restingPairs } from './valence.ts';

const DEBYE_PER_CHARGE_ANGSTROM = 4.803;
const SALT_LEAN = 0.6;
export const TRAIT_LIMITS = { fuel: 5, burst: 4.5, polar: 0.9 } as const;
const LAST_LASTING_ELEMENT = 83;
const ALWAYS_DECAY = new Set(['Tc', 'Pm']);
const HALOGENS = 17;
const NOBLE = 18;

export function leanBetween(from: Element, to: Element): number {
  const pull = to.pull - from.pull;
  const size = Math.abs(pull);
  return Math.sign(pull) * Math.max(size / (size + 2.6), 1 - Math.exp((-size * size) / 4));
}

export function leansOn(molecule: Molecule): readonly number[] {
  const leans = molecule.atoms.map(() => 0);
  const elements = molecule.atoms.map(elementOf);
  for (const [from, to, pairs] of molecule.bonds) {
    const moved = leanBetween(elements[from]!, elements[to]!) * Math.sqrt(pairs);
    leans[from]! += moved;
    leans[to]! -= moved;
  }
  return leans;
}

export function dipoleOf(molecule: Molecule, places: readonly Place[]): number {
  const sum = [0, 0, 0];
  leansOn(molecule).forEach((lean, atom) => places[atom]!.forEach((value, axis) => (sum[axis]! += lean * value)));
  return Math.sqrt(sum.reduce((total, value) => total + value * value, 0)) * DEBYE_PER_CHARGE_ANGSTROM;
}

export const isMetal = ({ block, group, period, symbol }: Element): boolean => symbol !== 'H' && symbol !== 'He' && (block !== 'p' || (group === 13 && period > 2) || (group === 14 && period > 4) || (group === 15 && period > 5) || (group === 16 && period > 5));

function oxygenWanted(symbol: string): number {
  const element = elementOf(symbol);
  if (symbol === 'O') return -1;
  if (symbol === 'N' || element.group === HALOGENS || element.group === NOBLE) return 0;
  return (element.block === 'p' ? outerElectrons(element) : restingPairs(element)) / 2;
}

export interface Fire {
  readonly fuel: number;
  readonly oxygen: number;
  readonly atoms: readonly string[];
}

export function fireOf(molecule: Molecule): Fire | undefined {
  const wanted = molecule.atoms.reduce((sum, symbol) => sum + oxygenWanted(symbol), 0);
  if (wanted <= 0) return undefined;
  const fuel = Number.isInteger(wanted / 2) ? 1 : Number.isInteger(wanted) ? 2 : 4;
  const oxygen = (wanted * fuel) / 2;
  const atoms = [...Array.from({ length: fuel }, () => molecule.atoms).flat(), ...Array.from({ length: oxygen * 2 }, () => 'O')];
  return { fuel, oxygen, atoms };
}

let oxygenHolds: number | undefined;
const holdsOxygen = (): number => (oxygenHolds ??= assemble(['O', 'O'], { staysWhole: true })[0]!.holds);

const FEW_ATOMS = 14;
export const copiesToSettle = (molecule: Molecule): number => (molecule.atoms.length <= FEW_ATOMS ? 2 : 1);

export const FLAME_CELSIUS = 1200;
export const settleFreely = (atoms: readonly string[], celsius = ROOM_CELSIUS): Assembly => createAssembly(atoms, { staysWhole: false, celsius });

const megajoulesPerKilogram = (kilojoulesPerMole: number, grams: number): number => kilojoulesPerMole / grams;

export const heatOfSettling = (molecule: Molecule, settled: Arrangement): number => settled.holds / copiesToSettle(molecule) - holdingOf(molecule).total;

export function heatOfFire(molecule: Molecule, fire: Fire, burnt: Arrangement): number {
  return (burnt.holds - fire.fuel * holdingOf(molecule).total - fire.oxygen * holdsOxygen()) / fire.fuel;
}

export const perKilogram = (heat: number, counts: Counts): number => megajoulesPerKilogram(heat, massOf(counts));

export const TRAITS = ['fuel', 'bursts', 'feedsFire', 'mixesWithWater', 'openBond', 'salt', 'metal', 'decays'] as const;
export type Trait = (typeof TRAITS)[number];

export interface Heats {
  readonly settling?: number | undefined;
  readonly burning?: number | undefined;
}

export function traitsOf(molecule: Molecule, places: readonly Place[], heats: Heats): readonly Trait[] {
  const elements = molecule.atoms.map(elementOf);
  const counts = countAtoms(molecule.atoms);
  const neighbours = neighboursOf(molecule);
  const isMetalLump = elements.every(isMetal);
  const isSalt = molecule.bonds.some(([from, to]) => Math.abs(leanBetween(elements[from]!, elements[to]!)) >= SALT_LEAN);
  const lone = lonePairsOf(molecule);
  const givesHydrogen = elements.some(({ symbol }, atom) => symbol === 'H' && neighbours[atom]!.some((other) => 'NOF'.includes(molecule.atoms[other]!)));
  const heavy = elements.filter(({ symbol }) => symbol !== 'H').length;
  const holdsLooseOxygen = molecule.bonds.some(([from, to]) => [[from, to], [to, from]].some(([oxygen, other]) => molecule.atoms[oxygen!] === 'O' && ['O', 'N', 'Cl', 'Br', 'I', 'F'].includes(molecule.atoms[other!]!)));
  const has: Record<Trait, boolean> = {
    fuel: perKilogram(heats.burning ?? 0, counts) > TRAIT_LIMITS.fuel,
    bursts: perKilogram(heats.settling ?? 0, counts) > TRAIT_LIMITS.burst,
    feedsFire: holdsLooseOxygen,
    mixesWithWater: isSalt || (dipoleOf(molecule, places) > TRAIT_LIMITS.polar && givesHydrogen && heavy < 6),
    openBond: lone.some((pairs) => !Number.isInteger(pairs)) || (molecule.atoms.length === 1 && elements[0]!.group !== NOBLE && !isMetalLump),
    salt: isSalt,
    metal: isMetalLump,
    decays: elements.some(({ number, symbol }) => number > LAST_LASTING_ELEMENT || ALWAYS_DECAY.has(symbol)),
  };
  return TRAITS.filter((trait) => has[trait]);
}

export interface Meeting {
  readonly strength: number;
  readonly lean: number;
  readonly length: number;
  readonly atoms: readonly string[];
}

const divisor = (a: number, b: number): number => (b === 0 ? a : divisor(b, a % b));

export function meetingOf(a: string, b: string): Meeting | undefined {
  const [first, second] = [elementOf(a), elementOf(b)];
  const reach = [restingPairs(first), restingPairs(second)] as const;
  if (!reach[0] || !reach[1]) return undefined;
  const shared = divisor(reach[0], reach[1]);
  const atoms = a === b ? [a, a] : [...Array.from({ length: reach[1] / shared }, () => a), ...Array.from({ length: reach[0] / shared }, () => b)];
  return { strength: holdingOf({ atoms: [a, b], bonds: [[0, 1, 1]] }).total, lean: leanBetween(first, second), length: bondLength(a, b, 1), atoms };
}
