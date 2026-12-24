/** @central The ship's hold: how many atoms of each element the great ship has taken in. `take` is the one door through which the asteroids hand over what they were made of, so another keeper of atoms can stand behind it. `written` puts a count into words. */
import { addedAtoms, type Atoms, ELEMENTS, type ElementSymbol, type FarRockKind } from '../engine/world/index.ts';

export interface AtomHold {
  readonly take: (atoms: Atoms) => void;
  readonly atoms: () => Atoms;
}

export function createAtomHold(): AtomHold {
  let held: Atoms = {};
  return {
    take: (atoms) => {
      held = addedAtoms(held, atoms);
    },
    atoms: () => held,
  };
}

export const ROCK_NAMES: Readonly<Record<FarRockKind, string>> = { ice: 'Ice', stone: 'Stone', iron: 'Iron' };
const RAISED = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'] as const;

export function written(count: number): string {
  if (count < 1000) return Math.round(count).toString();
  const [digits, power] = count.toExponential(1).split('e+') as [string, string];
  return `${digits} x 10${[...power].map((digit) => RAISED[Number(digit)]).join('')}`;
}

export function mostOf(atoms: Atoms, shown: number): string {
  const sorted = (Object.entries(atoms) as [ElementSymbol, number][]).sort(([, one], [, other]) => other - one);
  const named = sorted.slice(0, shown).map(([symbol, count]) => `${ELEMENTS[symbol].name} ${written(count)}`);
  return [...named, ...(sorted.length > shown ? [`and ${sorted.length - shown} more`] : [])].join('   ');
}
