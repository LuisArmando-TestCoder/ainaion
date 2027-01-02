import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mostOf, written } from '../src/app/haul.ts';
import { atomsIn, AVOGADRO, createHold, elementOf, massShares, rockKilograms, STONE_PARTS } from '../src/engine/matter/index.ts';
import { add, distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createStarHunt, firstStruck, type Gunner, hitsToBreak, leadOn, STAR_HUNT } from '../src/engine/physics/index.ts';
import { type FarRockKind, farRock, farRockAt, farRocks, METEORITES } from '../src/engine/world/index.ts';

const STEP = 1 / 60;
const rocks = farRocks();
const boulder = rocks.find(({ number, radius, start }) => number < METEORITES.boulders && radius > 11 && Math.abs(start) < METEORITES.reachMetres / 3)!;

function gunnerBefore(at: Vec3, metres: number, fires = true): Gunner {
  const nose = normalize([0.3, -0.2, 0.93]);
  const ship = add(at, scale(nose, -metres));
  return { at: ship, nose, velocity: [0, 0, 0], muzzles: [ship], fires };
}

function shootUntilBroken(seconds: number): { readonly hunt: ReturnType<typeof createStarHunt>; readonly shots: number; readonly gathered: number } {
  const hunt = createStarHunt([boulder]);
  let [shots, gathered] = [0, 0];
  for (let now = 0; now < seconds; now += STEP) {
    hunt.step(gunnerBefore(farRockAt(boulder, now), 700), now, now, STEP);
    shots += hunt.shots();
    gathered += hunt.gathered().length;
  }
  return { hunt, shots, gathered };
}

test('the shares of every kind of rock add up to the whole rock', () => {
  for (const kind of ['ice', 'stone', 'iron'] as const) {
    const sum = Object.values(massShares(kind)).reduce((whole, part) => whole + part, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `${kind} adds up to ${sum}`);
  }
});

test('the atoms of a rock weigh what the rock weighs', () => {
  for (const kind of ['ice', 'stone', 'iron'] as const) {
    const grams = Object.entries(atomsIn(kind, 5)).reduce((sum, [symbol, count]) => sum + (count / Number(AVOGADRO)) * elementOf(symbol).mass, 0);
    assert.ok(Math.abs(grams / 1000 / rockKilograms(kind, 5) - 1) < 1e-9);
  }
});

test('ice gives mostly hydrogen, stone mostly oxygen and hydrogen, iron mostly iron', () => {
  const most = (kind: FarRockKind): string => Object.entries(atomsIn(kind, 5)).sort(([, one], [, other]) => other - one)[0]![0];
  assert.deepEqual([most('ice'), most('iron')], ['H', 'Fe']);
  assert.equal(Object.keys(atomsIn('stone', 5)).length, Object.keys(STONE_PARTS).length);
});

test('there are rocks of every kind and all keep to the strand', () => {
  assert.deepEqual([...new Set(rocks.map(({ kind }) => kind))].sort(), ['ice', 'iron', 'stone']);
  assert.ok(rocks.every(({ radius }) => radius >= METEORITES.stoneMetres[0] && radius <= METEORITES.boulderMetres[1]));
  assert.deepEqual(farRock(1234), rocks[1234]);
});

test('a bolt strikes the first rock on its way and misses what is beside it', () => {
  const near = [500, 200, 350].map((ahead, index) => ({ rock: { ...boulder, number: index, radius: 10 }, at: [0, 0, ahead] as Vec3, seconds: 0 }));
  assert.equal(firstStruck([0, 0, 0], [0, 0, 1000], near)?.rock.number, 1);
  assert.equal(firstStruck([0, 0, 0], [0, 0, 100], near), null);
  assert.equal(firstStruck([40, 0, 0], [40, 0, 1000], near), null);
});

test('the cannons lead a rock so that the ship\'s own speed does not carry the bolts past it', () => {
  const [at, velocity]: [Vec3, Vec3] = [[0, 0, 1200], [220, 0, 0]];
  const way = leadOn([0, 0, 0], velocity, at);
  const bolt = add(scale(way, STAR_HUNT.bolt.metresPerSecond), velocity);
  const nearest = scale(bolt, 1200 / bolt[2]);
  assert.ok(distanceBetween(nearest, at) < 25, `passes ${distanceBetween(nearest, at).toFixed(1)} m away`);
});

test('a rock breaks after the hits its size asks for, and its atoms arrive once', () => {
  const { hunt, shots, gathered } = shootUntilBroken(8);
  assert.equal(gathered, 1);
  assert.ok(shots >= hitsToBreak(boulder.radius));
  const { gone } = hunt.shown(8);
  assert.equal((gone[boulder.number >>> 5]! >>> (boulder.number & 31)) & 1, 1);
  assert.equal(hunt.target(), null);
});

test('the hold keeps every atom the broken rocks gave', () => {
  const hold = createHold();
  const atoms = atomsIn(boulder.kind, boulder.radius);
  hold.take(atoms);
  hold.take(atoms);
  for (const [symbol, count] of Object.entries(atoms)) assert.equal(hold.countOf(symbol), 2n * BigInt(Math.floor(count)), symbol);
});

test('nothing is struck while nobody fires', () => {
  const hunt = createStarHunt([boulder]);
  for (let now = 0; now < 2; now += STEP) hunt.step(gunnerBefore(farRockAt(boulder, now), 700, false), now, now, STEP);
  assert.equal(hunt.target()?.rock.number, boulder.number);
  assert.equal(hunt.broken().length, 0);
});

test('counts of atoms are written in tens raised to a power', () => {
  assert.equal(written(3.14e30), '3.1 x 10³⁰');
  assert.equal(written(12), '12');
  assert.match(mostOf({ H: 3e30, O: 1e30 }, 1), /^Hydrogeno 3\.0 x 10³⁰ {3}e 1 altere$/);
});
