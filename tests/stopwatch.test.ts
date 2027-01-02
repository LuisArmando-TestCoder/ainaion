import assert from 'node:assert/strict';
import { test } from 'node:test';
import { speedLines } from '../src/app/readout.ts';
import { costsOf, settledCosts } from '../src/engine/gpu/stopwatch.ts';

test('passes of one part add up, and a clock that runs backwards costs nothing', () => {
  const ticks = new BigUint64Array([0n, 2_000_000n, 5_000_000n, 6_500_000n, 9_000_000n, 8_000_000n]);
  assert.deepEqual(costsOf(['sky', 'sky', 'trees'], ticks), { sky: 3.5, trees: 0 });
});

test('passes that run side by side add up to the time the card was busy, not more', () => {
  const ticks = new BigUint64Array([0n, 6_000_000n, 1_000_000n, 8_000_000n, 2_000_000n, 7_000_000n, 9_000_000n, 10_000_000n]);
  assert.deepEqual(costsOf(['trees', 'sky', 'fog', 'finish'], ticks), { trees: 6, sky: 2, fog: 0, finish: 1 });
});

test('a cost settles towards the latest frame, starts at its first value and goes once its part is no longer drawn', () => {
  assert.deepEqual(settledCosts({ sky: 4, portal: 2 }, { sky: 8, trees: 3 }, 0.25), { sky: 5, trees: 3 });
});

test('the readout names the whole cost on the graphics card and then its dearest parts', () => {
  const stats = { frameSeconds: 0.016, width: 1280, height: 720, triangles: 5000, spent: { simulation: 82, drawing: 8, building: 1, steps: 4 }, partCosts: { sky: 2, trees: 5, sand: 0.01 } };
  const lines = speedLines(stats, 0.016);
  assert.deepEqual(lines.slice(-3), ['7.0 ms carta graphic', '5.0 ms arbores', '2.0 ms celo']);
  assert.equal(speedLines({ ...stats, partCosts: {} }, 0.016).length, 8);
});
