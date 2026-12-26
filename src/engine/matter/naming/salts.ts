/** @central Names of salts. Every bond between a metal and its partners is cut, each partner is named as the ion it leaves, and the metals are cited first. */
import { type Element, elementOf } from '../elements.ts';
import { type Bond, countAtoms, type Molecule, neighboursOf, splitMolecules } from '../molecule.ts';
import { isMetal } from '../nature.ts';
import { centreOf, saltOf } from './acids.ts';
import { ideOf } from './composition.ts';
import { type Reader, readerOf } from './structural.ts';
import { bracketed, CannotName, several } from './words.ts';

const FULL_CHARGE: Readonly<Record<string, number>> = { H: 1, F: 1, Cl: 1, Br: 1, I: 1, At: 1, O: 2, S: 2, Se: 2, Te: 2, N: 3, P: 3, As: 3, Sb: 3, C: 4, Si: 4 };
const SMALL_IONS: Readonly<Record<string, string>> = { 'O1 H1': 'hydroxide', 'S1 H1': 'sulfanide', 'C1 N1': 'cyanide', 'N1 H2': 'azanide', 'N3': 'azide', 'O2': 'peroxide' };
const STANDING_FOR_METAL = 'H';

interface Ion {
  readonly text: string;
  readonly isMonatomic: boolean;
}

const keyOf = (molecule: Molecule): string => Object.entries(countAtoms(molecule.atoms)).filter(([symbol]) => symbol !== 'H').map(([symbol, count]) => `${symbol}${count}`).sort().concat(molecule.atoms.includes('H') ? [`H${molecule.atoms.filter((symbol) => symbol === 'H').length}`] : []).join(' ');

function anionEnding(name: string, count: number): string {
  const cited = count > 1 ? several(count).replace(/a$/, 'a?') : '';
  if (!new RegExp(`${cited}(${count > 1 ? 'oic acid|carboxylic acid|sulfonic acid' : 'ic acid'}|thiol|ol)$`).test(name)) throw new CannotName('An ion whose acid places are not all in its suffix.');
  return name.endsWith('ol') ? `${name}ate` : name.replace(/ic acid$/, 'ate');
}

function ionOf(partner: Molecule, charge: number): Ion {
  const loose = partner.atoms.length;
  const [only] = partner.atoms;
  if (loose === 1) {
    if (FULL_CHARGE[only!] !== charge) throw new CannotName('An ion with an unusual charge.');
    return { text: ideOf(elementOf(only!)), isMonatomic: true };
  }
  const small = charge === (keyOf(partner) === 'O2' ? 2 : 1) ? SMALL_IONS[keyOf(partner)] : undefined;
  if (small) return { text: small, isMonatomic: ['hydroxide', 'cyanide'].includes(small) };
  throw new CannotName('Not a small ion.');
}

function acidIon(reader: Reader, cut: readonly number[]): string {
  const centre = centreOf(reader.graph);
  if (centre) {
    const { symbols, links, hydrogens } = reader.graph;
    if (centre.arms.some((arm) => symbols[arm] !== 'O' || links[arm]!.length > 1) || cut.some((atom) => !centre.arms.includes(atom))) throw new CannotName('A salt of a part ester.');
    const left = centre.arms.reduce((sum, arm) => sum + hydrogens[arm]!, 0) - cut.length;
    return `${several(left)}${left ? 'hydrogen ' : ''}${saltOf(centre)}`;
  }
  const groups = reader.principal();
  const isWhole = groups.length === cut.length && cut.every((atom) => groups.some(({ outside }) => outside.includes(atom)));
  if (!isWhole || !['acid', 'sulfonic', 'alcohol', 'thiol'].includes(groups[0]!.kind)) throw new CannotName('An ion these rules do not reach.');
  return anionEnding(reader.wholeName(), cut.length);
}

const elementWord = (text: string): string => text.replace(/^(di|tri|tetra|penta|hexa)/, '');
const isMetalAt = (molecule: Molecule, atom: number): boolean => isMetal(elementOf(molecule.atoms[atom]!));

function isOrganic(molecule: Molecule, metal: number): boolean {
  const near = neighboursOf(molecule);
  const isCyanide = (atom: number): boolean => near[atom]!.length === 2 && near[atom]!.some((next) => molecule.atoms[next] === 'N');
  return elementOf(molecule.atoms[metal]!).block === 'p' && near[metal]!.some((atom) => molecule.atoms[atom] === 'H' || (molecule.atoms[atom] === 'C' && !isCyanide(atom)));
}

const STEADY: Readonly<Record<string, number>> = { Al: 3, Zn: 2, Cd: 2, Ag: 1, Sc: 3, Y: 3, La: 3 };
const steadyCharge = ({ symbol, group, block }: Element): number | undefined => (block === 's' ? group : STEADY[symbol]);

