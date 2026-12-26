import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, dot, mirrorOver, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';

const moved = (m: Float32Array, [x, y, z]: Vec3): Vec3 => [0, 1, 2].map((row) => m[row]! * x + m[4 + row]! * y + m[8 + row]! * z + m[12 + row]!) as unknown as Vec3;

test('the water shows every point as far under itself as it stands over it, straight below', () => {
  const up = normalize([0.3, 0.9, -0.2]);
  const height = 3184.7;
  const mirror = mirrorOver(up, height);
  for (const [aside, over] of [[0, 0], [4, 1.7], [-20, 21], [11, 0.05]] as const) {
    const spot = add(scale(up, height + over), scale(normalize([0.9, -0.3, 0]), aside));
    const seen = moved(mirror, spot);
    assert.ok(Math.abs(dot(seen, up) - (2 * height - dot(spot, up))) < 0.01);
    const across = add(add(seen, scale(spot, -1)), scale(up, dot(spot, up) - dot(seen, up)));
    assert.ok(Math.hypot(...across) < 0.01);
  }
});
