import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TECHNIQUES } from '../lint/one-technique.js';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { wavesOfFalls } from '../src/engine/physics/fall-waves.ts';
import { FALL_WAVES } from '../src/engine/world/ripple-params.ts';
import { ringHeight, ringSeconds, RING_LAW, ringSoftly } from '../src/engine/techniques/ring-waves.wgsl.ts';
import { createRippleField, HULL_WAVES, RIPPLE, RIPPLE_FLOATS, ringRadius } from '../src/engine/physics/ripples.ts';

const HERE: Vec3 = [1, 2, 3];

test('a ripple ring grows steadily with its age', () => {
  const field = createRippleField();
  field.add(HERE, 10, 1);
  const [ripple] = field.at(12);
  assert.ok(ripple);
  assert.equal(ringRadius(ripple, 12), 2 * RIPPLE.metresPerSecond);
});

test('ripples die out after their life and stop being drawn', () => {
  const field = createRippleField();
  field.add(HERE, 0, 1);
  const packed = new Float32Array(RIPPLE_FLOATS);
  assert.equal(field.pack(1, packed), 1);
  assert.deepEqual([...packed.slice(0, 5)], [1, 2, 3, 1, 1]);
  assert.equal(field.pack(ringSeconds(RIPPLE.middle, RIPPLE.metresPerSecond) + 0.1, packed), 0);
  assert.ok(packed.every((value) => value === 0));
});

test('only the newest ripples are kept when many things splash at once', () => {
  const field = createRippleField();
  for (let index = 0; index < RIPPLE.smallCapacity + 5; index++) field.add([index, 0, 0], 1, 1);
  const live = field.at(1.5);
  assert.equal(live.length, RIPPLE.smallCapacity);
  assert.equal(live[0]?.position[0], 5);
});

test('the waves of a hull have room of their own and never push out the splashes', () => {
  const field = createRippleField();
  for (let index = 0; index < RIPPLE.smallCapacity; index++) field.add([index, 0, 0], 1, 1);
  for (let index = 0; index < 60; index++) for (const kind of ['push', 'swell'] as const) field.addFromHull(kind, [0, index, 0], 1, 1);
  const kinds = field.at(1.5).map(({ kind }) => kind);
  assert.equal(kinds.filter((kind) => kind === 'ring').length, RIPPLE.smallCapacity);
  assert.equal(kinds.filter((kind) => kind === 'push').length, HULL_WAVES.push.capacity);
  assert.equal(kinds.filter((kind) => kind === 'swell').length, HULL_WAVES.swell.capacity);
  assert.ok(field.pack(1.5, new Float32Array(RIPPLE_FLOATS)) * RIPPLE.floatsEach <= RIPPLE_FLOATS);
});

test('the swells of a moving hull crowd ahead of it and stretch out behind, as a Doppler shift does', () => {
  const field = createRippleField();
  const pace = 2;
  const every = 0.5;
  for (let index = 0; index < 6; index++) field.addFromHull('swell', [0, 0, pace * every * index], every * index, 1);
  const now = every * 6;
  const crests = field.at(now).map((swell) => ({ ahead: swell.position[2] + ringRadius(swell, now), astern: swell.position[2] - ringRadius(swell, now) }));
  const apart = (key: 'ahead' | 'astern'): number => Math.abs(crests[1]![key] - crests[0]![key]);
  const { metresPerSecond } = HULL_WAVES.swell;
  assert.ok(Math.abs(apart('ahead') - (metresPerSecond - pace) * every) < 1e-9);
  assert.ok(Math.abs(apart('astern') - (metresPerSecond + pace) * every) < 1e-9);
});

test('a fall makes longer waves the wider it is and the farther it drops, and never stops making them', () => {
  const [[brook], [river], [high]] = [{ half: 0.6, drop: 3 }, { half: 3, drop: 3 }, { half: 3, drop: 40 }].map((fall) => wavesOfFalls([{ ...fall, foot: HERE }], HERE));
  assert.ok(brook!.size < river!.size && river!.size < high!.size);
  const field = createRippleField();
  field.pour([high!]);
  const packed = new Float32Array(RIPPLE_FLOATS);
  assert.equal(field.pack(1e5, packed), 1);
  assert.deepEqual([...packed.slice(5, 8)], [Math.fround(high!.size), 3, 3]);
});

test('only the falls near the eye send waves, the greatest first, and they push out no splash', () => {
  const falls = Array.from({ length: 20 }, (_, index) => ({ half: index === 19 ? 8 : 0.4, drop: 5, foot: [index, 0, 0] as Vec3 }));
  const waves = wavesOfFalls([...falls, { half: 9, drop: 90, foot: [FALL_WAVES.within + 1, 0, 0] }], [0, 0, 0]);
  assert.equal(waves.length, FALL_WAVES.capacity);
  assert.equal(waves[0]!.wide, 8);
  const field = createRippleField();
  field.add(HERE, 1, 1);
  field.pour(waves);
  assert.equal(field.pack(1, new Float32Array(RIPPLE_FLOATS)), 1 + FALL_WAVES.capacity);
});

test('a round wave thickens with its distance, sinks as one over it, has no spike in its middle and ends before it is cut off', () => {
  const middle = 0.35;
  const [near, far] = [4 * middle * RING_LAW.sinksFrom, 8 * middle * RING_LAW.sinksFrom];
  assert.ok(Math.abs(ringSoftly(far, middle) / ringSoftly(near, middle) - 2) < 0.2);
  assert.ok(Math.abs((ringHeight(near, middle) * near) / (ringHeight(far, middle) * far) - 1) < 0.15);
  assert.equal(ringHeight(0, middle), 1);
  assert.equal(ringHeight(middle * RING_LAW.reaches, middle), 0);
  assert.ok(ringHeight(0.95 * middle * RING_LAW.reaches, middle) < 0.005);
});

test('a shader that draws round waves of its own is rejected', () => {
  const { marks } = TECHNIQUES.ringWaves;
  for (const copy of ['fn ringWave(p: vec2f) {}', 'var<uniform> own: array<Ring, ${RIPPLE_SLOTS}>;', 'slope += sin(away * 120.0) * exp(-away * 3.6);']) assert.ok(marks.some((mark) => mark.test(copy)), copy);
});
