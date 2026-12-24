import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { createRippleField, RIPPLE, RIPPLE_FLOATS, ringRadius } from '../src/engine/physics/ripples.ts';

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
