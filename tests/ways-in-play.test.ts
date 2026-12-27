import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import type { PortalPair } from '../src/engine/world/portal.ts';
import { wayInPlay } from '../src/engine/world/ways-in-play.ts';

const wayAt = (origin: Vec3): PortalPair => ({ near: { origin }, far: { origin: [origin[0], origin[1] + 5000, origin[2]] } }) as unknown as PortalPair;
const ahead = wayAt([0, 0, 40]);
const behind = wayAt([0, 0, -6]);
const looking = { here: [0, 0, 0] as Vec3, eye: [0, 2, -3] as Vec3, target: [0, 2, 10] as Vec3 };

test('the way before the eyes is looked through, not a nearer one behind the back', () => {
  assert.equal(wayInPlay([behind, null, ahead], looking), ahead);
});

test('a way close enough to step through is looked through wherever the eyes look', () => {
  const touching = wayAt([0, 0, -2]);
  assert.equal(wayInPlay([touching, ahead], looking), touching);
});

test('with nothing before the eyes the nearest way is looked through, and none when none is open', () => {
  const aside = wayAt([300, 0, 0]);
  assert.equal(wayInPlay([aside, behind], looking), behind);
  assert.equal(wayInPlay([null], looking), null);
});
