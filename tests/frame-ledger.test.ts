import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aloneSeconds, createFrameLedger, isHeldByProcessor, paceAfter, startingPace, waitedMilliseconds, type SpentTime } from '../src/app/frame-ledger.ts';
import { speedLines } from '../src/app/readout.ts';
import { detailOf, highestLevel, nextScale, pixelRatioOf, startingScale, type RenderScale } from '../src/app/render-scale.ts';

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

type Picture = { readonly frameSeconds: number; readonly spent: SpentTime };

function played(from: RenderScale, seconds: number, pictureAt: (index: number) => Picture, ceiling = highestLevel(1)): RenderScale {
  let scale = from;
  let pace = startingPace;
  for (let index = 0, passed = 0; passed < seconds; index++) {
    const { frameSeconds, spent } = pictureAt(index);
    pace = paceAfter(pace, frameSeconds, spent);
    scale = nextScale(scale, frameSeconds, ceiling, isHeldByProcessor(pace));
    passed += frameSeconds;
  }
  return scale;
}

test('a slow processor does not blur the picture, and a slow card does', () => {
  const settled = (spent: SpentTime): number => pixelRatioOf(played(startingScale(), 20, () => ({ frameSeconds: 0.0929, spent })));
  assert.equal(settled(AT_THE_HOTEL), 1);
  assert.equal(settled({ simulation: 20, drawing: 9, building: 0, steps: 4 }), 0.5);
});

const OVER_THE_SALT_LAKE = { step: 8.8, drawing: 5.4, building: 4.1 } as const;

function overTheSaltLake(index: number): Picture {
  const { step, drawing, building } = OVER_THE_SALT_LAKE;
  const steps = index % 5 < 3 ? 1 : 2;
  const spent = { simulation: steps * step, drawing, building, steps };
  return { frameSeconds: (spent.simulation + drawing + building + 0.8) / 1000, spent };
}

test('pictures with one step and with two taking turns are still held by the processor, and the picture gets sharp again', () => {
  const blurred: RenderScale = { ...startingScale(), level: 0, detailLevel: 0 };
  const settled = played(blurred, 60, overTheSaltLake, highestLevel(2));
  assert.equal(pixelRatioOf(settled), 2);
  assert.equal(detailOf(settled), 0, 'more is drawn while the processor is busy');
  const quick = { frameSeconds: 1 / 60, spent: { simulation: 3, drawing: 3, building: 1, steps: 1 } };
  assert.equal(detailOf(played(settled, 30, () => quick, highestLevel(2))), 1);
});
