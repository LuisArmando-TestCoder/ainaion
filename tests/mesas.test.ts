import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalize, type Vec3 } from '../src/engine/math/index.ts';
import { buildPlanet, clearingsOf, doorwaysOf, gardenDoors, gardenSites, GARDENS, type GardenSite, inPortal, levelledBy, liesInWater, type Mesa, MESA, mesasOf, metresOverSea, passageThrough, PLANET, surfaceHeight, surfaceRadius, TERRAIN, WORLD_SEED } from '../src/engine/world/index.ts';
import { wildHeight } from '../src/engine/world/terrain.ts';

const SEEDS = [WORLD_SEED, 11];
const BEARINGS = Array.from({ length: 24 }, (_, bearing) => (bearing / 24) * Math.PI * 2);
const LEVEL_WITHIN = 1e-9;
const STEEPEST_WAY_IN = 0.6;
const FEWEST_WAYS_IN = 6;

const from = ({ centre, east, north }: GardenSite, turn: number, metres: number): Vec3 => normalize([0, 1, 2].map((axis) => centre[axis]! + east[axis]! * Math.cos(turn) * metres + north[axis]! * Math.sin(turn) * metres) as unknown as Vec3);
const heightAt = (up: Vec3, seed: number): number => surfaceHeight(up[0] * PLANET.radius, up[1] * PLANET.radius, up[2] * PLANET.radius, seed);
const wildAt = (up: Vec3, seed: number): number => wildHeight(up[0] * PLANET.radius, up[1] * PLANET.radius, up[2] * PLANET.radius, seed);

test('every garden on dry land lies on level ground above the sea, out to its hedge', () => {
  for (const seed of SEEDS) {
    const { each } = mesasOf(seed);
    assert.deepEqual(new Set(each.map(({ site }) => site.id)), new Set(gardenSites(seed).filter((site) => !liesInWater(site, seed)).map(({ id }) => id)));
    for (const { site, level } of each) {
      assert.ok(level > TERRAIN.seaLevel + 0.35, `garden ${site.id} lies at ${level}`);
      for (const metres of [0, 8, 16, GARDENS.radius]) {
        for (const turn of BEARINGS) assert.ok(Math.abs(heightAt(from(site, turn, metres), seed) - level) < LEVEL_WITHIN, `garden ${site.id} is tilted ${metres} m out`);
      }
    }
  }
});

test('the ground the being walks on is as level as the plan', () => {
  const planet = buildPlanet(WORLD_SEED);
  for (const { site, level } of mesasOf(WORLD_SEED).each) {
    for (const turn of BEARINGS) assert.ok(Math.abs(surfaceRadius(planet, from(site, turn, 20)) - PLANET.radius - level) < 1e-5);
  }
});

test('both sides of a garden portal meet on even ground', () => {
  const doors = gardenDoors(WORLD_SEED);
  for (const { site, portal, leadsTo } of doors) {
    const { portal: exit } = doors[leadsTo]!;
    for (const turn of BEARINGS) {
      const up = from(site, turn, portal.mouth!);
      const radius = PLANET.radius + heightAt(up, WORLD_SEED);
      const spot: Vec3 = [up[0] * radius, up[1] * radius, up[2] * radius];
      const [facing] = doorwaysOf({ near: portal, far: exit }, spot);
      const beyond = passageThrough(facing!.entry, facing!.exit).point(spot);
      const step = Math.hypot(...beyond) - PLANET.radius - heightAt(normalize(beyond), WORLD_SEED);
      assert.ok(Math.abs(step) < 0.01, `the ground jumps ${step} m where the portal of ${site.id} leads, at ${inPortal(exit, beyond)}`);
    }
  }
});

test('the land away from gardens is untouched, and the edge of a mesa has no seam', () => {
  const mesas = mesasOf(WORLD_SEED);
  const none = { each: [], kept: [] };
  for (const { site, flat } of mesas.each) {
    for (const turn of BEARINGS) {
      const at = (metres: number): Vec3 => from(site, turn, metres);
      const isAlone = (up: Vec3): boolean => mesas.each.every((other) => metresOverSea(other.up, up) > other.flat + MESA.run);
      const outside = at(flat + MESA.run + 2);
      if (isAlone(outside)) assert.equal(levelledBy(mesas, 12, outside), levelledBy(none, 12, outside));
      for (let metres = flat - 1; metres < flat + MESA.run + 1; metres += 3) {
        const jump = Math.abs(heightAt(at(metres + 0.01), WORLD_SEED) - heightAt(at(metres), WORLD_SEED));
        assert.ok(jump < 0.06, `the ground jumps ${jump} m beside garden ${site.id}, ${metres} m out`);
      }
    }
  }
});

test('a garden on a falling slope raises the ground under it, and one on a hilltop stays near the height of the hill', () => {
  const falls = ({ site, up }: Mesa): { readonly lowest: number; readonly highest: number; readonly middle: number; readonly around: number } => {
    const rim = BEARINGS.map((turn) => wildAt(from(site, turn, GARDENS.radius), WORLD_SEED));
    return { lowest: Math.min(...rim), highest: Math.max(...rim), middle: wildAt(up, WORLD_SEED), around: Math.max(...BEARINGS.map((turn) => wildAt(from(site, turn, GARDENS.radius + 14), WORLD_SEED))) };
  };
  const all = mesasOf(WORLD_SEED).each.map((mesa) => ({ mesa, ...falls(mesa) }));
  const slopes = all.filter(({ lowest, highest, middle }) => highest - lowest > 8 && middle - lowest > 2 && highest - middle > 2);
  assert.ok(slopes.length > 5);
  slopes.forEach(({ mesa, lowest, highest }) => assert.ok(mesa.level > (lowest + highest) / 2 - 1.5, `garden ${mesa.site.id} at ${mesa.level} was dug into a slope from ${lowest} to ${highest}`));
  const hills = all.filter(({ middle, around }) => around < middle);
  hills.forEach(({ mesa, middle }) => assert.ok(mesa.level <= middle + 0.5, `garden ${mesa.site.id} stands at ${mesa.level} on a hill of ${middle}`));
});

test('a mesa can be walked onto from several sides', () => {
  for (const { site } of mesasOf(WORLD_SEED).each) {
    const ways = BEARINGS.filter((turn) => Array.from({ length: 30 }, (_, step) => GARDENS.radius + step).every((metres) => Math.abs(heightAt(from(site, turn, metres + 1), WORLD_SEED) - heightAt(from(site, turn, metres), WORLD_SEED)) < STEEPEST_WAY_IN));
    assert.ok(ways.length >= FEWEST_WAYS_IN, `garden ${site.id} is reached easily from only ${ways.length} of ${BEARINGS.length} sides`);
  }
});

test('mesas leave the shores of the sanctuaries as they were', () => {
  const mesas = mesasOf(WORLD_SEED);
  for (const { up, radius } of clearingsOf(WORLD_SEED)) {
    const helper: Vec3 = Math.abs(up[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const east = normalize([up[1] * helper[2] - up[2] * helper[1], up[2] * helper[0] - up[0] * helper[2], up[0] * helper[1] - up[1] * helper[0]]);
    const north: Vec3 = [up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]];
    for (const turn of BEARINGS) {
      const away = (radius - 1.6) / (PLANET.radius + TERRAIN.seaLevel);
      const edge = normalize([0, 1, 2].map((axis) => up[axis]! + (east[axis]! * Math.cos(turn) + north[axis]! * Math.sin(turn)) * away) as unknown as Vec3);
      assert.equal(levelledBy(mesas, 3, edge), 3);
    }
  }
});
