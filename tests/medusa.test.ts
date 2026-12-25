import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MEDUSA_BODY } from '../src/engine/gpu/medusa-layout.ts';
import { closestOf, levelFor, MEDUSA_DETAIL, MEDUSA_LEVELS, type MedusaLevel, medusasInView, medusasWatched, packMedusa, sharpnessOf, shownUnder, stepsFor } from '../src/engine/gpu/medusa-pass.ts';
import { MEDUSA_WATER } from '../src/engine/gpu/shaders/medusa-step.wgsl.ts';
import { BELL_GRID, BELL_LAYERS, WING_GRID } from '../src/engine/gpu/shaders/medusa.wgsl.ts';
import { add, anyPerpendicular, distanceBetween, dot, invert, length, lookAt, multiply, nearestOn, normalize, mix, perspectiveReversedInfinite, scale, sidePlanes, sphereTouches, sub, type Vec3 } from '../src/engine/math/index.ts';
import { stridedGridIndices } from '../src/engine/mesh/strided-grid.ts';
import { bodyOf, createMedusaShoal, DAY_SECONDS, darkNear, FIRST_HOME, liftAt, MEDUSA, MEDUSA_DANCE, MEDUSA_FLOCKS, MEDUSA_KINDS, MEDUSA_SHOAL, type MedusaPose, nightCurrentAt, PLANET, squeezeAt, sunDirection } from '../src/engine/world/index.ts';

const MOST_POINTS = { near: 0.52e6, close: 0.7e6 };
const ROUND_ENOUGH = 24;
const COARSEST_PICTURE = 372;
const SHARES = { middle: 0.25, far: 0.07, tiny: 0.02, speck: 0.006 };
const STEP = 1 / 20;
const FASTEST = 3.6;
const LEAST_GAP = 0.3;
const LEAST_BETWEEN_FLOCKS = 12;
const CHARACTER_TALL = 1.8;
const HOME: Vec3 = scale(FIRST_HOME, PLANET.radius);
const hills = ([x, , z]: Vec3): number => PLANET.radius + 6 + 5 * Math.sin(x * 9) * Math.cos(z * 7);
const newShoal = (seconds: number) => createMedusaShoal(MEDUSA_FLOCKS, { skyline: hills, closed: [] }, HOME, seconds);


test('the bell squeezes faster than it opens, and rises while it squeezes', () => {
  const beats = Array.from({ length: 1000 }, (_, index) => index / 1000);
  const fullest = beats.reduce((best, beat) => (squeezeAt(beat) > squeezeAt(best) ? beat : best));
  assert.ok(fullest < 0.35);
  assert.ok(liftAt(MEDUSA.squeezed + 0.1) > liftAt(MEDUSA.squeezed - 0.1));
  assert.ok(Math.abs(squeezeAt(0.999) - squeezeAt(1.001)) < 1e-3);
});

test('any first few threads stand evenly around the bell', () => {
  const places = Array.from({ length: MEDUSA_LEVELS.far.threads }, (_, index) => ((index * MEDUSA.threadStride) % MEDUSA.threads) / MEDUSA.threads).sort();
  const widest = places.reduce((gap, place, index) => Math.max(gap, (places[index + 1] ?? places[0]! + 1) - place), 0);
  assert.ok(widest < 0.12, `a gap of ${widest}`);
  assert.equal(new Set(Array.from({ length: MEDUSA.threads }, (_, index) => (index * MEDUSA.threadStride) % MEDUSA.threads)).size, MEDUSA.threads);
});