const NUMERALS = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'] as const;

function metalText(symbol: string, count: number, pairs: number, isCounted: boolean): string {
  const element = elementOf(symbol);
  return `${several(count)}${element.english.toLowerCase()}${steadyCharge(element) === undefined && !isCounted ? `(${NUMERALS[pairs]})` : ''}`;
}

export function saltName(molecule: Molecule): string | undefined {
  const metals = molecule.atoms.flatMap((_, atom) => (isMetalAt(molecule, atom) ? [atom] : []));
  if (!metals.length || metals.length === molecule.atoms.length) return undefined;
  if (metals.some((atom) => isOrganic(molecule, atom))) return undefined;
  const cuts = molecule.bonds.filter(([from, to]) => metals.includes(from) || metals.includes(to));
  if (metals.some((metal) => !cuts.some((bond) => bond[0] === metal || bond[1] === metal))) throw new CannotName('A loose metal.');
  if (cuts.some(([from, to]) => metals.includes(from) && metals.includes(to))) throw new CannotName('Metals joined to each other.');
  const pairsOf = (metal: number): number => cuts.reduce((sum, [from, to, shared]) => sum + (from === metal || to === metal ? shared : 0), 0);
  if (metals.some((metal) => (steadyCharge(elementOf(molecule.atoms[metal]!)) ?? pairsOf(metal)) !== pairsOf(metal))) throw new CannotName('A metal short of its usual charge.');
  const ions = ionsIn(molecule, metals, cuts).sort((a, b) => a.text.localeCompare(b.text));
  const each = [...new Set(ions.map(({ text }) => text))].map((text) => ({ text, isMonatomic: ions.find((ion) => ion.text === text)!.isMonatomic, count: ions.filter((ion) => ion.text === text).length }));
  const partners = each.map(({ text, isMonatomic, count }) => (count === 1 ? text : isMonatomic ? `${several(count)}${text}` : `${['', '', 'bis', 'tris'][count] ?? `${several(count)}kis`}${bracketed(text)}`));
  const isCounted = metals.length > 1 || ions.length > 1;
  const cations = Object.entries(countAtoms(metals.map((atom) => molecule.atoms[atom]!))).map(([symbol, count]) => metalText(symbol, count, pairsOf(metals[0]!), isCounted));
  return [...cations.sort((a, b) => elementWord(a).localeCompare(elementWord(b))), ...partners].join(' ');
}

function ionsIn(molecule: Molecule, metals: readonly number[], cuts: readonly Bond[]): Ion[] {
  const kept = molecule.atoms.flatMap((_, atom) => (metals.includes(atom) ? [] : [atom]));
  const placeOf = new Map(kept.map((atom, place) => [atom, place]));
  const loose: Molecule = { atoms: kept.map((atom) => molecule.atoms[atom]!), bonds: molecule.bonds.filter((bond) => !cuts.includes(bond)).map(([from, to, pairs]) => [placeOf.get(from)!, placeOf.get(to)!, pairs]) };
  const owed = kept.map((atom) => cuts.reduce((sum, [from, to, pairs]) => sum + (from === atom || to === atom ? pairs : 0), 0));
  return partsWith(loose, owed).map(({ part, charges }) => {
    const charge = charges.reduce((sum, value) => sum + value, 0);
    try {
      return ionOf(part, charge);
    } catch (error) {
      if (!(error instanceof CannotName) || part.atoms.length === 1) throw error;
      return { text: acidIon(readerOf(withHydrogen(part, charges)), cutPlaces(part, charges)), isMonatomic: false };
    }
  });
}

function withHydrogen({ atoms, bonds }: Molecule, charges: readonly number[]): Molecule {
  if (charges.some((charge) => charge > 1)) throw new CannotName('An atom that lost two metals.');
  const owing = charges.flatMap((charge, atom) => (charge ? [atom] : []));
  return { atoms: [...atoms, ...owing.map(() => STANDING_FOR_METAL)], bonds: [...bonds, ...owing.map((atom, index): Bond => [atom, atoms.length + index, 1])] };
}

function cutPlaces({ atoms }: Molecule, charges: readonly number[]): readonly number[] {
  const heavy = atoms.flatMap((symbol, atom) => (symbol === 'H' ? [] : [atom]));
  return heavy.flatMap((atom, place) => (charges[atom] ? [place] : []));
}

function partsWith(molecule: Molecule, owed: readonly number[]): readonly { readonly part: Molecule; readonly charges: readonly number[] }[] {
  const marked = splitMolecules({ atoms: molecule.atoms.map((_, atom) => String(atom)), bonds: molecule.bonds });
  return marked.map(({ atoms, bonds }) => ({ part: { atoms: atoms.map((atom) => molecule.atoms[Number(atom)]!), bonds }, charges: atoms.map((atom) => owed[Number(atom)]!) }));
}
