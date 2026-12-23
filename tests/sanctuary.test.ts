import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sanctuaryModel } from '../src/engine/mesh/sanctuary/model.ts';
import { STEP_UP } from '../src/engine/physics/walker.ts';
import { FAMILIES, metresFromPath, SANCTUARY, topOfStone } from '../src/engine/world/sanctuary-plan.ts';
import { fromSanctuary, liesInWater, radiusOnSanctuary, sanctuariesOf, SEA_RADIUS, sightAmong, toSanctuary } from '../src/engine/world/sanctuary-site.ts';
import { gardenSites } from '../src/engine/world/garden.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { pouringLevels, pouringSplash } from '../src/app/audio/pouring-voice.ts';

const ruins = sanctuariesOf(WORLD_SEED);
const OUTSIDE = 23.5;
const CELL = 0.25;
const MOST_TRIANGLES = 200_000;

function reachesTree(index: number, gate: number): boolean {
  const { plan } = ruins[index]!;
  const heightAt = (x: number, z: number): number => Math.max(-1.2, topOfStone(plan, Math.sqrt(x * x + z * z), Math.atan2(z, x)));
  const start = [Math.round((Math.cos(gate) * OUTSIDE) / CELL), Math.round((Math.sin(gate) * OUTSIDE) / CELL)] as const;
  const seen = new Set([start.join()]);
  const front: (readonly [number, number])[] = [start];
  for (let cell = front.pop(); cell; cell = front.pop()) {
    const [i, j] = cell;
    const [x, z] = [i * CELL, j * CELL];
    if (Math.sqrt(x * x + z * z) < SANCTUARY.trunkRadius + 1) return true;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) {
      const isAhead = Math.abs(Math.atan2(Math.sin(Math.atan2(b, a) - gate), Math.cos(Math.atan2(b, a) - gate))) < 0.5 || Math.sqrt(a * a + b * b) * CELL < SANCTUARY.plazaRadius;
      if (!isAhead || seen.has(`${a},${b}`) || Math.sqrt(a * a + b * b) * CELL > OUTSIDE + 1) continue;
      if (heightAt(a * CELL, b * CELL) > heightAt(x, z) + STEP_UP) continue;
      seen.add(`${a},${b}`);
      front.push([a, b]);
    }
  }
  return false;
}

test('there is a sanctuary around every garden under the sea and no other, in all four kinds', () => {
  assert.deepEqual(new Set(ruins.map(({ site }) => site.id)), new Set(gardenSites(WORLD_SEED).filter((site) => liesInWater(site, WORLD_SEED)).map(({ id }) => id)));
  assert.deepEqual(new Set(ruins.map(({ plan }) => plan.family)), new Set(FAMILIES));
});

test('from every gate of every sanctuary the being can walk up to the tree', () => {
  ruins.forEach(({ plan }, index) => plan.gates.forEach((gate) => assert.ok(reachesTree(index, gate), `${plan.family} ${index}, gate at ${gate.toFixed(2)}`)));
});

test('a sanctuary is one mesh within its budget, and nothing solid stands on a path', () => {
  for (const sanctuary of ruins) assert.ok(sanctuaryModel(sanctuary).mesh.indices.length / 3 < MOST_TRIANGLES);
  for (const { plan } of ruins) {
    for (const gate of plan.gates) {
      for (let radius = SANCTUARY.trunkRadius + 0.5; radius < SANCTUARY.floorRadius; radius += 0.2) {
        assert.ok(metresFromPath(plan, radius, gate) < SANCTUARY.pathHalfWidth);
        assert.ok(topOfStone(plan, radius, gate) < 1.2, `${plan.family} blocks its path ${radius.toFixed(1)} m from the tree`);
      }
    }
  }
});

test('a sunken sanctuary is not there, a risen one stands above the sea', () => {
  const [sanctuary] = ruins;
  const seaFloor = SEA_RADIUS - 6;
  assert.equal(radiusOnSanctuary({ sanctuary: sanctuary!, lift: -SANCTUARY.sunk, trunk: 1 }, sanctuary!.up, seaFloor), seaFloor);
  const beside = fromSanctuary(sanctuary!, [3, 0, 0]);
  const direction = [beside[0] / SEA_RADIUS, beside[1] / SEA_RADIUS, beside[2] / SEA_RADIUS] as const;
  assert.ok(radiusOnSanctuary({ sanctuary: sanctuary!, lift: 0, trunk: 1 }, direction, seaFloor) > SEA_RADIUS);
});

test('the frame of a sanctuary goes there and back', () => {
  for (const sanctuary of ruins) toSanctuary(sanctuary, fromSanctuary(sanctuary, [7, 2, -11])).forEach((value, axis) => assert.ok(Math.abs(value - [7, 2, -11][axis]!) < 1e-6));
});

test('a wall hides what is behind it, and a gate does not', () => {
  const open = { clear: () => true, clearShare: () => 1 };
  for (const sanctuary of ruins) {
    const sight = sightAmong(open, () => [{ sanctuary, lift: 0, trunk: 1 }]);
    const along = (angle: number, radius: number) => fromSanctuary(sanctuary, [Math.cos(angle) * radius, SANCTUARY.floor + 1.5, Math.sin(angle) * radius]);
    const gate = sanctuary.plan.gates[0]!;
    assert.ok(sight.clear(along(gate, 25), along(gate, 17.5)), 'through the gate');
    const hidden = Array.from({ length: 60 }, (_, index) => (index / 60) * 2 * Math.PI).filter((angle) => !sight.clear(along(angle, 25), along(angle, 17.5)));
    assert.ok(hidden.length > 30, `${hidden.length} of 60 bearings are walled`);
  }
});

test('water is heard only while it pours, and stone only while it moves', () => {
  assert.deepEqual(pouringLevels(null), { rush: 0, hiss: 0, grind: 0 });
  const [rising, draining] = [true, false].map((isMoving) => pouringLevels({ at: [0, 0, 0], flow: 0.6, isMoving }));
  assert.ok(rising!.rush > 0 && rising!.grind > 0 && draining!.rush === rising!.rush && draining!.grind === 0);
  assert.equal(pouringSplash(null, 1, () => 0), null);
});