test('a farther medusa uses the corners of the near one, reaches the same edge and costs a fraction', () => {
  const pointsOf = ({ bell, wing, threads, motes }: MedusaLevel): number => {
    assert.ok([BELL_GRID.along % bell[0], BELL_GRID.across % bell[1], WING_GRID.along % wing[0], WING_GRID.across % wing[1]].every((left) => left === 0));
    return stridedGridIndices(BELL_GRID, ...bell).length * BELL_LAYERS * 2 + stridedGridIndices(WING_GRID, ...wing).length * MEDUSA.arms * MEDUSA.wings + threads * 146 + motes * 4;
  };
  const lastCorner = (WING_GRID.along + 1) * (WING_GRID.across + 1) - 1;
  for (const name of ['close', 'near'] as const) assert.ok(pointsOf(MEDUSA_LEVELS[name]) < MOST_POINTS[name], `${name}: ${pointsOf(MEDUSA_LEVELS[name])} points`);
  for (const name of ['middle', 'far', 'tiny', 'speck'] as const) {
    assert.equal(stridedGridIndices(WING_GRID, ...MEDUSA_LEVELS[name].wing).reduce((most, corner) => Math.max(most, corner)), lastCorner);
    assert.ok(pointsOf(MEDUSA_LEVELS[name]) < SHARES[name] * pointsOf(MEDUSA_LEVELS.near), `${name}: ${pointsOf(MEDUSA_LEVELS[name])} points`);
  }
  assert.deepEqual([0.3, 0.1, 0.04, 0.02, 0.01].map(levelFor), ['near', 'middle', 'far', 'tiny', 'speck']);
});

test('the strands take short steps, however long the frame', () => {
  for (const passed of [1 / 240, 1 / 60, 1 / 20, 0.3]) assert.ok(passed / stepsFor(passed) <= MEDUSA_WATER.longestStep + 1e-9);
  assert.equal(stepsFor(0), 0);
  assert.ok(MEDUSA_DETAIL.settleSeconds > 0);
});

test('through a whole day the flocks stay in the dark, over the ground, slow, and clear of each other', () => {
  const shoal = newShoal(0);
  let before: readonly MedusaPose[] = shoal.poses(1);
  for (let index = 1; index * STEP < DAY_SECONDS; index++) {
    const seconds = index * STEP;
    shoal.step(HOME, seconds);
    const poses = shoal.poses(1);
    const bodies = poses.map(({ at, axis }, slot) => bodyOf(shoal.medusas[slot]!, at, axis));
    poses.forEach((pose, slot) => {
      const isInSight = distanceBetween(pose.at, HOME) < MEDUSA_SHOAL.outOfSight - 20;
      assert.ok(!isInSight || distanceBetween(pose.at, before[slot]!.at) / STEP < FASTEST, `medusa ${slot} raced at ${seconds}`);
      assert.ok(Math.abs(dot(pose.axis, pose.side)) < 1e-6 && Math.abs(length(pose.axis) - 1) < 1e-6);
    });
    before = poses;
    if (index % 5 !== 0) continue;
    const sun = sunDirection(seconds);
    const middles = MEDUSA_FLOCKS.map((_, flock) => shoal.middleOf(flock));
    middles.forEach((middle, flock) => middles.slice(flock + 1).forEach((other) => assert.ok(distanceBetween(middle, other) > LEAST_BETWEEN_FLOCKS, `two flocks met at ${seconds}`)));
    bodies.forEach((body, slot) => {
      assert.equal(shownUnder(body.from, sun), 1, `medusa ${slot} met the day at ${seconds}`);
      assert.ok(length(body.to) > hills(normalize(body.to)), `medusa ${slot} dragged on the ground at ${seconds}`);
      bodies.slice(slot + 1).forEach((other) => {
        if (distanceBetween(body.from, other.from) > 6) return;
        const gap = Math.min(...[0, 0.25, 0.5, 0.75, 1].map((share) => mix(body.from, body.to, share)).map((point) => distanceBetween(point, nearestOn(other, point)))) - body.radius - other.radius;
        assert.ok(gap > LEAST_GAP, `medusa ${slot} came within ${gap} metres at ${seconds}`);
      });
    });
  }
});

