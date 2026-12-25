import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GARDENS, gardenSiteNear, gardenSites, type GardenSite } from '../src/engine/world/garden-sites.ts';
import { normalize, type Vec3 } from '../src/engine/math/index.ts';
import { buildPlanet, FIRST_HOME, templeOn } from '../src/engine/world/index.ts';
import { gardenAt, gardenFolds, gardenGround, gardenIsAligned, gateOf, looksAcrossAt, nearestGardenGate, type GardenGate, type GardenGround } from '../src/engine/world/garden.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const STEP = 0.25;
const SIDE = Math.round((2 * GARDENS.radius) / STEP);
const SEEDS = [WORLD_SEED, 11, 1234];
const FEWEST_GARDENS = 8;
const BEDS_AT_LEAST = 0.12;
const BEDS_AT_MOST = 0.6;
const coordinate = (index: number): number => -GARDENS.radius + (index + 0.5) * STEP;
const plan = (id: number): GardenGround[] => Array.from({ length: SIDE * SIDE }, (_, cell) => gardenGround(coordinate(cell % SIDE), coordinate(Math.floor(cell / SIDE)), id).ground);
const shareOf = (grounds: readonly GardenGround[], ground: GardenGround): number => grounds.filter((each) => each === ground).length / grounds.filter((each) => each !== 'outside').length;
const onSurface = (site: GardenSite, x: number, y: number): [number, number, number] => [0, 1, 2].map((axis) => site.centre[axis]! + site.east[axis]! * x + site.north[axis]! * y) as [number, number, number];

function walkedFrom(grounds: readonly GardenGround[], start: number): Set<number> {
  const reached = new Set([start]);
  const queue = [start];
  while (queue.length > 0) {
    const cell = queue.pop()!;
    const x = cell % SIDE;
    for (const next of [x > 0 ? cell - 1 : -1, x < SIDE - 1 ? cell + 1 : -1, cell - SIDE, cell + SIDE]) {
      if (next >= 0 && next < grounds.length && grounds[next] === 'path' && !reached.has(next)) {
        reached.add(next);
        queue.push(next);
      }
    }
  }
  return reached;
}

test('every seed grows gardens, always the same ones at the same places', () => {
  for (const seed of SEEDS) {
    const sites = gardenSites(seed);
    assert.ok(sites.length >= FEWEST_GARDENS, `seed ${seed} grows only ${sites.length} gardens`);
    assert.deepEqual(gardenSites(seed), sites);
  }
  assert.notDeepEqual(gardenSites(SEEDS[0]!).map((site) => site.centre), gardenSites(SEEDS[1]!).map((site) => site.centre));
});

test('a whole garden is found from any point inside it, and nothing of it from outside', () => {
  for (const site of gardenSites(WORLD_SEED)) {
    for (const [x, y] of [[0, 0], [21.9, 0], [-21.9, 0], [0, 21.9], [0, -21.9], [15.4, -15.4]] as const) {
      assert.equal(gardenSiteNear(onSurface(site, x, y), WORLD_SEED)?.id, site.id);
    }
    assert.equal(gardenAt(onSurface(site, GARDENS.radius + 0.5, 0), WORLD_SEED).ground, 'outside');
    assert.equal(gardenAt(onSurface(site, 0, 0), WORLD_SEED).ground, 'pond');
  }
});

const radiusOf = (cell: number): number => Math.hypot(coordinate(cell % SIDE), coordinate(Math.floor(cell / SIDE)));
const FEWEST_GATES = 3;

test('a garden is round: nothing of it lies beyond its radius and its rim is a walk inside a hedge', () => {
  for (const site of gardenSites(WORLD_SEED)) {
    plan(site.id).forEach((ground, cell) => {
      if (radiusOf(cell) > GARDENS.radius) assert.equal(ground, 'outside');
      const insideRim = GARDENS.radius - GARDENS.hedgeWidth;
      if (radiusOf(cell) < insideRim - 0.2 && radiusOf(cell) > insideRim - GARDENS.rimWalk + 0.2) assert.equal(ground, 'path');
    });
  }
});

test('every path of a garden is reached on foot from the hub, out through its gates', () => {
  for (const site of gardenSites(WORLD_SEED)) {
    const grounds = plan(site.id);
    const hub = grounds.findIndex((ground, cell) => ground === 'path' && radiusOf(cell) < GARDENS.plazaRadius);
    const walked = walkedFrom(grounds, hub);
    assert.equal(walked.size, grounds.filter((ground) => ground === 'path').length, `garden ${site.id} has a path nobody can reach`);
    const gateCells = [...walked].filter((cell) => radiusOf(cell) > GARDENS.radius - 0.5);
    const gateTurns = new Set(gateCells.map((cell) => Math.round((Math.atan2(coordinate(Math.floor(cell / SIDE)), coordinate(cell % SIDE)) / Math.PI) * 12)));
    assert.ok(gateTurns.size >= FEWEST_GATES, `garden ${site.id} opens toward only ${gateTurns.size} sides`);
  }
});

test('a garden is planted, not paved: beds take a fair share and paths do not swallow it', () => {
  for (const site of gardenSites(WORLD_SEED)) {
    const grounds = plan(site.id);
    assert.ok(shareOf(grounds, 'bed') > BEDS_AT_LEAST && shareOf(grounds, 'bed') < BEDS_AT_MOST, `garden ${site.id} is ${(shareOf(grounds, 'bed') * 100).toFixed(0)}% beds`);
    assert.ok(shareOf(grounds, 'path') < 0.45, `garden ${site.id} is ${(shareOf(grounds, 'path') * 100).toFixed(0)}% paths`);
    assert.ok(shareOf(grounds, 'pond') > 0);
  }
});

test('an aligned garden repeats itself around the hub as many times as it has folds', () => {
  const aligned = gardenSites(WORLD_SEED).filter((site) => gardenIsAligned(site.id));
  assert.ok(aligned.length > 0);
  for (const site of aligned) {
    const fold = (Math.PI * 2) / gardenFolds(site.id);
    let same = 0;
    let all = 0;
    for (let far = GARDENS.plazaRadius; far < GARDENS.radius - GARDENS.hedgeWidth; far += 0.37) {
      for (let angle = 0; angle < Math.PI * 2; angle += 0.011) {
        all++;
        if (gardenGround(far * Math.cos(angle), far * Math.sin(angle), site.id).ground === gardenGround(far * Math.cos(angle + fold), far * Math.sin(angle + fold), site.id).ground) same++;
      }
    }
    assert.ok(same / all > 0.99, `garden ${site.id} repeats over only ${((same / all) * 100).toFixed(1)}% of its dial`);
  }
});

test('no two gardens share a plan', () => {
  const plans = gardenSites(WORLD_SEED).map((site) => plan(site.id).join());
  assert.equal(new Set(plans).size, plans.length);
});

test('the garden he is taken to never looks across at the great temple, which would be drawn whole behind it', () => {
  const temple = templeOn(buildPlanet(WORLD_SEED))!;
  const isOpen = (gate: GardenGate): boolean => !looksAcrossAt(gate, temple.up);
  const closed = gardenSites(WORLD_SEED).map(gateOf).filter((gate) => !isOpen(gate));
  assert.ok(closed.length > 0);
  const starts: readonly Vec3[] = [normalize(FIRST_HOME), ...closed.map(({ at }) => at)];
  for (const from of starts) assert.ok(isOpen(nearestGardenGate(from, WORLD_SEED, isOpen)!));
});
