/** @central Snow falls only where it is cold, downward and with the wind, and nobody's walking, turning of the hour or stepping through a portal makes the flakes jump. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sidePlanes, sphereTouches } from '../src/engine/math/frustum.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { add, distanceBetween, dot, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { SNOWFALL_LOOK } from '../src/engine/gpu/shaders/snowfall.wgsl.ts';
import { surfaceRadius, buildPlanet } from '../src/engine/world/planet.ts';
import { type Air, createSnowCurrents, FLAKE_CELLS, flakeCellsSeen, flakesInCell, seesSnowfall, SNOWFALL, snowfallOver, windBlowingAt } from '../src/engine/world/snowfall.ts';
import { PLANET, WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { anchorAt, northOf, WIND, WIND_FLOATS } from '../src/engine/world/wind-params.ts';

const planet = buildPlanet(WORLD_SEED);
const radiusAt = (direction: Vec3): number => surfaceRadius(planet, direction);
const above = (direction: Vec3, metres = 2): Vec3 => scale(normalize(direction), radiusAt(normalize(direction)) + metres);
const POLE = above([0.05, 1, 0.02]);
const FAR_POLE = above([0.05, -1, 0.02]);
const DESERT = above([1, 0.05, 0.3]);

const airAround = (place: Vec3, eastward: number, northward: number): Air => {
  const wind = new Float32Array(WIND_FLOATS).map((_, index) => (index % 2 === 0 ? eastward : northward));
  return { wind, windAnchor: anchorAt(place), windAloft: WIND.breeze };
};
const STILL = airAround(POLE, 0, 0);
const shortest = (metres: number, side: number): number => metres - side * Math.round(metres / side);
const moved = (from: readonly Vec3[], to: readonly Vec3[]): readonly Vec3[] => from.map((drift, layer) => drift.map((metres, axis) => shortest(to[layer]![axis]! - metres, SNOWFALL.layers[layer]!.side)) as unknown as Vec3);

test('it snows at the poles, not in the desert and not in space', () => {
  assert.ok(snowfallOver(normalize(POLE), radiusAt(normalize(POLE)), WORLD_SEED) > 0.5);
  assert.equal(snowfallOver(normalize(DESERT), radiusAt(normalize(DESERT)), WORLD_SEED), 0);
  assert.ok(seesSnowfall(POLE, radiusAt, WORLD_SEED));
  assert.ok(!seesSnowfall(DESERT, radiusAt, WORLD_SEED));
  assert.ok(!seesSnowfall(scale(normalize(POLE), PLANET.radius * 2), radiusAt, WORLD_SEED));
});

test('in still air every layer falls straight down at its own speed', () => {
  for (const place of [POLE, FAR_POLE]) {
    const currents = createSnowCurrents();
    const still = airAround(place, 0, 0);
    const before = currents.at(place, still, 10).drifts;
    const after = currents.at(place, still, 10.5).drifts;
    moved(before, after).forEach((way, layer) => assert.ok(Math.abs(dot(way, normalize(place)) + SNOWFALL.layers[layer]!.fallSpeed * 0.5) < 1e-6));
  }
});

test('the wind of the place carries the flakes along', () => {
  const air = airAround(POLE, 3, -2);
  const { east } = air.windAnchor;
  const wind = windBlowingAt(air, POLE);
  assert.ok(Math.abs(dot(wind, east) - 3) < 1e-6 && Math.abs(dot(wind, northOf(air.windAnchor)) + 2) < 1e-6);
  const currents = createSnowCurrents();
  const before = currents.at(POLE, air, 0).drifts;
  moved(before, currents.at(POLE, air, 1).drifts).forEach((way, layer) => assert.ok(Math.abs(dot(way, east) - 3 * SNOWFALL.layers[layer]!.windShare) < 1e-6));
});

test('walking alone never moves a flake', () => {
  const currents = createSnowCurrents();
  const before = currents.at(POLE, STILL, 5).drifts;
  assert.deepEqual(currents.at(above([0.06, 1, 0.02]), STILL, 5).drifts, before);
});

test('the view through a portal has its own snow, which stays the same for whoever steps through', () => {
  const currents = createSnowCurrents();
  for (let frame = 0; frame < 200; frame++) {
    const here = currents.at(POLE, STILL, frame / 60);
    const beyond = currents.at(FAR_POLE, STILL, frame / 60);
    assert.notEqual(here.slot, beyond.slot);
  }
  const seen = currents.at(FAR_POLE, STILL, 199 / 60);
  const entered = currents.at(FAR_POLE, STILL, 200 / 60);
  assert.equal(entered.slot, seen.slot);
  moved(seen.drifts, entered.drifts).forEach((way) => assert.ok(Math.hypot(...way) < 0.2));
});

test('however many places are visited, each keeps a stretch of the buffer that exists', () => {
  const currents = createSnowCurrents();
  for (let place = 0; place < 12; place++) {
    const { slot, drifts } = currents.at(above([Math.cos(place), 3, Math.sin(place)]), STILL, place * 1000);
    assert.ok(slot >= 0 && slot < SNOWFALL.places);
    drifts.forEach((drift, layer) => drift.forEach((metres) => assert.ok(metres >= 0 && metres <= SNOWFALL.layers[layer]!.side)));
  }
});

test('after an hour a change of wind still moves the flakes no faster than the wind blows', () => {
  const currents = createSnowCurrents();
  const hour = 3600;
  const frame = 1 / 60;
  currents.at(POLE, STILL, 0);
  const before = currents.at(POLE, STILL, hour).drifts;
  const after = currents.at(above([0.06, 1, 0.02]), airAround(POLE, 5, 0), hour + frame).drifts;
  moved(before, after).forEach((way, layer) => {
    const { fallSpeed, windShare } = SNOWFALL.layers[layer]!;
    assert.ok(Math.hypot(...way) <= (fallSpeed + 5 * windShare) * frame + 1e-6);
  });
});

const lensToward = (eye: Vec3, way: Vec3): ReturnType<typeof sidePlanes> => sidePlanes(multiply(perspectiveReversedInfinite(1, 16 / 9, 0.05), lookAt(eye, add(eye, way), normalize(eye))));

test('no flake that could show in the picture is left out, and most of those that could not are', () => {
  const random = createRng(5);
  const { cellsAcross, farthestFlutter } = SNOWFALL;
  let sent = 0;
  let looked = 0;
  for (let look = 0; look < 40; look++) {
    const eye = above([random() - 0.5, 2, random() - 0.5]);
    const sides = lensToward(eye, normalize([random() - 0.5, random() - 0.5, random() - 0.5]));
    SNOWFALL.layers.forEach((layer) => {
      const { side } = layer;
      const drift: Vec3 = [random() * side, random() * side, random() * side];
      const seen = new Set(flakeCellsSeen(layer, drift, eye, (centre, radius) => sphereTouches(sides, centre, radius)));
      sent += seen.size;
      looked += FLAKE_CELLS;
      for (let flake = 0; flake < 300; flake++) {
        const cell = Math.floor(random() * FLAKE_CELLS);
        const steps = [cell % cellsAcross, Math.floor(cell / cellsAcross) % cellsAcross, Math.floor(cell / cellsAcross ** 2)];
        const place = steps.map((step, axis) => {
          const hung = ((step + random()) * side) / cellsAcross + drift[axis]! - eye[axis]!;
          return eye[axis]! + hung - side * Math.floor(hung / side + 0.5);
        }) as unknown as Vec3;
        if (distanceBetween(place, eye) < side / 2 && sphereTouches(sides, place, farthestFlutter)) assert.ok(seen.has(cell), `a flake of cell ${cell} is missing`);
      }
    });
  }
  assert.ok(sent / looked < 0.45, `${((sent / looked) * 100).toFixed(0)}% of all flakes are sent`);
});

test('what a flake does by itself never carries it out of the room its cell leaves for it', () => {
  const { slides, sinks, windRocks, largest } = SNOWFALL_LOOK;
  const slowest = Math.sqrt(1) * 0.8;
  assert.ok((slides * (1 + windRocks)) / slowest + sinks + largest * Math.SQRT2 < SNOWFALL.farthestFlutter);
});

test('snow keeps falling at the lowest picture detail, only thinner', () => {
  SNOWFALL.layers.forEach((layer) => {
    assert.ok(flakesInCell(layer, 0) >= layer.flakesPerCell * SNOWFALL.leastShare);
    assert.ok(flakesInCell(layer, 0) < flakesInCell(layer, 1));
    assert.equal(flakesInCell(layer, 1), layer.flakesPerCell);
  });
});
