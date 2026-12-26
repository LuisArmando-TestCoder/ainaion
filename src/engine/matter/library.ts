/** @central The well-known molecules, written down as lines of joined atoms and found by their formula. Loose atoms that cool together have so many ways to join that they seldom find one of these, so each is offered whenever exactly its atoms are together. The famous ones come first. scripts/matter/pack-library.ts writes the list. */
import library from '../../../assets/matter/library.json' with { type: 'json' };
import type { Arrangement } from './assembly.ts';
import { holdingOf } from './bonding.ts';
import { formulaText, identityOf } from './identity.ts';
import type { Bond, Molecule } from './molecule.ts';

type Shelf = ReadonlyMap<string, readonly string[]>;
type ShelfName = keyof typeof library;
const opened = new Map<ShelfName, Shelf>();

function shelfOf(name: ShelfName): Shelf {
  const shelf = opened.get(name) ?? new Map(library[name].split('\n').map((row) => row.split(' ')).map(([formula, ...lines]) => [formula!, lines]));
  opened.set(name, shelf);
  return shelf;
}

const STEP = /\[(?<symbol>[A-Z][a-z]?)(?<hydrogens>H\d*)?[+-]?\d*\]|(?<pairs>[-=#])|(?<branch>[()])|(?<ring>%\d\d|\d)/g;
const PAIRS: Readonly<Record<string, number>> = { '-': 1, '=': 2, '#': 3 };

export function moleculeFromLine(line: string): Molecule {
  const atoms: string[] = [];
  const hydrogensOn: number[] = [];
  const bonds: Bond[] = [];
  const branches: number[] = [];
  const openRings = new Map<string, { readonly atom: number; readonly pairs: number }>();
  let last = -1;
  let pairs = 1;
  const read = { symbol: '', hydrogens: '' };
  const addAtom = (): void => {
    atoms.push(read.symbol);
    hydrogensOn.push(read.hydrogens ? Number(read.hydrogens.slice(1) || 1) : 0);
    if (last >= 0) bonds.push([last, atoms.length - 1, pairs]);
    last = atoms.length - 1;
  };
  const turnRing = (ring: string): void => {
    const open = openRings.get(ring);
    if (open) bonds.push([open.atom, last, Math.max(open.pairs, pairs)]);
    if (open) openRings.delete(ring);
    else openRings.set(ring, { atom: last, pairs });
  };
  for (const { groups } of line.matchAll(STEP)) {
    const { symbol, hydrogens = '', pairs: sign, branch, ring } = groups!;
    if (symbol) {
      Object.assign(read, { symbol, hydrogens });
      addAtom();
    }
    if (ring) turnRing(ring);
    if (branch === '(') branches.push(last);
    if (branch === ')') last = branches.pop()!;
    pairs = sign ? PAIRS[sign]! : 1;
  }
  if (openRings.size) throw new Error(`A ring never closes in ${line}`);
  hydrogensOn.forEach((count, atom) => {
    for (let each = 0; each < count; each++) bonds.push([atom, atoms.push('H') - 1, 1]);
  });
  return { atoms, bonds };
}

export const writtenLines = (): readonly string[] => (['famous', 'others'] as const).flatMap((name) => [...shelfOf(name).values()].flat());

function seatedOn(atoms: readonly string[], { atoms: listed, bonds }: Molecule): Molecule {
  const free = atoms.map((symbol, seat) => ({ symbol, seat }));
  const seats = listed.map((wanted) => free.splice(free.findIndex(({ symbol }) => symbol === wanted), 1)[0]!.seat);
  return { atoms, bonds: bonds.map(([from, to, pairs]) => [seats[from]!, seats[to]!, pairs]) };
}

export interface Written {
  readonly famous: readonly Arrangement[];
  readonly others: readonly Arrangement[];
}

export function writtenFor(atoms: readonly string[]): Written {
  const formula = formulaText({ atoms, bonds: [] });
  const arranged = (name: ShelfName): readonly Arrangement[] =>
    (shelfOf(name).get(formula) ?? []).map((line) => {
      const molecule = seatedOn(atoms, moleculeFromLine(line));
      return { molecule, identity: identityOf(molecule), holds: holdingOf(molecule).total, parts: 1 };
    });
  return { famous: arranged('famous'), others: arranged('others') };
}

const without = (some: readonly Arrangement[], taken: readonly Arrangement[]): readonly Arrangement[] => some.filter(({ identity }) => !taken.some((each) => each.identity === identity));

export function rankedTogether({ famous, others }: Written, found: readonly Arrangement[]): readonly Arrangement[] {
  const isBestWritten = others.some(({ identity }) => identity === found[0]?.identity);
  const [first, second] = isBestWritten ? [found, others] : [others, found];
  const known = [...famous, ...without(first, famous)];
  return [...known, ...without(second, known)];
}
