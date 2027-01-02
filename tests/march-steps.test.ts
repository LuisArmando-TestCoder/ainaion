/** @central A look through air takes as many steps as its way is long: never longer steps than on the longest way, and none for nothing. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROOTS_LOOK } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { GREAT_CAVE_LOOK } from '../src/engine/gpu/shaders/great-cave.wgsl.ts';
import { marchSteps, marchStepsWgsl } from '../src/engine/math/march-steps.ts';
import { LAND_FOG } from '../src/engine/world/roots/land-fog.ts';
import { SHADERS } from '../verify/shader-sources.ts';

const MARCHES = { crowns: ROOTS_LOOK.rays.march, cave: GREAT_CAVE_LOOK.mist.march, fog: LAND_FOG.march };
const ACROSS_A_ROOM = 8;

test('a step is never longer than on the longest way, and a room takes a third of the steps at most', () => {
  for (const [name, march] of Object.entries(MARCHES)) {
    const longest = march.whole / march.most;
    for (let metres = 0.5; metres <= march.whole; metres += 0.5) assert.ok(metres / marchSteps(metres, march) <= longest + 1e-9, `${name} at ${metres} m`);
    assert.equal(marchSteps(march.whole * 4, march), march.most);
    assert.ok(marchSteps(ACROSS_A_ROOM, march) * 3 <= march.most, name);
  }
});

test('the air of the roots marches by that rule everywhere', () => {
  const air = SHADERS['root mist']!;
  for (const [metres, march] of [['reach', MARCHES.cave], ['far', MARCHES.crowns], ['(leaves - enters) * metres', MARCHES.fog]] as const) assert.ok(air.includes(marchStepsWgsl(metres, march)), metres);
});
