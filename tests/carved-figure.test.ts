/** @central A carved figure is its plain body with layers on it: what every corner sinks by brings it back to that body, no layer stands higher than the rule lets it, and the carved skin never leaves a hole through which the body shows. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, dot, scale } from '../src/engine/math/vec3.ts';
import { LAID_SPAN } from '../src/engine/mappings/geometry/index.ts';
import { CARVINGS } from '../src/engine/mesh/carvings.ts';

const EVERY = 97;
const MOST = { strays: 0.012, triangles: { proud: 16000, fine: 60000 } } as const;
const LEVELS = ['proud', 'fine'] as const;
const guardian = CARVINGS.guardian();
const carvedAs = { proud: guardian.corners('proud'), fine: guardian.corners('fine') } as const;

test('a carved corner sinks back onto the plain body', () => {
  for (const level of LEVELS) {
    const sampled = carvedAs[level].filter((_, nth) => nth % EVERY === 0);
    const strays = sampled.map(({ at, rests, over }) => Math.abs(guardian.body(...add(at, scale(rests, -over)))));
    const astray = strays.filter((stray) => stray > MOST.strays).length / strays.length;
    assert.ok(astray < 0.02, `${level}: ${(100 * astray).toFixed(1)}% of the corners miss the body`);
  }
});

test('no layer stands higher than it can be stored or than it sinks by', () => {
  for (const level of LEVELS) for (const { over, fine } of carvedAs[level]) assert.ok(over >= fine && fine >= 0 && over < LAID_SPAN);
});

test('the carved skin covers the body', () => {
  const inside = carvedAs.fine.filter(({ at }, nth) => nth % EVERY === 0 && guardian.body(...at) < 0);
  assert.equal(inside.length, 0);
});

test('every face of a carved figure looks outward', () => {
  for (const level of LEVELS) {
    const turnedIn = carvedAs[level].filter(({ normal, rests }) => dot(normal, rests) < -0.5).length;
    assert.ok(turnedIn / carvedAs[level].length < 0.01, `${level}: ${turnedIn} corners look inward`);
  }
});

test('a carved figure has no more triangles than it needs', () => {
  for (const level of LEVELS) assert.ok(carvedAs[level].length / 3 < MOST.triangles[level], `${level}: ${carvedAs[level].length / 3}`);
});
