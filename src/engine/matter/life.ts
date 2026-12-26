/** @central The molecules that living things build step by step. Loose atoms that cool together have so many ways to join that they would hardly ever find these, so each is written down once, as a line of joined atoms, and offered whenever exactly its atoms are together. */
import recipes from '../../../assets/matter/life.json' with { type: 'json' };
import type { Arrangement } from './assembly.ts';
import { holdingOf } from './bonding.ts';
import { elementOf } from './elements.ts';
import { formulaText, identityOf } from './identity.ts';
import { type Bond, type Molecule } from './molecule.ts';
import { restingPairs } from './valence.ts';

const STEP = /[A-Z]|[()]|\d/g;
const LETTER = /[A-Z]/;

export function moleculeFromLine(line: string): Molecule {
  const atoms: string[] = [];
  const bonds: Bond[] = [];
  const branches: number[] = [];
  const openRings = new Map<string, number>();
  let last = -1;
  for (const [step] of line.matchAll(STEP)) {
    if (LETTER.test(step)) {
      atoms.push(step);
      if (last >= 0) bonds.push([last, atoms.length - 1, 1]);
      last = atoms.length - 1;
    } else if (step === '(') branches.push(last);
    else if (step === ')') last = branches.pop()!;
    else if (openRings.has(step)) {
      bonds.push([openRings.get(step)!, last, 1]);
      openRings.delete(step);
    } else openRings.set(step, last);
  }
  const held = atoms.map((_, atom) => bonds.filter(([from, to]) => from === atom || to === atom).length);
  held.forEach((count, atom) => {
    for (let free = restingPairs(elementOf(atoms[atom]!)) - count; free > 0; free--) bonds.push([atom, atoms.push('H') - 1, 1]);
  });
  return { atoms, bonds };
}

export const BUILT_BY_LIFE = recipes.map((recipe) => {
  const molecule = moleculeFromLine(recipe.joined);
  return { ...recipe, molecule, identity: identityOf(molecule) };
});

export const isBuiltByLife = (identity: string): boolean => BUILT_BY_LIFE.some((each) => each.identity === identity);

function seatedOn(atoms: readonly string[], { atoms: listed, bonds }: Molecule): Molecule {
  const free = atoms.map((symbol, seat) => ({ symbol, seat }));
  const seats = listed.map((wanted) => free.splice(free.findIndex(({ symbol }) => symbol === wanted), 1)[0]!.seat);
  return { atoms, bonds: bonds.map(([from, to, pairs]) => [seats[from]!, seats[to]!, pairs]) };
}

export function arrangementsOfLife(atoms: readonly string[]): readonly Arrangement[] {
  const formula = formulaText({ atoms, bonds: [] });
  return BUILT_BY_LIFE.filter(({ molecule }) => formulaText(molecule) === formula).map(({ molecule, identity }) => ({ molecule: seatedOn(atoms, molecule), identity, holds: holdingOf(molecule).total, parts: 1 }));
}
