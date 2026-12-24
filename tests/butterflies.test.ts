import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUTTERFLY_FLIGHT, BUTTERFLY_FRIGHT, BUTTERFLY_ORBIT, type ButterflyFlock, clearWay, SIGHT_RAYS } from '../src/engine/life/index.ts';
import { distanceBetween, dot, gapTo, normalize, sub, type Vec3 } from '../src/engine/math/index.ts';
import { BUTTERFLIES, BUTTERFLY_PAINT_NAMES, butterflyGardens, butterflyLight, gardenAt, PLANET, WORLD_SEED } from '../src/engine/world/index.ts';
import { creatureBeside, EMPTY_AIR, fly, GARDEN, heightOf, newFlock, PERCHES, places, spreadOf, STEP, visitor } from './support/butterfly-air.ts';

const WATCHED = { ...EMPTY_AIR, scares: [visitor] };

function scared(seconds: number): ButterflyFlock {
  const flock = newFlock();
  fly(flock, WATCHED, seconds);
  return flock;
}

test('butterflies glow at night, are gone by day and fade in between', () => {
  assert.equal(butterflyLight(0.5), 0);
  assert.equal(butterflyLight(-0.5), 1);
  const between = butterflyLight((BUTTERFLIES.showsBelowSun + BUTTERFLIES.fullBelowSun) / 2);
  assert.ok(between > 0 && between < 1);
});

test('some gardens hold a flock, not all, and the flocks come in every colour', () => {
  const gardens = butterflyGardens(WORLD_SEED);
  assert.ok(gardens.length > 20 && gardens.length < 60, `${gardens.length} gardens hold a flock`);
  assert.equal(new Set(gardens.map(({ paint }) => paint)).size, BUTTERFLY_PAINT_NAMES.length);
  assert.deepEqual(butterflyGardens(WORLD_SEED), gardens);
});

test('every butterfly sleeps low inside its garden and never on a pond', () => {
  assert.ok(PERCHES.length > BUTTERFLIES.each * 0.95, `only ${PERCHES.length} found a place`);
  PERCHES.forEach(({ at }) => {
    const height = heightOf(at);
    assert.ok(height > 0 && height < 0.6, `sleeps ${height.toFixed(2)} m up`);
    const { ground } = gardenAt(at.map((value) => (value / Math.hypot(...at)) * PLANET.radius) as unknown as Vec3, WORLD_SEED);
    assert.ok(ground !== 'pond' && ground !== 'outside', `sleeps on ${ground}`);
  });
});

test('a flock nobody disturbs never moves', () => {
  const flock = newFlock();
  const before = places(flock);
  fly(flock, EMPTY_AIR, 5);
  assert.ok(flock.isStill());
  assert.deepEqual(places(flock), before);
});

test('someone near scares the whole flock into the air, the nearest first', () => {
  const flock = newFlock();
  const leftAt = new Map<number, number>();
  let now = 0;
  fly(flock, WATCHED, 6, () => {
    now += STEP;
    PERCHES.forEach(({ at }, index) => {
      if (!leftAt.has(index) && distanceBetween(at, flock.placeOf(index)) > 0.01) leftAt.set(index, now);
    });
  });
  assert.equal(flock.mood(), 'roaming');
  assert.equal(leftAt.size, flock.count);
  const nearestFirst = PERCHES.map(({ at }, index) => ({ index, metres: distanceBetween(at, visitor) })).sort((a, b) => a.metres - b.metres);
  const mean = (some: typeof nearestFirst): number => some.reduce((sum, { index }) => sum + leftAt.get(index)!, 0) / some.length;
  assert.ok(mean(nearestFirst.slice(0, 60)) + 0.5 < mean(nearestFirst.slice(-60)));
});

test('someone who stays out of the garden disturbs nobody', () => {
  const flock = newFlock();
  const outside = PERCHES[0]!.at.map((value, axis) => value + GARDEN.up[axis]! * (BUTTERFLY_FRIGHT.scaredWithin + 30)) as unknown as Vec3;
  fly(flock, { ...EMPTY_AIR, scares: [outside] }, 3);
  assert.equal(flock.mood(), 'resting');
});

