import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/engine/rng/rng.ts';
import { footprintOffset } from '../src/engine/world/footprint.ts';
import { sandDirection, slump } from '../src/engine/world/sand-bed.ts';
import { SAND } from '../src/engine/world/sand-params.ts';
import { blow, CALM, weatherFor, weatherTicks, windAcrossBed, type SandWeather } from '../src/engine/world/sand-weather.ts';
import { FOOTPRINT } from '../src/engine/world/terrain-params.ts';
import { halves, toHalf } from './support/half.ts';

const BED = 32;
const REPOSE_DROP = SAND.reposeSlope * SAND.cellMetres;
const FRAME_SECONDS = 1 / 60;
const EAST: readonly [number, number] = [1, 0];

function pressedPrint(): Float32Array {
  return halves(Float32Array.from({ length: BED * BED }, (_, index) => {
    const along = ((index % BED) - BED / 2) * SAND.cellMetres;
    const across = (Math.floor(index / BED) - BED / 2) * SAND.cellMetres;
    return footprintOffset(along, across, 1);
  }));
}

function gpuStep(bed: Float32Array, weather: SandWeather): Float32Array {
  const slumped = slump(bed, BED, REPOSE_DROP, SAND.slumpRate);
  const blown = blow(bed, BED, weather);
  const pressed = halves(bed.map((height, index) => (slumped[index]! + blown[index]! - height) * weather.keep));
  return halves(slump(pressed, BED, REPOSE_DROP, SAND.slumpRate));
}

function weatherOverFrames(frames: number): SandWeather[] {
  let weatheredAt = 0;
  return Array.from({ length: frames }, (_, frame) => {
    const ticks = weatherTicks((frame + 1) * FRAME_SECONDS - weatheredAt);
    weatheredAt += ticks * SAND.weatherSeconds;
    return weatherFor(ticks, EAST, 1);
  });
}

const deepest = (bed: Float32Array): number => Math.min(...bed);
const total = (bed: Float32Array): number => bed.reduce((sum, height) => sum + height, 0);

test('a print stored in half floats fills back in within its fill time', () => {
  const start = pressedPrint();
  const filled = weatherOverFrames(FOOTPRINT.fillSeconds * 60).reduce(gpuStep, start);
  assert.ok(deepest(filled) > deepest(start) * 0.4, `the print kept ${(deepest(filled) / deepest(start)).toFixed(3)} of its depth`);
});

test('a decay applied every frame would stall in half floats, which is why weather comes in whole ticks', () => {
  const keep = Math.exp(-FRAME_SECONDS / FOOTPRINT.fillSeconds);
  const depth = toHalf(-0.05);
  assert.equal(toHalf(depth * keep), depth);
  assert.ok(weatherOverFrames(59).every((weather) => weather === CALM));
  assert.ok(weatherOverFrames(60).at(-1)!.keep < 1);
});

test('weather comes once a second whatever the frame rate', () => {
  const keptAt = (framesPerSecond: number): number => {
    let weatheredAt = 0;
    let kept = 1;
    for (let frame = 1; frame <= framesPerSecond * 10; frame++) {
      const ticks = weatherTicks(frame / framesPerSecond - weatheredAt);
      weatheredAt += ticks * SAND.weatherSeconds;
      kept *= weatherFor(ticks, EAST, 1).keep;
    }
    return kept;
  };
  assert.ok(Math.abs(keptAt(30) - keptAt(144)) < 1e-12);
  assert.ok(Math.abs(keptAt(30) - Math.exp(-10 / FOOTPRINT.fillSeconds)) < 1e-12);
});

test('the wind moves sand without losing any', () => {
  const random = createRng(3);
  let bed: Float32Array = Float32Array.from({ length: BED * BED }, () => (random() - 0.5) * 0.1);
  const before = total(bed);
  const gust = weatherFor(SAND.weatherBurst, [0.6, 0.8], 1);
  for (let tick = 0; tick < 200; tick++) bed = blow(bed, BED, gust);
  assert.ok(Math.abs(total(bed) - before) < 1e-4, `total moved from ${before} to ${total(bed)}`);
});

test('the wind fills the upwind half of a print first, where blown sand drops over the lip', () => {
  let bed: Float32Array = pressedPrint();
  const wind = weatherFor(1, EAST, 1);
  for (let tick = 0; tick < 60; tick++) bed = blow(bed, BED, wind);
  const row = BED / 2;
  const upwind = Math.min(...Array.from({ length: 4 }, (_, i) => bed[row * BED + BED / 2 - 1 - i]!));
  const downwind = Math.min(...Array.from({ length: 4 }, (_, i) => bed[row * BED + BED / 2 + 1 + i]!));
  assert.ok(upwind > downwind, `upwind half ${upwind.toFixed(4)} vs downwind ${downwind.toFixed(4)}`);
});

test('the wind across a bed is the planet wind seen along the cell axes of that bed', () => {
  const centre: readonly [number, number] = [14000, 14000];
  const wind = windAcrossBed(4, centre);
  assert.ok(Math.abs(Math.hypot(...wind) - 1) < 1e-9);
  const here = sandDirection({ face: 4, x: centre[0], y: centre[1] });
  assert.ok(Math.abs(here[2]) > 0.9);
  assert.deepEqual(windAcrossBed(4, centre), wind);
});

test('rock and grass are left to the slow fade; only loose ground blows', () => {
  assert.equal(weatherFor(1, EAST, 0).spread, 0);
  assert.equal(weatherFor(1, EAST, 0).drift, 0);
  assert.ok(weatherFor(1, EAST, 0).keep < 1);
  assert.equal(weatherFor(0, EAST, 1), CALM);
});
