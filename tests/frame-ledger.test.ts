import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aloneSeconds, createFrameLedger, waitedMilliseconds } from '../src/app/frame-ledger.ts';
import { speedLines } from '../src/app/readout.ts';
import { cardSeconds, highestLevel, nextScale, pixelRatioOf, startingScale } from '../src/app/render-scale.ts';

const AT_THE_HOTEL = { simulation: 82, drawing: 9, building: 0, steps: 4 } as const;

test('every step of a slow picture is counted, and a new picture begins at nothing', () => {
  const ledger = createFrameLedger(() => 20);
  for (let step = 0; step < 4; step++) ledger.spend('simulation', () => {});
  ledger.spend('drawing', () => {});
  ledger.close();
  assert.deepEqual(ledger.last(), { simulation: 80, drawing: 20, building: 0, steps: 4 });
  ledger.close();
  assert.equal(ledger.last().simulation, 0);
});

test('the times the readout names add up to the whole picture', () => {
  const frameSeconds = 0.0929;
  const lines = speedLines({ frameSeconds, width: 636, height: 406, triangles: 1, spent: AT_THE_HOTEL, partCosts: {} }, frameSeconds);
  const named = lines.filter((line) => / ms (de|al) (?!imagine)/.test(line)).map(parseFloat);
  assert.equal(named.length, 4);
  assert.ok(Math.abs(named.reduce((sum, each) => sum + each, 0) - frameSeconds * 1000) < 0.2, lines.join(', '));
  assert.ok(Math.abs(waitedMilliseconds(92.9, AT_THE_HOTEL) - 1.9) < 1e-9);
});

test('steps that only catch up with a slow card are not held against the processor', () => {
  assert.ok(aloneSeconds({ simulation: 24, drawing: 8, building: 0, steps: 3 }) < 0.02);
  assert.ok(Math.abs(aloneSeconds(AT_THE_HOTEL) - 0.091) < 1e-9);
});

test('a slow processor does not blur the picture, and a slow card does', () => {
  const settled = (frameSeconds: number, alone: number): number => {
    let scale = startingScale();
    for (let seconds = 0; seconds < 20; seconds += frameSeconds) scale = nextScale(scale, cardSeconds(frameSeconds, alone), highestLevel(1));
    return pixelRatioOf(scale);
  };
  assert.equal(settled(0.0929, 0.091), 1);
  assert.equal(settled(0.0929, 0.02), 0.5);
});
