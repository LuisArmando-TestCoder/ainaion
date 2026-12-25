/** @central The golden giants of the temple: each stands with its feet on its base, one in the garden clear of the way and one on the altar under the roof; nobody walks through the garden's base, and two golden spheres stand where the small statues were. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseGiant } from '../src/engine/life/index.ts';
import { distanceBetween, normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { altarGiant, gardenGiant, GIANT_STATUE } from '../src/engine/mesh/giant-statue.ts';
import { hallWork } from '../src/engine/mesh/temple-hall.ts';
import { matterOf, WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { buildPlanet, SHRINE, summitRadius, TEMPLE, templeOn, templePlace, templeTopAt } from '../src/engine/world/index.ts';

const giant = parseGiant(readFileSync('assets/giant.bin'));
const placesOf = (data: Float32Array): readonly Vec3[] => Array.from({ length: data.length / WORK_VERTEX_FLOATS }, (_, vertex) => [data[vertex * WORK_VERTEX_FLOATS]!, data[vertex * WORK_VERTEX_FLOATS + 1]!, data[vertex * WORK_VERTEX_FLOATS + 2]!]);
const rangeOf = (places: readonly Vec3[], axis: 0 | 1 | 2): readonly [number, number] => places.reduce<readonly [number, number]>(([low, high], place) => [Math.min(low, place[axis]), Math.max(high, place[axis])], [Infinity, -Infinity]);

test('the giant of the garden stands on its base, beside the way and never over it', () => {
  const { tall, base } = TEMPLE.giant;
  for (const detail of [GIANT_STATUE.near, GIANT_STATUE.far]) {
    const places = placesOf(gardenGiant(giant, detail)).map(([front, height, side]): Vec3 => [front, Math.hypot(front, height + summitRadius, side) - summitRadius, side]);
    const [low, high] = rangeOf(places, 1);
    assert.ok(Math.abs(low - TEMPLE.laid - base.tall) < 0.15, `${low}`);
    assert.ok(high - low > tall * 0.9 && high - low < tall * 1.1);
    assert.ok(rangeOf(places, 2)[0] > TEMPLE.stair.half + 4);
  }
});

test('its base is solid to a walker and the ground beside it is not', () => {
  const temple = templeOn(buildPlanet(7))!;
  const topAt = (x: number, z: number): number => templeTopAt(temple, normalize(templePlace(temple, [x, 0, z]))) - summitRadius;
  const { at: [x, z], base } = TEMPLE.giant;
  assert.ok(Math.abs(topAt(x, z) - TEMPLE.laid - base.tall) < 1e-6);
  assert.ok(topAt(x, z - base.half[1] - 1.5) < 0.2);
});

test('the giant of the hall stands on the altar, under the roof and clear of the wall behind', () => {
  const places = placesOf(altarGiant(giant));
  const [low, high] = rangeOf(places, 1);
  assert.ok(Math.abs(low - SHRINE.seat[1]) < 0.06, `feet at ${low}`);
  assert.ok(high < SHRINE.hall.tall - 1, `top at ${high}`);
  assert.ok(rangeOf(places, 0)[0] > -SHRINE.hall.front, `tail at ${rangeOf(places, 0)[0]}`);
});

test('two golden spheres stand beside the altar', () => {
  const work = hallWork(giant);
  work.chores.forEach((chore) => chore());
  const data = work.finished();
  const places = placesOf(data);
  const { attendants, attendant: { reach } } = SHRINE;
  for (const [front, side] of attendants) {
    const middle: Vec3 = [front, 0.06 + reach, side];
    const skin = places.filter((place, vertex) => matterOf(data[vertex * WORK_VERTEX_FLOATS + 9]!) === 'gold' && distanceBetween(place, middle) < reach + 0.1);
    assert.ok(skin.length > 1000);
    assert.ok(skin.every((place) => Math.abs(distanceBetween(place, middle) - reach) < 0.01));
  }
});
