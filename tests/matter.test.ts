/** @central Atoms settle into the molecules nature makes, with nature's angles, and the hold never loses one of them. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  angleBetween, assemble, atomsMined, ASTEROID_KINDS, ASTEROIDS, createHold, createRecord, createShape, digitGroups, elementOf, ELEMENTS, FLAME_CELSIUS, gramsOf,
  groupsOfThree, holdingOf, identityOf, type Molecule, neighboursOf, readLoad, ROOM_CELSIUS, scientific, settledShape, splitMolecules, writeLoad,
} from '../src/engine/matter/index.ts';

const record = createRecord(readFileSync('assets/matter/names.txt', 'utf8'));
const listAtoms = (formula: string): string[] => [...formula.matchAll(/([A-Z][a-z]?)(\d*)/g)].flatMap(([, symbol, count]) => Array.from({ length: Number(count || 1) }, () => symbol!));
const bestOf = (formula: string, staysWhole = true, celsius = ROOM_CELSIUS): Molecule => assemble(listAtoms(formula), { staysWhole, celsius })[0]!.molecule;
const NAMES = { H2O: 'water', CO2: 'carbon dioxide', CH4: 'methane', NH3: 'ammonia', C6H6: 'benzene', C2H6O: 'ethanol', H2SO4: 'sulfuric acid', NaCl: 'sodium chloride' } as const;
const ANGLES = [['H2O', 104.5], ['NH3', 106.7], ['CH4', 109.5], ['CO2', 180], ['BF3', 120], ['SO2', 119]] as const;
const LIVE_STEPS = 400;
const COOLING_STEPS = 110;

for (const [formula, name] of Object.entries(NAMES)) {
  test(`loose atoms of ${formula} settle into ${name}`, () => assert.equal(record.find(identityOf(bestOf(formula)))?.name, name));
}

for (const [formula, measured] of ANGLES) {
  test(`${formula} bends within five degrees of the measured angle`, () => {
    const molecule = bestOf(formula);
    const near = neighboursOf(molecule);
    const middle = near.findIndex((each) => each.length > 1);
    assert.ok(Math.abs(angleBetween(settledShape(molecule), near[middle]![0]!, middle, near[middle]![1]!) - measured) < 5);
  });
}

test('xenon tetrafluoride is a flat square', () => {
  const molecule = bestOf('XeF4');
  const places = settledShape(molecule);
  const near = neighboursOf(molecule);
  const middle = near.findIndex((each) => each.length === 4);
  const facing = near[middle]!.flatMap((from, index) => near[middle]!.slice(index + 1).map((to) => angleBetween(places, from, middle, to)));
  assert.equal(facing.filter((angle) => angle > 170).length, 2);
});

test('a ring opens without a tangle in the jar, whatever the shake', () => {
  const molecule = bestOf('C6H6');
  const near = neighboursOf(molecule);
  for (let seed = 1; seed <= 6; seed++) {
    const shape = createShape(molecule, seed);
    for (let step = 0; step < LIVE_STEPS; step++) shape.step(step < COOLING_STEPS ? 0.3 * (1 - step / COOLING_STEPS) : 0);
    const tightest = Math.min(...near.flatMap((others, middle) => others.flatMap((from, index) => others.slice(index + 1).map((to) => angleBetween(shape.places, from, middle, to)))));
    assert.ok(tightest > 110, `seed ${seed} left an angle of ${tightest}`);
  }
});

test('in a flame, methane and oxygen become water and carbon dioxide, and give heat', () => {
  const burnt = bestOf('CH4O4', false, FLAME_CELSIUS);
  assert.deepEqual(splitMolecules(burnt).map((part) => record.find(identityOf(part))?.name).sort(), ['carbon dioxide', 'water', 'water']);
  assert.ok(holdingOf(burnt).total > holdingOf(bestOf('CH4')).total + 2 * holdingOf(bestOf('O2')).total + 700);
});

test('the fingerprint does not care how atoms are numbered, and tells isomers apart', () => {
  const ethanol = bestOf('C2H6O');
  const last = ethanol.atoms.length - 1;
  const turned: Molecule = { atoms: [...ethanol.atoms].reverse(), bonds: ethanol.bonds.map(([from, to, pairs]) => [last - from, last - to, pairs]) };
  const ether: Molecule = { atoms: listAtoms('C2OH6'), bonds: [[0, 2, 1], [1, 2, 1], [0, 3, 1], [0, 4, 1], [0, 5, 1], [1, 6, 1], [1, 7, 1], [1, 8, 1]] };
  assert.equal(identityOf(turned), identityOf(ethanol));
  assert.notEqual(identityOf(ether), identityOf(ethanol));
});

test('a count reads the same as digits, groups of three and a power of ten', () => {
  assert.deepEqual([1_000n, 2_000_000n, 1_000_000_000n].map(groupsOfThree), [1, 2, 3]);
  assert.deepEqual(digitGroups(2_005_000n).map(({ digits, prefix }) => [digits, prefix]), [['2', 'mega'], ['005', 'kilo'], ['000', '']]);
  assert.equal(scientific(602_214_076n * 10n ** 15n).power, 23);
});

test('a mole of an element weighs its atomic mass in grams', () => {
  assert.ok(Math.abs(gramsOf(602214076000000000000000n, elementOf('Fe').mass) - 55.845) < 1e-3);
  assert.equal(ELEMENTS.length, 118);
});

test('the hold takes from the ship, spends all or nothing, and survives being saved', () => {
  const hold = createHold();
  let changes = 0;
  hold.watch(() => changes++);
  hold.take({ Fe: 1.2e27, O: 10.9 });
  hold.take({ O: 1 });
  assert.equal(hold.countOf('O'), 11n);
  assert.equal(hold.spend({ O: 5n, Fe: 10n ** 40n }), false);
  assert.equal(hold.countOf('O'), 11n);
  assert.equal(hold.spend({ O: 11n }), true);
  assert.equal(changes, 3);
  assert.deepEqual(readLoad(writeLoad(hold.contents())), hold.contents());
  assert.throws(() => hold.take({ Unobtainium: 1 }));
});

test('what an asteroid gives weighs no more than the asteroid', () => {
  for (const kind of ASTEROID_KINDS) {
    const grams = Object.entries(atomsMined(kind, 1000)).reduce((sum, [symbol, count]) => sum + gramsOf(count, elementOf(symbol).mass), 0);
    assert.ok(grams > 9e5 && grams <= 1.0001e6, `${kind} gave ${grams} g of ${Object.keys(ASTEROIDS[kind]).length} elements`);
  }
});
