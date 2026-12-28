/** @central Holds that the rift never vanishes as eyes rise: the land closes over its edges only up to its mouth, the mouth is where the stone is really open, and before the stone is left out the same mouth is painted on the land. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SEEN_UNTIL, volunaAt } from '../src/engine/world/index.ts';
import { GORGE } from '../src/engine/world/roots/gorge.ts';
import { ROOTS_LOOK } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { crossesAt, crossingRoots, MOUTH, offMouth } from '../src/engine/world/roots/rift-mouth.ts';
import { shapeRoots } from '../src/engine/world/roots/root-shape.ts';
import { LAND_CLOSES } from '../src/engine/world/roots/surface-light.ts';
import { SHADERS } from '../verify/shader-sources.ts';

test('the mouth is open to the sky inside, and firm land outside', () => {
  const { stone } = shapeRoots();
  for (let z = -200; z <= 500; z += 50) for (let x = -260; x <= 260; x += 20) {
    const off = offMouth(x, z);
    if (off > 30) assert.ok(stone(x, GORGE.rim - 16, z) > 0, `${x} ${z} is no firm land`);
    if (off < -40 && crossesAt(x, z) === 0) assert.ok(stone(x, GORGE.rim + 12, z) < 0, `${x} ${z} is shut`);
  }
});

test('the land closes over the edges first and over the mouth only from much higher, when the paint takes over', () => {
  assert.ok(MOUTH.closes[0] > 2 * LAND_CLOSES.until);
  assert.equal(SEEN_UNTIL, MOUTH.closes[1]);
  assert.ok(MOUTH.over > GORGE.half + GORGE.swells.by + GORGE.wanders.by);
  assert.match(SHADERS['closing root mist']!, /return min\(land, \(offMouth\(spot\)/);
});

test('the paint of the mouth lies on the land of the planet at every height, with the roots that cross it', () => {
  const { grounds = [] } = volunaAt({ up: [0, 1, 0], inward: [0, 0, 1], across: [1, 0, 0] });
  assert.deepEqual(grounds.slice(-2).map(({ where }) => where.called), ['inRiftMouth', 'onCrossingRoot']);
  assert.ok(crossingRoots().length > 5 && crossingRoots().length <= MOUTH.crossing.most, `${crossingRoots().length}`);
});

test('stone is left to the land only where the look itself passes through that land, so no gap opens along the lip', () => {
  assert.match(SHADERS['stone roots']!, /landCovers\(entered, metresInBox\(entered\)/);
  assert.doesNotMatch(SHADERS['stone roots']!, /landCovers\(in\.local\.xz/);
});

test('the paint of the mouth ends before the land fades in over the lip, so the lip is never coloured like haze', () => {
  assert.ok(MOUTH.painted[1] <= MOUTH.lip - LAND_CLOSES.fadesOver / MOUTH.steep);
});

test('the far plain is not painted over stone of the lip once the land closes there, so no pale line is left between them', () => {
  assert.ok(ROOTS_LOOK.fromAbove.plainFrom[0] >= MOUTH.lip);
  assert.match(SHADERS['closing root mist']!, /toPlain \*= \(1\.0 - shines\) \* isOpened \* offLip;/);
});
