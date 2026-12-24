import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearWay, NIGHTWING_DRIFT, NIGHTWING_FLIGHT, NIGHTWING_FRIGHT, NIGHTWING_JOURNEY, type NightwingFlock, SIGHT_RAYS } from '../src/engine/life/index.ts';
import { add, blockOfRod, distanceBetween, dot, gapTo, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { GARDENS, gardenSites, NIGHTWINGS, nightwingLight, nightwingRounds, PLANET, WORLD_SEED } from '../src/engine/world/index.ts';
import { nightwingView } from '../src/app/nightwing-view.ts';
import { fly, groundRadius, heightOf, JOURNEY, newFlock, openAir, places, spreadOf, STEP } from './support/nightwing-air.ts';

const EVERY = 30;

function visited(flock: NightwingFlock, seconds: number, watch: () => void = () => {}): void {
  for (let step = 0; step < Math.round(seconds / STEP); step++) {
    flock.step({ ...openAir(), scares: [flock.placeOf(0)] }, STEP);
    watch();
  }
}

function scared(seconds: number): NightwingFlock {
  const flock = newFlock();
  visited(flock, seconds);
  return flock;
}

test('butterflies glow at night, are gone by day and fade in between', () => {
  assert.equal(nightwingLight(0.5), 0);
  assert.equal(nightwingLight(-0.5), 1);
  const between = nightwingLight((NIGHTWINGS.showsBelowSun + NIGHTWINGS.fullBelowSun) / 2);
  assert.ok(between > 0 && between < 1);
});

test('rounds lie all over the planet, always the same ones, and none stops at a garden', () => {
  const rounds = nightwingRounds(WORLD_SEED);
  assert.deepEqual(nightwingRounds(WORLD_SEED), rounds);
  const halves = [0, 1, 2].flatMap((axis) => [-1, 1].map((side) => rounds.filter(({ stops }) => stops[0]![axis]! * side > 0).length / rounds.length));
  halves.forEach((share) => assert.ok(share > 0.35, `one half of the planet holds only ${(share * 100).toFixed(0)}% of them`));
  const gardens = gardenSites(WORLD_SEED).map(({ centre }) => scale(normalize(centre), PLANET.radius));
  const nearest = Math.min(...rounds.flatMap(({ stops }) => stops.flatMap((stop) => gardens.map((garden) => distanceBetween(stop, garden)))));
  assert.ok(nearest > GARDENS.radius, `a flock stops ${nearest.toFixed(1)} m from the middle of a garden`);
});

test('an undisturbed flock drifts loosely in the open air, slowly, above the ground, and never stands still', () => {
  const flock = newFlock();
  const air = openAir();
  let before = places(flock);
  let steps = 0;
  fly(flock, air, 60, () => {
    steps += 1;
    if (steps % EVERY !== 0) return;
    const now = places(flock);
    const paces = now.map((at, index) => distanceBetween(at, before[index]!) / (EVERY * STEP));
    before = now;
    if (steps < 4 * EVERY) return;
    assert.ok(Math.max(...paces) < NIGHTWING_DRIFT.fastest * 1.05, `one hurried at ${Math.max(...paces).toFixed(1)} m/s`);
    assert.ok(paces.reduce((sum, pace) => sum + pace, 0) / paces.length > 0.4, 'they hung still');
    assert.ok(Math.min(...now.map(heightOf)) > 0, 'one went under the ground');
    assert.ok(spreadOf(flock) > 5 && spreadOf(flock) < 14, `spread over ${spreadOf(flock).toFixed(1)} m`);
  });
  assert.ok(!flock.isFrightened());
});

test('every drifting butterfly wanders a way of its own', () => {
  const flock = newFlock();
  fly(flock, openAir(), 10);
  const before = places(flock);
  fly(flock, openAir(), 2);
  const ways = places(flock).map((at, index) => normalize(sub(at, before[index]!)));
  const together = Math.hypot(...ways.reduce(add).map((value) => value / ways.length));
  assert.ok(together < 0.95, `${together.toFixed(2)} of them drift in step`);
});

test('a flock travels its whole round and starts it over', () => {
  const flock = newFlock(JOURNEY.metres - 12);
  const first = JOURNEY.at(0);
  const start = scale(first, groundRadius(first));
  fly(flock, openAir(), 30);
  assert.ok(flock.travelled() < JOURNEY.metres / 2, 'it stopped at the end of its round');
  assert.ok(distanceBetween(flock.middle(), start) < NIGHTWING_JOURNEY.waitsBeyond + 14);
  assert.ok(distanceBetween(scale(JOURNEY.at(JOURNEY.metres - 0.01), PLANET.radius), scale(first, PLANET.radius)) < 0.1, 'the round does not close');
});

test('someone who comes near frightens the whole flock into darting flight', () => {
  const flock = newFlock();
  visited(flock, 2.5);
  assert.ok(flock.isFrightened());
  const before = places(flock);
  visited(flock, 0.25);
  const hurrying = places(flock).filter((at, index) => distanceBetween(at, before[index]!) / 0.25 > NIGHTWING_DRIFT.fastest).length;
  assert.ok(hurrying > flock.count * 0.9, `only ${hurrying} of ${flock.count} hurry`);
});

test('someone who stays away disturbs nobody', () => {
  const [flock, alone] = [newFlock(), newFlock()];
  const watcher = add(flock.middle(), scale(normalize(flock.middle()), NIGHTWING_FRIGHT.scaredWithin + 25));
  fly(flock, { ...openAir(), scares: [watcher] }, 3);
  fly(alone, openAir(), 3);
  assert.ok(!flock.isFrightened());
  assert.deepEqual(places(flock), places(alone));
});

test('a frightened flock stays together, above the ground, and keeps changing direction', () => {
  const flock = scared(5);
  const headings: Vec3[] = [];
  let before = flock.middle();
  let steps = 0;
  visited(flock, 20, () => {
    steps += 1;
    if (steps % EVERY !== 0) return;
    assert.ok(Math.min(...places(flock).map(heightOf)) > 0, 'one went under the ground');
    assert.ok(spreadOf(flock) < 14, `the flock came apart to ${spreadOf(flock).toFixed(1)} m`);
    headings.push(normalize(sub(flock.middle(), before)));
    before = flock.middle();
  });
  const turns = headings.slice(1).filter((heading, index) => dot(heading, headings[index]!) < Math.cos(Math.PI / 6)).length;
  assert.ok(turns >= 8, `turned only ${turns} times in 20 s`);
});

test('nobody flies faster than the fastest or jumps', () => {
  const flock = newFlock();
  let before = places(flock);
  visited(flock, 6, () => {
    const now = places(flock);
    now.forEach((at, index) => assert.ok(distanceBetween(at, before[index]!) < NIGHTWING_FLIGHT.fastest * STEP * 1.01));
    before = now;
  });
});

test('left alone, a frightened flock calms down and drifts on along its round', () => {
  const flock = scared(5);
  fly(flock, openAir(), 40);
  assert.ok(!flock.isFrightened());
  const [before, travelled] = [places(flock), flock.travelled()];
  fly(flock, openAir(), 1);
  assert.ok(places(flock).every((at, index) => distanceBetween(at, before[index]!) < NIGHTWING_DRIFT.fastest * 1.05));
  fly(flock, openAir(), 10);
  assert.ok(flock.travelled() > travelled + 5);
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

test('a tree in the way is flown round, not through, drifting or frightened', () => {
  const flock = newFlock();
  const mark = JOURNEY.at(10);
  const foot = scale(mark, groundRadius(mark));
  const trunk = { from: foot, to: add(foot, scale(mark, 30)), fromRadius: 1.2, toRadius: 1.2 };
  const capsule = { ...trunk, radius: 1.2 };
  const air = { ...openAir(), solids: [blockOfRod(trunk)] };
  const check = (): void => places(flock).forEach((at) => assert.ok(gapTo(capsule, at) > -0.1, 'one is inside the trunk'));
  fly(flock, air, 1);
  fly(flock, air, 20, check);
  fly(flock, { ...air, scares: [flock.placeOf(0)] }, 10, check);
});

test('a flock is watched from free ground with nothing in between, and a hidden one is passed over', () => {
  const [hidden, open] = [0, 60].map((metres) => normalize([metres, PLANET.radius, 0])).map((up) => scale(up, PLANET.radius + 5)) as [Vec3, Vec3];
  const isWalled = (up: Vec3): boolean => {
    const metres = distanceBetween(scale(up, PLANET.radius), scale(normalize(hidden), PLANET.radius));
    return metres > 8 && metres < 12;
  };
  const land = { isFree: () => true, groundRadius: () => PLANET.radius, topRadius: (up: Vec3) => PLANET.radius + (isWalled(up) ? 20 : 0) };
  const { at, toward } = nightwingView([hidden, open], land)!;
  const aside = distanceBetween(scale(at, PLANET.radius), scale(normalize(open), PLANET.radius));
  assert.ok(aside > 20 && aside < 28, `stands ${aside.toFixed(0)} m from the open flock`);
  assert.ok(dot(normalize(toward), normalize(sub(open, scale(at, PLANET.radius)))) > 0.9);
  assert.equal(nightwingView([open], { ...land, isFree: () => false }), undefined);
});
