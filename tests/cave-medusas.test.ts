import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, hurried, type Vec3 } from '../src/engine/math/index.ts';
import { CHAMBERS, caveFloorAt, createCaveMedusas, chamberNamed, growCaveLife, layCaveFloorPatiently, MEDUSA_PARTING, medusaDriftsAt, openIn, planCave, shapeCave, wayPoints } from '../src/engine/world/index.ts';

const STEP = 1 / 60;
const WALK = 1.25;
const SPRINT = 4.1;
const EYES_BEHIND = 4.5;
const ROCK_ASKED_EVERY = 6;
const shape = shapeCave(planCave());
const floor = hurried(layCaveFloorPatiently(shape));
const isOpen = openIn(shape);
const middle = shape.plan.places.at(-1)!.at;
const jellies = growCaveLife(shape, floor).creatures.filter(({ kind }) => kind === 'jelly');
const inGorge = jellies.filter(({ depth }) => depth === chamberNamed('lagoon'));
const onFloor = (x: number, z: number, y: number): Vec3 => [x, caveFloorAt(floor, x, z) ?? y, z];
const calm = { middle, secondsSince: 0 };

function walkOver(points: readonly Vec3[], pace: number, each: (at: Vec3, seconds: number) => void, start = 0): number {
  let seconds = start;
  points.slice(1).forEach((to, index) => {
    const from = points[index]!;
    const steps = Math.ceil(Math.hypot(to[0] - from[0], to[2] - from[2]) / (pace * STEP));
    for (let step = 0; step < steps; step++) {
      const share = step / steps;
      seconds += STEP;
      each(onFloor(from[0] + (to[0] - from[0]) * share, from[2] + (to[2] - from[2]) * share, from[1]), seconds);
    }
  });
  return seconds;
}

const through = (home: Vec3, turn: number, metres = 7): readonly Vec3[] =>
  [-metres, metres].map((along) => onFloor(home[0] + Math.sin(turn) * along, home[2] + Math.cos(turn) * along, home[1]));
const isWalkable = ([from, to]: readonly Vec3[]): boolean =>
  Array.from({ length: 29 }, (_, step) => step / 28).every((share) => {
    const [x, z] = [from![0] + (to![0] - from![0]) * share, from![2] + (to![2] - from![2]) * share];
    const low = caveFloorAt(floor, x, z);
    return low !== undefined && isOpen([x, low + 1, z]);
  });
const isLow = ({ home, size }: (typeof jellies)[number]): boolean => home[1] - size * MEDUSA_PARTING.hangs < (caveFloorAt(floor, home[0], home[2]) ?? -Infinity) + 1.6;

test('red bats and medusas share the blue gorge, where some medusas hang low enough to be met', () => {
  assert.equal(CHAMBERS[chamberNamed('lagoon')]!.name, 'blue gorge');
  assert.ok(inGorge.length >= 5 && inGorge.some(isLow));
});

test('a medusa in the way is gone before the walker comes, and then drifts back', () => {
  let met = 0;
  for (const medusa of inGorge.filter(isLow).flatMap((each) => [each, { ...each, roams: 0 }])) {
    for (const turn of [0, 0.8, 1.6, 2.4]) {
      for (const pace of [WALK, SPRINT]) {
        const way = through(medusa.home, turn);
        if (!isWalkable(way)) continue;
        const medusas = createCaveMedusas([medusa], shape);
        const nearest = { left: Infinity, drifting: Infinity };
        const end = walkOver(way, pace, (at, seconds) => {
          medusas.step(at, seconds, 0, STEP);
          const place = medusas.places()[0]!;
          const drifts = medusaDriftsAt(medusa, seconds, calm);
          const isBeside = place[1] - medusa.size * MEDUSA_PARTING.hangs < at[1] + 1.8;
          if (isBeside) nearest.left = Math.min(nearest.left, Math.hypot(place[0] - at[0], place[2] - at[2]));
          nearest.drifting = Math.min(nearest.drifting, Math.hypot(drifts[0] - at[0], drifts[2] - at[2]));
        });
        if (nearest.drifting < 0.3) met++;
        const bell = 0.42 * medusa.size;
        assert.ok(nearest.left > bell + 0.4, `at ${pace} m/s a medusa of ${medusa.size.toFixed(2)} m stays ${nearest.left.toFixed(2)} m from the walker`);
        for (let after = 0; after < 10; after += STEP) medusas.step(way[0]!, end + after, 0, STEP);
        assert.ok(distanceBetween(medusas.places()[0]!, medusaDriftsAt(medusa, end + 10, calm)) < 0.15, 'it does not come back');
      }
    }
  }
  assert.ok(met >= 8, `only ${met} walks meet a medusa`);
});

