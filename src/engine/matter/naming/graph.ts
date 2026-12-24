/** @central The molecule as a namer sees it: heavy atoms with their hydrogens counted, their rings found, and every atom checked to hold the usual number of pairs. */
import { chargesOf } from '../bonding.ts';
import { elementOf } from '../elements.ts';
import { type Molecule, neighboursOf } from '../molecule.ts';
import { CannotName } from './words.ts';

export interface Link {
  readonly to: number;
  readonly pairs: number;
}

export interface Graph {
  readonly symbols: readonly string[];
  readonly hydrogens: readonly number[];
  readonly links: readonly (readonly Link[])[];
  readonly charges: readonly number[];
  readonly isUnusual: readonly boolean[];
  readonly open: number | undefined;
  readonly ringOf: readonly number[];
  readonly rings: readonly (readonly number[])[];
  readonly isRingBond: (from: number, to: number) => boolean;
}

const USUAL: Readonly<Record<string, number>> = { C: 4, N: 3, O: 2, F: 1, Cl: 1, Br: 1, I: 1, S: 2, Se: 2, Te: 2, P: 3, As: 3, Sb: 3, Bi: 3, Si: 4, Ge: 4, Sn: 4, Pb: 4, B: 3, Al: 3, Ga: 3, In: 3, Tl: 3 };

const OPENABLE = ['C', 'N'];
const EXTENDED: Readonly<Record<string, readonly number[]>> = { S: [4, 6], P: [5], As: [5], Cl: [2, 3, 4, 5, 7], Br: [2, 3, 4, 5, 7], I: [2, 3, 4, 5, 7] };

export const pairsBetween = (graph: Graph, from: number, to: number): number => graph.links[from]!.find((link) => link.to === to)?.pairs ?? 0;

function bridgesOf(links: readonly (readonly Link[])[]): Set<string> {
  const bridges = new Set<string>();
  const seenAt = links.map(() => -1);
  const lowest = links.map(() => 0);
  let clock = 0;
  const visit = (atom: number, from: number): void => {
    seenAt[atom] = lowest[atom] = clock++;
    for (const { to } of links[atom]!) {
      if (to === from) continue;
      if (seenAt[to]! >= 0) lowest[atom] = Math.min(lowest[atom]!, seenAt[to]!);
      else {
        visit(to, atom);
        lowest[atom] = Math.min(lowest[atom]!, lowest[to]!);
        if (lowest[to]! > seenAt[atom]!) bridges.add(`${atom}-${to}`).add(`${to}-${atom}`);
      }
    }
  };
  links.forEach((_, atom) => {
    if (seenAt[atom] === -1) visit(atom, -1);
  });
  return bridges;
}

export function graphOf(molecule: Molecule): Graph {
  const heavy = molecule.atoms.flatMap((symbol, atom) => (symbol === 'H' ? [] : [atom]));
  const placeOf = new Map(heavy.map((atom, place) => [atom, place]));
  const hydrogens = heavy.map(() => 0);
  const links: Link[][] = heavy.map(() => []);
  const held = molecule.atoms.map(() => 0);
  for (const [from, to, pairs] of molecule.bonds) {
    held[from]! += pairs;
    held[to]! += pairs;
    const [a, b] = [placeOf.get(from), placeOf.get(to)];
    if (a === undefined && b === undefined) throw new CannotName('Two hydrogens.');
    if (a !== undefined && b !== undefined) {
      links[a]!.push({ to: b, pairs });
      links[b]!.push({ to: a, pairs });
    } else hydrogens[(a ?? b)!]!++;
  }
  const charges = chargesOf(molecule.atoms.map(elementOf), held, neighboursOf(molecule));
  if (!charges || !heavy.length) throw new CannotName('No charges that add up.');
  const isUnusual = heavy.map((atom) => EXTENDED[molecule.atoms[atom]!]?.includes(held[atom]!) ?? false);
  const opened = heavy.flatMap((atom, place) => (OPENABLE.includes(molecule.atoms[atom]!) && charges[atom] === 0 && held[atom] === USUAL[molecule.atoms[atom]!]! - 1 ? [place] : []));
  const open = opened.length === 1 ? opened[0] : undefined;
  const isGiven = (place: number): boolean => molecule.atoms[heavy[place]!] === 'O' && !hydrogens[place] && links[place]!.length === 1 && isUnusual[links[place]![0]!.to]!;
  heavy.forEach((atom, place) => {
    const usual = USUAL[molecule.atoms[atom]!];
    if (!isUnusual[place] && place !== open && !isGiven(place) && (usual === undefined || held[atom] !== usual + charges[atom]!)) throw new CannotName(`${molecule.atoms[atom]} holds an unusual number of pairs.`);
  });
  const bridges = bridgesOf(links);
  const isRingBond = (from: number, to: number): boolean => !bridges.has(`${from}-${to}`);
  const ringOf = heavy.map(() => -1);
  const rings: number[][] = [];
  heavy.forEach((_, start) => {
    if (ringOf[start] !== -1 || !links[start]!.some(({ to }) => isRingBond(start, to))) return;
    const ring = [start];
    ringOf[start] = rings.length;
    for (const atom of ring) {
      for (const { to } of links[atom]!) {
        if (ringOf[to] !== -1 || !isRingBond(atom, to)) continue;
        ringOf[to] = rings.length;
        ring.push(to);
      }
    }
    rings.push(ring);
  });
  return { symbols: heavy.map((atom) => molecule.atoms[atom]!), hydrogens, links, charges: heavy.map((atom) => charges[atom]!), isUnusual, open, ringOf, rings, isRingBond };
}
