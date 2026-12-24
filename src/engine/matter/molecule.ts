/** @central What a molecule is here: a list of atoms and the electron pairs they share. */
import { elementOf } from './elements.ts';

export type Bond = readonly [from: number, to: number, pairs: number];

export interface Molecule {
  readonly atoms: readonly string[];
  readonly bonds: readonly Bond[];
}

export type Counts = Readonly<Record<string, number>>;

export function countAtoms(atoms: readonly string[]): Counts {
  const counts: Record<string, number> = {};
  for (const symbol of atoms) counts[symbol] = (counts[symbol] ?? 0) + 1;
  return counts;
}

export function neighboursOf(molecule: Molecule): number[][] {
  const neighbours: number[][] = molecule.atoms.map(() => []);
  for (const [from, to] of molecule.bonds) {
    neighbours[from]!.push(to);
    neighbours[to]!.push(from);
  }
  return neighbours;
}

export function splitMolecules(molecule: Molecule): Molecule[] {
  const neighbours = neighboursOf(molecule);
  const partOf = molecule.atoms.map(() => -1);
  let parts = 0;
  molecule.atoms.forEach((_, start) => {
    if (partOf[start] !== -1) return;
    const reached = [start];
    partOf[start] = parts;
    for (const atom of reached) {
      for (const next of neighbours[atom]!) {
        if (partOf[next] !== -1) continue;
        partOf[next] = parts;
        reached.push(next);
      }
    }
    parts++;
  });
  return Array.from({ length: parts }, (_, part) => {
    const members = molecule.atoms.flatMap((_, atom) => (partOf[atom] === part ? [atom] : []));
    const placeOf = new Map(members.map((atom, place) => [atom, place]));
    return {
      atoms: members.map((atom) => molecule.atoms[atom]!),
      bonds: molecule.bonds.flatMap(([from, to, pairs]): Bond[] => (partOf[from] === part ? [[placeOf.get(from)!, placeOf.get(to)!, pairs]] : [])),
    };
  });
}

export function massOf(counts: Counts): number {
  return Object.entries(counts).reduce((sum, [symbol, count]) => sum + elementOf(symbol).mass * count, 0);
}

export function formulaParts(counts: Counts): readonly (readonly [symbol: string, count: number])[] {
  const hasCarbon = 'C' in counts;
  const rank = (symbol: string): number => {
    if (hasCarbon && symbol === 'C') return -2;
    if (hasCarbon && symbol === 'H') return -1;
    return elementOf(symbol).pull;
  };
  return Object.entries(counts).sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
}
