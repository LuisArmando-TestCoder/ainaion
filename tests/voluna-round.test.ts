import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rootSpace } from '../src/engine/world/roots/root-space.ts';
import { plainAt, intoWall } from '../src/engine/world/roots/gorge.ts';
import { FAR_PLAIN, SALAR } from '../src/engine/world/roots/salar.ts';
test('the frame of Voluna goes round the whole ball, its plain is level to a crust of salt at the edge of the drawn land, and the rift is shut at both ends', () => {
  const s = rootSpace({ foot: [0, 420, 0], inward: [0, 0, 1] });
  for (const at of [[0, 0, 0], [500, 160, 800], [1200, 167, 900], [1500, 10, -1400], [2500, 167, 100], [3000, 167, 3000], [-9000, 167, 4000], [100, 167, 14000]] as const) {
    const back = s.localOf(s.worldOf(at));
    assert.ok(Math.hypot(back[0] - at[0], back[1] - at[1], back[2] - at[2]) < 0.01, `${at} -> ${back}`);
  }
  assert.equal(s.holds(s.worldOf([3000, 168, 3000])), false);
  s.stay(true);
  assert.equal(s.holds(s.worldOf([3000, 168, 3000])), true);
  assert.equal(s.holds([0, 420, 0]), false);
  for (const [x, z] of [[519, 0], [-519, 300], [0, 859], [100, -559], [400, 840]]) assert.ok(Math.abs(plainAt(x, z) - FAR_PLAIN) <= SALAR.crustRises, `${x} ${z} ${plainAt(x, z)}`);
  assert.ok(intoWall(0, 100, 830) > 60 && intoWall(0, 100, -520) > 60 && intoWall(0, 100, 100) < -100);
});