test('every kind has one flock of nine, each medusa about as tall as the character, and all of them fit on the graphics card', () => {
  assert.deepEqual(MEDUSA_FLOCKS.map(([first]) => first!.kind).sort(), Object.keys(MEDUSA_KINDS).sort());
  for (const flock of MEDUSA_FLOCKS) {
    assert.equal(flock.length, 9);
    for (const { kind, radius } of flock) {
      assert.equal(kind, flock[0]!.kind);
      const tall = radius * (MEDUSA_KINDS[kind].tall + MEDUSA_KINDS[kind].armsLong);
      assert.ok(tall > CHARACTER_TALL * 0.8 && tall < CHARACTER_TALL * 1.2, `${kind} is ${tall} metres tall`);
    }
  }
  assert.ok(MEDUSA_FLOCKS.flat().length <= MEDUSA.mostShown);
});

test('the flocks come to whoever watches from the night, and wait at its edge for whoever is in the day', () => {
  const night = scale(sunDirection(100), -hills(scale(sunDirection(100), -1)));
  const shoal = newShoal(0);
  for (let seconds = STEP; seconds < 100; seconds += STEP) shoal.step(night, seconds);
  MEDUSA_FLOCKS.forEach((_, flock) => assert.ok(distanceBetween(shoal.middleOf(flock), night) < 90, `flock ${flock} stayed away`));
  const sun = sunDirection(0);
  assert.ok(dot(darkNear(normalize(add(sun, [0.1, 0, 0])), sun), sun) <= MEDUSA_DANCE.darkEnough + 1e-9);
});

test('a flock left behind is only ever carried where nobody can see it', () => {
  const shoal = newShoal(0);
  const away = scale(normalize(add(FIRST_HOME, [0.9, 0.2, 0.7])), PLANET.radius);
  let before = MEDUSA_FLOCKS.map((_, flock) => shoal.middleOf(flock));
  let carried = 0;
  for (let seconds = STEP; seconds < 60; seconds += STEP) {
    shoal.step(away, seconds, [HOME]);
    const middles = MEDUSA_FLOCKS.map((_, flock) => shoal.middleOf(flock));
    middles.forEach((middle, flock) => {
      if (distanceBetween(middle, before[flock]!) < 5) return;
      carried += 1;
      for (const eye of [away, HOME]) for (const place of [middle, before[flock]!]) assert.ok(distanceBetween(eye, place) > MEDUSA_SHOAL.outOfSight - 10);
    });
    before = middles;
  }
  assert.ok(carried <= MEDUSA_FLOCKS.length);
});

test('the night current neither piles up nor runs out anywhere, and is slower than a medusa', () => {
  const nudge = 0.01;
  for (const place of [[10, 420, 33], [-300, 260, 71], [92, -80, 470]] as const) {
    const slope = [0, 1, 2].reduce((sum, axis) => {
      const [ahead, behind] = [nudge, -nudge].map((by) => nightCurrentAt(place.map((value, index) => value + (index === axis ? by : 0)) as unknown as Vec3, 50)[axis]!) as [number, number];
      return sum + (ahead - behind) / (2 * nudge);
    }, 0);
    assert.ok(Math.abs(slope) < 1e-6);
    assert.ok(length(nightCurrentAt(place, 50)) < MEDUSA_DANCE.fastest);
  }
});

const lookingAt = (camera: Vec3, target: Vec3, poses: readonly MedusaPose[], up: Vec3) => {
  const viewProjection = multiply(perspectiveReversedInfinite(1, 1.2, 0.05), lookAt(camera, target, up));
  return { viewProjection, inverseViewProjection: invert(viewProjection), camera, medusas: poses, sun: sunDirection(0), seconds: 0, window: undefined };
};

test('a medusa is moved and drawn only while the player or a portal looks its way', () => {
  const shoal = newShoal(0);
  const poses = shoal.poses(1);
  const middle = shoal.middleOf(0);
  const camera = sub(middle, scale(normalize(middle), 14));
  const aside = anyPerpendicular(normalize(middle));
  const nudged = add(middle, [1, 0, 0]);
  const towards = lookingAt(camera, nudged, poses, aside);
  const awayFrom = lookingAt(camera, sub(scale(camera, 2), nudged), poses, aside);
  assert.ok(medusasInView(shoal.medusas, towards).length > 0);
  assert.equal(medusasWatched(shoal.medusas, awayFrom).size, 0);
  const window = { portal: 0, share: 0.5, region: { left: 0, top: 0, right: 1, bottom: 1 }, beyond: towards } as never;
  assert.deepEqual([...medusasWatched(shoal.medusas, { ...awayFrom, window })], medusasInView(shoal.medusas, towards).map(({ slot }) => slot));
  const byDay = { ...towards, sun: normalize(middle) };
  assert.equal(medusasInView(shoal.medusas, byDay).length, 0);
});

