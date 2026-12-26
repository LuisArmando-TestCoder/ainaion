/** @central Names any molecule the way chemists do, worked out and never looked up. The first rules that fit decide: a salt by its ions, an acid by its centre, anything else by its chains and rings. What they cannot reach is named by its composition, and the answer says which kind it is. */
import { countAtoms, type Molecule } from '../molecule.ts';
import { acidName } from './acids.ts';
import { compositionName } from './composition.ts';
import { saltName } from './salts.ts';
import { readerOf } from './structural.ts';
import { CannotName } from './words.ts';

export { chemicalName } from './interlingua.ts';

export interface ScientificName {
  readonly text: string;
  readonly from: 'structure' | 'composition';
}

function structureName(molecule: Molecule): string {
  const salt = saltName(molecule);
  if (salt) return salt;
  const reader = readerOf(molecule);
  return acidName(reader) ?? reader.wholeName();
}

const triedOr = (rules: () => string, otherwise: () => string | undefined): string | undefined => {
  try {
    return rules();
  } catch (error) {
    if (!(error instanceof CannotName)) throw error;
    return otherwise();
  }
};

const MOST_USUAL_PAIRS: Readonly<Record<string, number>> = { S: 2, Se: 2, Te: 2, Cl: 1, Br: 1, I: 1 };

function givingOf({ atoms, bonds }: Molecule): readonly string[] {
  const held = atoms.map((_, atom) => bonds.reduce((sum, [from, to, pairs]) => sum + (from === atom || to === atom ? pairs : 0), 0));
  return atoms.filter((symbol, atom) => held[atom]! > (MOST_USUAL_PAIRS[symbol] ?? Infinity));
}

export function scientificName(molecule: Molecule): ScientificName {
  const text = triedOr(() => structureName(molecule), () => triedOr(() => readerOf(molecule).wholeName(), () => undefined));
  return text === undefined ? { text: compositionName(countAtoms(molecule.atoms), givingOf(molecule)), from: 'composition' } : { text, from: 'structure' };
}
