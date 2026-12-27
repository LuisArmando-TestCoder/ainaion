import assert from 'node:assert/strict';
import { test } from 'node:test';
import { highestLevel, nextScale, pixelRatioOf, RENDER_SCALE, startingScale, type RenderScale } from '../src/app/render-scale.ts';

const RETINA = highestLevel(2);

function run(scale: RenderScale, seconds: number, frameSecondsAt: (level: number) => number, ceiling = RETINA): RenderScale {
  let current = scale;
  for (let t = 0; t < seconds; ) {
    const frame = frameSecondsAt(current.level);
    current = nextScale(current, frame, ceiling);
    t += frame;
  }
  return current;
}

test('a GPU that keeps up climbs to the display resolution and stays there', () => {
  const settled = run(startingScale(), 60, () => 1 / 60);
  assert.equal(pixelRatioOf(settled), 2);
});

test('a GPU that cannot keep up drops resolution until frames are fast again', () => {
  const fastBelow = 2;
  const settled = run(startingScale(), 30, (level) => (level > fastBelow ? 1 / 30 : 1 / 60));
  assert.ok(settled.level <= fastBelow + 1);
});

test('a failed attempt to raise resolution is retried less and less often', () => {
  const limit = RENDER_SCALE.startLevel;
  const settled = run(startingScale(), 120, (level) => (level > limit ? 1 / 30 : 1 / 60));
  assert.ok(settled.probeAfter > RENDER_SCALE.firstProbeSeconds);
  assert.ok(settled.level <= limit + 1);
});

test('one slow frame does not change resolution', () => {
  assert.equal(nextScale(startingScale(), 0.2, RETINA).level, RENDER_SCALE.startLevel);
});

test('the scale never exceeds what the display can show', () => {
  assert.equal(pixelRatioOf(run(startingScale(), 60, () => 1 / 120, highestLevel(1))), 1);
});

test('a browser that draws only thirty pictures a second keeps a sharp picture', () => {
  const settled = run(startingScale(), 60, () => 1 / 30);
  assert.equal(pixelRatioOf(settled), 2);
});

test('a GPU that is slow at every size but the smallest stays at the smallest', () => {
  const settled = run(startingScale(), 60, (level) => 1 / 30 + level / 60);
  assert.ok(settled.level <= 1, `level ${settled.level}`);
});

test('a GPU too slow even for the smallest picture never goes back to a large one', () => {
  let current = run(startingScale(), 10, () => 1 / 10);
  for (let frame = 0; frame < 300; frame++) {
    current = nextScale(current, 1 / 10, RETINA);
    assert.equal(current.level, 0);
  }
});