test('only the medusa that is near and looked at has the finest body, and nothing out of sight or far away does', () => {
  const medusa = { ...MEDUSA_FLOCKS[0]![0]!, radius: 0.33 };
  const poseAt = (at: Vec3): MedusaPose => ({ at, axis: [0, 1, 0], side: [1, 0, 0], bend: [0, 0, 0], beat: 0, presence: 1 });
  const closestAmong = (places: readonly Vec3[]): number | undefined => {
    const view = lookingAt([0, 480, 0], [0, 480, -10], places.map(poseAt), [0, 1, 0]);
    const shoal = places.map(() => medusa);
    return closestOf(shoal, medusasInView(shoal, view), view);
  };
  assert.equal(closestAmong([[0, 480, -6], [0, 480, -2.5], [1, 480, -4]]), 1);
  assert.equal(closestAmong([[1.6, 480, -2.8], [0, 480, -3]]), 1);
  assert.equal(closestAmong([[0, 480, 2]]), undefined);
  assert.equal(closestAmong([[0, 480, -9]]), undefined);
  const { close } = MEDUSA_LEVELS;
  assert.deepEqual([close.bell, close.wing], [[1, 1], [1, 1]]);
});

test('in the coarsest picture a medusa within a few metres still has a round bell', () => {
  for (const metres of [1, 2, 3, 6]) {
    const [, around] = MEDUSA_LEVELS[levelFor((0.33 / metres) * sharpnessOf(COARSEST_PICTURE))].bell;
    assert.ok(BELL_GRID.across / around >= ROUND_ENOUGH, `${BELL_GRID.across / around} sides at ${metres} metres`);
  }
});

test('a part of the screen holds only what shows in that part', () => {
  const { viewProjection } = lookingAt([0, 0, 10], [0, 0, 0], [], [0, 1, 0]);
  const left = sidePlanes(viewProjection, { left: 0, top: 0, right: 0.5, bottom: 1 });
  const right = sidePlanes(viewProjection, { left: 0.5, top: 0, right: 1, bottom: 1 });
  const seenIn = (planes: ReturnType<typeof sidePlanes>, at: Vec3): boolean => sphereTouches(planes, at, 0.1);
  const aside = [[-2, 0, 0], [2, 0, 0]] as const;
  assert.notEqual(seenIn(left, aside[0]), seenIn(left, aside[1]));
  assert.ok(aside.every((at) => seenIn(left, at) !== seenIn(right, at) && seenIn(sidePlanes(viewProjection), at)));
});

test('a packed medusa stays in its own slot, and its beat runs forward through the turn of a beat', () => {
  const packed = new Float32Array(MEDUSA_BODY.floats * 2).fill(7);
  const pose: MedusaPose = { at: [0, 480, 0], axis: [0, 1, 0], side: [1, 0, 0], bend: [0.1, 0, 0.2], beat: 3.01 };
  packMedusa(MEDUSA_FLOCKS[0]![0]!, pose, { ...pose, beat: 2.99 }, { seconds: 9, passed: 1 / 60, sun: [0, -1, 0] }, packed, 0);
  assert.ok(packed.subarray(MEDUSA_BODY.floats).every((value) => value === 7));
  assert.ok(packed.every(Number.isFinite));
  assert.ok(packed[MEDUSA_BODY.offsets['wasPlace']! + 3]! < packed[MEDUSA_BODY.offsets['axis']! + 3]!);
});

test('no strand reaches past the ball that decides whether a medusa is in view', () => {
  for (const kind of Object.values(MEDUSA_KINDS)) assert.ok(Math.max(kind.armsLong, kind.threadsLong) + 1 < MEDUSA.farthestReach + MEDUSA.hangs);
});