test('it starts to leave while the walker is still metres away', () => {
  const medusa = { ...inGorge.find(isLow)!, roams: 0 };
  const way = [0, 0.8, 1.6, 2.4].map((turn) => through(medusa.home, turn)).find(isWalkable)!;
  const medusas = createCaveMedusas([medusa], shape);
  let leftAt = 0;
  walkOver(way, WALK, (at, seconds) => {
    medusas.step(at, seconds, 0, STEP);
    if (!leftAt && distanceBetween(medusas.places()[0]!, medusaDriftsAt(medusa, seconds, calm)) > 0.3) leftAt = Math.hypot(at[0] - medusa.home[0], at[2] - medusa.home[2]);
  });
  assert.ok(leftAt > 2, `it leaves only ${leftAt.toFixed(2)} m before the walker`);
});

test('no medusa closes in between the walker and the eyes behind him', () => {
  const medusa = { ...inGorge.find(isLow)!, roams: 0 };
  const way = [0, 0.8, 1.6, 2.4].map((turn) => through(medusa.home, turn)).find(isWalkable)!;
  const medusas = createCaveMedusas([medusa], shape);
  const [aheadX, aheadZ] = [way[1]![0] - way[0]![0], way[1]![2] - way[0]![2]].map((metres) => metres / Math.hypot(way[1]![0] - way[0]![0], way[1]![2] - way[0]![2])) as [number, number];
  walkOver(way, WALK, (at, seconds) => {
    medusas.step(at, seconds, 0, STEP);
    const [x, , z] = medusas.places()[0]!;
    const behind = (at[0] - x) * aheadX + (at[2] - z) * aheadZ;
    if (behind > 0 && behind < EYES_BEHIND) assert.ok(Math.abs((x - at[0]) * aheadZ - (z - at[2]) * aheadX) > 0.42 * medusa.size + 0.4, `it closes in ${behind.toFixed(1)} m behind him`);
  });
});

test('nobody who stands still is touched or hurried past, and nobody far away is noticed', () => {
  const medusa = inGorge.find(isLow)!;
  const medusas = createCaveMedusas([medusa], shape);
  const stand = onFloor(medusa.home[0] + 0.3, medusa.home[2], medusa.home[1]);
  let last: Vec3 | undefined;
  for (let seconds = 0; seconds < 60; seconds += STEP) {
    medusas.step(stand, seconds, 0, STEP);
    const place = medusas.places()[0]!;
    if (seconds > 5) assert.ok(Math.hypot(place[0] - stand[0], place[2] - stand[2]) > 0.42 * medusa.size + 0.4, `it touches him at ${seconds.toFixed(1)} s`);
    if (last && seconds > 5) assert.ok(distanceBetween(place, last) / STEP < 1.7, `it hurries at ${seconds.toFixed(1)} s`);
    last = place;
  }
  const alone = createCaveMedusas([medusa], shape);
  alone.step([stand[0] + 40, stand[1], stand[2]], 5, 0, STEP);
  assert.ok(distanceBetween(alone.places()[0]!, medusaDriftsAt(medusa, 5, calm)) < 1e-9);
});

test('along the whole way through the caves no medusa is ever pushed into the rock, jerked or hurried', () => {
  for (const pace of [WALK, SPRINT]) {
    const medusas = createCaveMedusas(jellies, shape);
    let steps = 0;
    let last: readonly Vec3[] = [];
    walkOver(wayPoints(shape.plan), pace, (at, seconds) => {
      medusas.step(at, seconds, 0, STEP);
      const places = medusas.places();
      places.forEach((place, index) => {
        if (steps % ROCK_ASKED_EVERY === 0) assert.ok(isOpen(place) || !isOpen(medusaDriftsAt(jellies[index]!, seconds, calm)), `medusa ${index} is in the rock after ${seconds.toFixed(1)} s`);
        if (last[index]) assert.ok(distanceBetween(place, last[index]) / STEP < MEDUSA_PARTING.fastest + 0.6, `medusa ${index} is hurried after ${seconds.toFixed(1)} s`);
      });
      last = places;
      steps++;
    });
  }
});

test('going back in time puts every medusa where it was', () => {
  const medusa = inGorge.find(isLow)!;
  const medusas = createCaveMedusas([medusa], shape);
  const stand = onFloor(medusa.home[0] + 0.3, medusa.home[2], medusa.home[1]);
  for (let step = 1; step < 60; step++) medusas.step(stand, step * STEP, 0, STEP);
  const [restore, kept] = [medusas.keep(), medusas.rows().slice()];
  for (let step = 60; step < 200; step++) medusas.step(stand, step * STEP, 0, STEP);
  assert.notDeepEqual(medusas.rows(), kept);
  restore();
  assert.deepEqual(medusas.rows(), kept);
});
