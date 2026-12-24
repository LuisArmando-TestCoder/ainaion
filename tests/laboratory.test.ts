/** @central The laboratory bench: making a molecule moves atoms and never creates or loses any, and a made molecule can be used again. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BENCH, type Bench, createBench } from '../src/app/laboratory/bench.ts';
import { createChemistry, here } from '../src/app/laboratory/chemistry.ts';
import { createCatalogue, titled } from '../src/app/laboratory/catalogue.ts';
import { openLocker } from '../src/app/laboratory/locker.ts';
import { LABORATORY, PAGES } from '../src/app/laboratory/page.ts';
import { createHold, createRecord, ELEMENTS, identityOf } from '../src/engine/matter/index.ts';

const record = createRecord(readFileSync('assets/matter/names.txt', 'utf8'));
const FRAME = 1 / 60;
const MOST_STEPS = 4000;

const settle = (bench: Bench): void => {
  for (let step = 0; step < MOST_STEPS && !bench.picture().reading?.isComplete; step++) bench.step(FRAME);
  assert.ok(bench.picture().reading?.isComplete, 'the atoms never came to rest');
};

function openBench() {
  const hold = createHold({ H: 10n ** 9n, O: 10n ** 9n, C: 10n ** 9n });
  const catalogue = createCatalogue(record);
  return { hold, catalogue, bench: createBench(hold, catalogue, createChemistry(here)) };
}

test('making water spends its atoms, shelves it, and lets it be poured back', () => {
  const { hold, catalogue, bench } = openBench();
  bench.fill({ H: 2, O: 1 });
  settle(bench);
  const water = identityOf(bench.picture().molecule);
  bench.make();
  assert.deepEqual([hold.countOf('H'), hold.countOf('O'), hold.countOf(water)], [998_000_000n, 999_000_000n, 1_000_000n]);
  assert.equal(catalogue.entryOf(water)?.molecule.atoms.length, 3);
  bench.fill({ [water]: 1, C: 1 });
  assert.equal(bench.atoms().length, 4);
});

test('a molecule that comes back to an emptied or changed bench is ignored', () => {
  const { bench } = openBench();
  bench.fill({ H: 2, O: 1 });
  bench.fill({ C: 1, H: 4 });
  settle(bench);
  assert.equal(bench.picture().molecule.atoms.length, 5);
  bench.empty();
  assert.deepEqual(bench.picture().products, []);
  assert.equal(bench.canMake(), false);
});

test('a page without a thread of its own still gets its answers in small slices', async () => {
  const chemistry = createChemistry(here);
  const water = await chemistry.join(['H', 'H', 'O']);
  assert.equal(water.places.length, 3);
  assert.equal((await chemistry.study(water.molecule)).identity, water.identity);
});

test('the bench gives nothing when the hold is short', () => {
  const { hold, bench } = openBench();
  bench.fill({ H: 2, O: 1 });
  bench.setPower(12);
  settle(bench);
  assert.equal(bench.canMake(), false);
  assert.deepEqual(bench.make(), []);
  assert.equal(hold.countOf('H'), 10n ** 9n);
});

test('a full bench refuses one more atom', () => {
  const { bench } = openBench();
  bench.fill({ H: BENCH.mostAtoms });
  assert.equal(bench.change('O', 1), false);
});

test('the shelf and the hold come back from the locker, and a locker that is refused is only empty', () => {
  const { hold, catalogue, bench } = openBench();
  bench.fill({ H: 2, O: 1 });
  settle(bench);
  bench.make();
  const kept = new Map<string, string>();
  const locker = openLocker('test', () => ({ getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, text: string) => void kept.set(key, text) }) as unknown as Storage);
  locker.write(hold, catalogue);
  assert.deepEqual(locker.read()?.load, hold.contents());
  assert.equal(locker.read()?.molecules.length, 1);
  const refused = openLocker('test', () => {
    throw new Error('Storage is blocked.');
  });
  refused.write(hold, catalogue);
  assert.equal(refused.read(), undefined);
});

test('every page can be reached and every element has a note', () => {
  for (const name of PAGES) assert.ok(LABORATORY.includes(`data-go="${name}"`) && LABORATORY.includes(`data-page="${name}"`));
  const noted = new Set(readFileSync('assets/matter/element-notes.txt', 'utf8').trim().split('\n').map((line) => line.split('|')[0]));
  assert.deepEqual(ELEMENTS.filter(({ symbol }) => !noted.has(symbol)), []);
});

test('a molecule nobody has on record is shelved under its scientific name', () => {
  const { catalogue, bench } = openBench();
  bench.fill({ C: 2, H: 6, O: 3 });
  settle(bench);
  const [made] = bench.make();
  const { known, title } = catalogue.entryOf(made!.identity)!;
  assert.equal(known, undefined);
  assert.equal(title, titled(made!.name.text));
  assert.equal(made!.name.from, 'structure');
});

test('a title starts its first word with a capital and leaves formulas and places alone', () => {
  const titles = ['2,4-dihydroxypentane', 'N-methylaniline', '1H-indole', 'tert-butylbenzene', 'iron(III) sulfide', 'H2O', 'NaCl'].map(titled);
  assert.deepEqual(titles, ['2,4-Dihydroxypentane', 'N-Methylaniline', '1H-Indole', 'tert-Butylbenzene', 'Iron(III) sulfide', 'H2O', 'NaCl']);
});