test('in the air they stay one flock, above the ground, and keep changing direction', () => {
  const flock = scared(8);
  let lowest = Infinity;
  let loosest = 0;
  const headings: Vec3[] = [];
  let before = flock.middle();
  let steps = 0;
  fly(flock, WATCHED, 20, () => {
    steps += 1;
    if (steps % 30 !== 0) return;
    lowest = Math.min(lowest, ...places(flock).map(heightOf));
    loosest = Math.max(loosest, spreadOf(flock));
    headings.push(normalize(sub(flock.middle(), before)));
    before = flock.middle();
  });
  assert.ok(lowest > 0, `one flew ${(-lowest).toFixed(2)} m under the ground`);
  assert.ok(loosest < 14, `the flock came apart to ${loosest.toFixed(1)} m`);
  const turns = headings.slice(1).filter((heading, index) => dot(heading, headings[index]!) < Math.cos(Math.PI / 6)).length;
  assert.ok(turns >= 8, `turned only ${turns} times in 20 s`);
});

test('nobody flies faster than the fastest or jumps', () => {
  const flock = scared(4);
  let before = places(flock);
  fly(flock, WATCHED, 6, () => {
    const now = places(flock);
    now.forEach((at, index) => assert.ok(distanceBetween(at, before[index]!) < BUTTERFLY_FLIGHT.fastest * STEP * 1.01));
    before = now;
  });
});

test('left alone, the flock goes home and every butterfly settles on its own perch', () => {
  const flock = scared(5);
  fly(flock, EMPTY_AIR, 60);
  assert.equal(flock.mood(), 'resting');
  PERCHES.forEach(({ at }, index) => assert.ok(distanceBetween(at, flock.placeOf(index)) < 1e-9));
  assert.ok(flock.isStill());
});

test('a flock in the air is drawn to a large creature and surrounds its whole body as it walks', () => {
  const flock = scared(4);
  const drift: Vec3 = GARDEN.site.north.map((value) => value * 5) as unknown as Vec3;
  let seconds = 0;
  const hostNow = () => {
    const host = creatureBeside(90, drift);
    const moved = (at: Vec3): Vec3 => at.map((value, axis) => value + drift[axis]! * seconds) as unknown as Vec3;
    return { ...host, limbs: host.limbs.map((limb) => ({ ...limb, from: moved(limb.from), to: moved(limb.to) })) };
  };
  for (; seconds < 24; seconds += STEP) flock.step({ ...WATCHED, hosts: [hostNow()] }, STEP);
  assert.equal(flock.mood(), 'circling');
  const { limbs } = hostNow();
  const gaps = places(flock).map((at) => limbs.map(({ from, to, fromRadius }) => gapTo({ from, to, radius: fromRadius }, at)));
  const nearest = gaps.map((each) => Math.min(...each));
  const inside = nearest.filter((gap) => gap < -0.3).length;
  assert.equal(inside, 0, `${inside} fly through the creature`);
  assert.ok(nearest.filter((gap) => gap < BUTTERFLY_ORBIT.clearance[1] + 3).length > flock.count * 0.95, 'some were left behind');
  limbs.forEach((_, limb) => assert.ok(gaps.filter((each) => each[limb] === Math.min(...each)).length > flock.count * 0.04, `limb ${limb} is bare`));
});

test('when the creature is gone the flock goes home', () => {
  const flock = scared(3);
  fly(flock, { ...EMPTY_AIR, hosts: [creatureBeside(70)] }, 10);
  assert.equal(flock.mood(), 'circling');
  fly(flock, EMPTY_AIR, 60);
  assert.equal(flock.mood(), 'resting');
});

test('the same seed always flies the same flight', () => {
  assert.deepEqual(places(scared(6)), places(scared(6)));
});

test('a closed way is left by the narrowest open ray', () => {
  const ahead: Vec3 = [0, 0, 1];
  assert.equal(clearWay(ahead, () => true), undefined);
  const wallHalfAngle = Math.cos(0.6);
  const way = clearWay(ahead, (each) => dot(each, ahead) < wallHalfAngle)!;
  const angle = Math.acos(dot(way, ahead));
  assert.ok(angle > 0.6 && angle < 0.85, `turned ${angle.toFixed(2)} rad`);
  const narrowing = SIGHT_RAYS.map(([, , along]) => along);
  assert.deepEqual(narrowing, [...narrowing].sort((a, b) => b - a));
});

test('a tree in the way is flown round, not through', () => {
  const flock = scared(1);
  const trunk = { from: GARDEN.site.centre, to: GARDEN.site.centre.map((value, axis) => value + GARDEN.up[axis]! * 30) as unknown as Vec3, fromRadius: 1.2, toRadius: 1.2 };
  const capsule = { ...trunk, radius: 1.2 };
  let through = 0;
  let looked = 0;
  fly(flock, { ...WATCHED, rooms: [trunk] }, 15, () => {
    looked += flock.count;
    through += places(flock).filter((at) => gapTo(capsule, at) < -0.1).length;
  });
  assert.ok(through / looked < 0.002, `${((100 * through) / looked).toFixed(2)}% of the time inside the trunk`);
});
