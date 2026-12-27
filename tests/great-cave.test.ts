/** @central The great cave holds together: its vine is gentle enough to walk down and its passage stays open to the old caves. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { greatAir } from '../src/engine/world/roots/great-cave.ts';
import { greatFloor, passageAt, planRoots } from '../src/engine/world/index.ts';

const STEEPEST_WALK = Math.tan(Math.PI / 4);
const HEAD = 1.8;
const STRIDES = 6;
const { descent, pass } = planRoots();

test('the vine swirls down into the cave gently enough to walk, whatever its steps', () => {
  const climbs = descent.points.slice(STRIDES).flatMap(({ at }, index) => {
    const before = descent.points[index]!.at;
    const metres = Math.hypot(at[0] - before[0], at[2] - before[2]);
    return metres > 0 ? [Math.abs(at[1] - before[1]) / metres] : [];
  });
  assert.ok(Math.max(...climbs) < STEEPEST_WALK * 0.75, `it climbs ${Math.max(...climbs).toFixed(2)} m a metre`);
});

test('from the foot of the vine to the old caves the floor is gentle and there is air over the head', () => {
  for (let z = descent.points.at(-1)!.at[2]; z < pass[2] - 2; z += 1) {
    const { x } = passageAt(z);
    const floor = greatFloor(x, z);
    assert.ok(greatAir(x, floor + HEAD, z) > 0, `shut at ${z.toFixed(0)}`);
    assert.ok(Math.abs(greatFloor(passageAt(z + 1).x, z + 1) - floor) < STEEPEST_WALK, `a step at ${z.toFixed(0)}`);
  }
});
