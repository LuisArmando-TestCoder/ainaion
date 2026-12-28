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

type Place = (level: number) => number;

const DISPLAY_SECONDS = 1 / 60;
const FULL_DETAIL_WITHIN_SECONDS = 95;
const BASELINE_PACE_WITHIN_SECONDS = 25;
const VISITS_SECONDS = Array.from({ length: 60 }, (_, index) => 5 + index * 2.5);

function placeOf(fixedMilliseconds: number, perPixelMilliseconds: number): Place {
  return (level) => Math.max(DISPLAY_SECONDS, (fixedMilliseconds + perPixelMilliseconds * RENDER_SCALE.levels[level]! ** 2) / 1000);
}

const LIGHT = placeOf(4, 2);
const MEADOW = placeOf(12, 7);
const HEAVY_PLACES = { 'slow at every detail': placeOf(28, 8), 'slow at high detail': placeOf(12, 20) };

function withHitches(place: Place, everySeconds: number, hitchSeconds: number): Place {
  let sinceHitch = 0;
  return (level) => {
    const frame = sinceHitch >= everySeconds ? hitchSeconds : place(level);
    sinceHitch = sinceHitch >= everySeconds ? 0 : sinceHitch + frame;
    return frame;
  };
}

function framesPerSecond(scale: RenderScale, seconds: number, place: Place): number {
  let frames = 0;
  run(scale, seconds, (level) => {
    frames++;
    return place(level);
  });
  return frames / seconds;
}

for (const [name, heavy] of Object.entries(HEAVY_PLACES)) {
  test(`a light place after one ${name} comes back to full detail, however long the visit`, () => {
    for (const visitSeconds of VISITS_SECONDS) {
      const left = run(run(startingScale(), 40, LIGHT), visitSeconds, heavy);
      const back = run(left, FULL_DETAIL_WITHIN_SECONDS, LIGHT);
      assert.equal(back.level, RETINA, `after ${visitSeconds} s, level ${back.level}`);
      assert.equal(back.slowFrom, RENDER_SCALE.slowFrameSeconds);
    }
  });

  test(`the meadow after a place ${name} runs as fast as before, however long the visit`, () => {
    const before = run(startingScale(), 40, MEADOW);
    const baseline = framesPerSecond(before, 60, MEADOW);
    for (const visitSeconds of VISITS_SECONDS) {
      const back = run(run(before, visitSeconds, heavy), BASELINE_PACE_WITHIN_SECONDS, MEADOW);
      const pace = framesPerSecond(back, 60, MEADOW);
      assert.ok(pace > baseline * 0.97, `after ${visitSeconds} s, ${pace} pictures a second where there were ${baseline}`);
    }
  });
}

test('a hitch every second or every few seconds does not pin the detail low', () => {
  for (const everySeconds of [1, 2, 4]) {
    const settled = run({ ...startingScale(), level: 1 }, 45, withHitches(LIGHT, everySeconds, 0.05));
    assert.equal(settled.level, RETINA, `a hitch every ${everySeconds} s`);
  }
});

test('a place where one frame in eight is slow is not taken for calm', () => {
  let frame = 0;
  const settled = run({ ...startingScale(), level: 1 }, 60, () => (++frame % 8 === 0 ? 1 / 30 : 1 / 60));
  assert.equal(settled.level, 1);
});

test('a raise that holds brings the wait before the next one back to the shortest', () => {
  const waited = { ...startingScale(), level: 1, probeAfter: RENDER_SCALE.longestProbeSeconds };
  const raised = run(waited, RENDER_SCALE.longestProbeSeconds + 1, LIGHT);
  assert.equal(raised.level, 2);
  assert.equal(raised.probeAfter, RENDER_SCALE.longestProbeSeconds);
  assert.equal(run(raised, RENDER_SCALE.raiseHoldsSeconds, LIGHT).probeAfter, RENDER_SCALE.firstProbeSeconds);
});

test('a browser held to thirty pictures a second keeps its sharp picture through hitches', () => {
  const thirty = withHitches(() => 1 / 30, 3, 0.06);
  let current = run(startingScale(), 60, thirty);
  let blurredFrames = 0;
  for (let frame = 0; frame < 9000; frame++) {
    current = nextScale(current, thirty(current.level), RETINA);
    if (current.level < RETINA) blurredFrames++;
    assert.ok(current.level >= RETINA - RENDER_SCALE.paceTrial.levelsDown, `level ${current.level}`);
  }
  assert.ok(blurredFrames < 100, `${blurredFrames} of 9000 frames were less sharp`);
});

const MEADOW_AT_TWENTY_FOUR = placeOf(6, 4.5);

function assertDetailGivesWay(left: RenderScale, meadow: Place): void {
  const settled = run({ ...left, level: RETINA }, 25, meadow);
  assert.equal(settled.slowFrom, RENDER_SCALE.slowFrameSeconds);
  const pace = framesPerSecond(settled, 60, meadow);
  assert.ok(pace > 50, `${pace} pictures a second`);
}

test('after a garden at thirty milliseconds, a meadow at twenty-four lowers the detail again', () => {
  assert.equal(MEADOW_AT_TWENTY_FOUR(RETINA), 0.024);
  const garden = run(startingScale(), 90, () => 0.03);
  assert.ok(garden.slowFrom > 0.03);
  assertDetailGivesWay(garden, MEADOW_AT_TWENTY_FOUR);
  assertDetailGivesWay(run(garden, 20, () => DISPLAY_SECONDS), MEADOW_AT_TWENTY_FOUR);
});

test('uneven frames of twenty-one to thirty milliseconds still lower the detail after a garden', () => {
  const unevenness = [21, 30, 22, 24, 29].map((milliseconds) => milliseconds / 24);
  let frame = 0;
  const uneven: Place = (level) => Math.max(DISPLAY_SECONDS, MEADOW_AT_TWENTY_FOUR(level) * unevenness[frame++ % unevenness.length]!);
  assertDetailGivesWay(run(startingScale(), 90, () => 0.03), uneven);
});

test('after a place just past the slow limit, a meadow that keeps up is held to the usual limit again', () => {
  const left = run(startingScale(), 60, () => 0.0205);
  assert.ok(left.slowFrom > RENDER_SCALE.slowFrameSeconds);
  assert.equal(run(left, 2 * RENDER_SCALE.paceReview.seconds, () => 0.019).slowFrom, RENDER_SCALE.slowFrameSeconds);
});

test('a slow start on a busy computer does not leave a slow meadow at full detail', () => {
  const meadowAtFullDetail = placeOf(6, 7.5);
  for (const busyMilliseconds of [22, 26, 30, 34]) {
    for (const busySeconds of [2, 10, 20, 60]) {
      const started = run(startingScale(), busySeconds, () => busyMilliseconds / 1000);
      const meadow = run(started, 75, meadowAtFullDetail);
      const pace = framesPerSecond(meadow, 60, meadowAtFullDetail);
      assert.ok(pace > 50, `${busySeconds} s at ${busyMilliseconds} ms, then ${pace} pictures a second`);
    }
  }
});
