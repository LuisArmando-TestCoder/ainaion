/** @central The fingerprint of a molecule: the same atoms joined in the same way always give the same text, in whatever order they are listed. Saved molecules and known names are both found by it. */
import { countAtoms, formulaParts, type Molecule, neighboursOf } from './molecule.ts';
import { elementOf } from './elements.ts';

function mix(values: readonly number[]): number {
  let high = 0xdeadbeef;
  let low = 0x41c6ce57;
  for (const value of values) {
    high = Math.imul(high ^ value, 2654435761);
    low = Math.imul(low ^ value ^ (value / 4294967296), 1597334677);
    high = (high << 13) | (high >>> 19);
  }
  high = Math.imul(high ^ (high >>> 16), 2246822507) ^ Math.imul(low ^ (low >>> 13), 3266489909);
  low = Math.imul(low ^ (low >>> 16), 2246822507) ^ Math.imul(high ^ (high >>> 13), 3266489909);
  return 4294967296 * (2097151 & low) + (high >>> 0);
}

const ascending = (a: number, b: number): number => a - b;

export function formulaText(molecule: Molecule): string {
  return formulaParts(countAtoms(molecule.atoms)).map(([symbol, count]) => (count > 1 ? `${symbol}${count}` : symbol)).join('');
}

export function identityOf(molecule: Molecule): string {
  const neighbours = neighboursOf(molecule);
  let marks = molecule.atoms.map((symbol) => elementOf(symbol).number);
  for (let round = 0; round < Math.min(molecule.atoms.length, 12); round++) {
    marks = marks.map((mark, atom) => mix([mark, ...neighbours[atom]!.map((other) => marks[other]!).sort(ascending)]));
  }
  return `${formulaText(molecule)}-${mix(marks.sort(ascending)).toString(36)}`;
}
