import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vec3 } from '../src/engine/math/vec3.ts';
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
  assert.equal(field.pack(RIPPLE.lifeSeconds + 0.1, packed), 0);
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
