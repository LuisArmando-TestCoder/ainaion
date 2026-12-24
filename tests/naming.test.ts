/** @central Every molecule gets the name chemists would give it. The expected names here were turned back into structures by OPSIN, an independent program, or are plain compositions. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { type Bond, countAtoms, type Molecule, scientificName } from '../src/engine/matter/index.ts';

interface Expected {
  readonly known: string;
  readonly name: string;
  readonly from: string;
  readonly atoms: string;
  readonly bonds: string;
}

const EXPECTED = JSON.parse(readFileSync('tests/named-molecules.json', 'utf8')) as readonly Expected[];
const moleculeOf = ({ atoms, bonds }: Expected): Molecule => ({ atoms: atoms.split(' '), bonds: bonds.split(' ').filter(Boolean).map((bond) => bond.split('-').map(Number) as unknown as Bond) });

function turnedAround({ atoms, bonds }: Molecule): Molecule {
  const last = atoms.length - 1;
  return { atoms: [...atoms].reverse(), bonds: bonds.map(([from, to, pairs]): Bond => [last - to, last - from, pairs]).reverse() };
}

for (const expected of EXPECTED) {
  test(`${expected.known} is ${expected.name}, whichever atom is counted first`, () => {
    const molecule = moleculeOf(expected);
    assert.deepEqual(scientificName(molecule), { text: expected.name, from: expected.from });
    assert.deepEqual(scientificName(turnedAround(molecule)), { text: expected.name, from: expected.from });
  });
}

test('a heap no rule reaches is named by what is inside it', () => {
  const heap: Molecule = { atoms: ['Fe', 'Fe', 'Au', 'P'], bonds: [[0, 1, 1], [1, 2, 1], [2, 3, 1]] };
  assert.deepEqual(scientificName(heap), { text: 'gold diiron phosphide', from: 'composition' });
  assert.deepEqual(countAtoms(heap.atoms), { Fe: 2, Au: 1, P: 1 });
});
