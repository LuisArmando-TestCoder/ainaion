import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gardenAt, gardenGround, GARDENS, gardenSiteNear, gardenSites, type GardenGround, type GardenSite } from '../src/engine/world/garden.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const STEP = 0.25;
const SIDE = Math.round((2 * GARDENS.halfSide) / STEP);
const SEEDS = [WORLD_SEED, 11, 1234];
const FEWEST_GARDENS = 8;
const BEDS_AT_LEAST = 0.12;
const BEDS_AT_MOST = 0.6;
const coordinate = (index: number): number => -GARDENS.halfSide + (index + 0.5) * STEP;
const plan = (id: number): GardenGround[] => Array.from({ length: SIDE * SIDE }, (_, cell) => gardenGround(coordinate(cell % SIDE), coordinate(Math.floor(cell / SIDE)), id).ground);
const shareOf = (grounds: readonly GardenGround[], ground: GardenGround): number => grounds.filter((each) => each === ground).length / grounds.length;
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
    for (const [x, y] of [[0, 0], [19.9, 19.9], [-19.9, 19.9], [19.9, -19.9], [-19.9, -19.9]] as const) {
      assert.equal(gardenSiteNear(onSurface(site, x, y), WORLD_SEED)?.id, site.id);
    }
    assert.equal(gardenAt(onSurface(site, GARDENS.halfSide + 0.5, 0), WORLD_SEED).ground, 'outside');
    assert.equal(gardenAt(onSurface(site, 0, 0), WORLD_SEED).ground, 'pond');
  }
});

test('every path of a garden is reached on foot from each of its four gates', () => {
  for (const site of gardenSites(WORLD_SEED)) {
    const grounds = plan(site.id);
    const middle = Math.floor(SIDE / 2);
    const gates = [middle, SIDE * (SIDE - 1) + middle, middle * SIDE, middle * SIDE + SIDE - 1];
    gates.forEach((gate) => assert.equal(grounds[gate], 'path', `garden ${site.id} has a closed gate`));
    const walked = walkedFrom(grounds, gates[0]!);
    assert.equal(walked.size, grounds.filter((ground) => ground === 'path').length, `garden ${site.id} has a path nobody can reach`);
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

test('formal gardens mirror across both axes; the others grow each quadrant its own way', () => {
  const mirrored = (id: number): boolean => plan(id).every((ground, cell, grounds) => ground === grounds[(SIDE - 1 - Math.floor(cell / SIDE)) * SIDE + (SIDE - 1 - (cell % SIDE))]);
  const sites = gardenSites(WORLD_SEED);
  sites.filter((site) => (site.id & 1) === 1).forEach((site) => assert.ok(mirrored(site.id), `formal garden ${site.id}`));
  assert.ok(sites.some((site) => (site.id & 1) === 0 && !mirrored(site.id)));
});

test('no two gardens share a plan', () => {
  const plans = gardenSites(WORLD_SEED).map((site) => plan(site.id).join());
  assert.equal(new Set(plans).size, plans.length);
});
