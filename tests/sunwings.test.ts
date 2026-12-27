import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sunwingDrawWgsl, sunwingScatterWgsl } from '../src/engine/gpu/shaders/sunwing.wgsl.ts';
import { layoutOf } from '../src/engine/world/grass-field.ts';
import { firstPlan } from '../src/engine/world/planets/first-planet.ts';
import { SUNWING_FLOATS, SUNWING_LAYER, SUNWINGS, sunwingStrength } from '../src/engine/world/sunwings.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const plan = firstPlan(WORLD_SEED);
const layout = layoutOf(SUNWING_LAYER, plan.recipe.shape.radius);

test('the white butterflies are out by day only and fade in as the sun climbs', () => {
  assert.equal(sunwingStrength(-0.3), 0);
  assert.equal(sunwingStrength(0), 0);
  assert.equal(sunwingStrength(1), 1);
  const morning = sunwingStrength((SUNWINGS.showsAboveSun + SUNWINGS.fullAboveSun) / 2);
  assert.ok(morning > 0 && morning < 1);
});

test('they glow white and are smaller than a hand', () => {
  assert.ok(Math.min(...SUNWINGS.light) > 0.8 * Math.max(...SUNWINGS.light));
  assert.ok(2 * SUNWINGS.wingSpan < 0.2);
});

test('only the shade of the trees decides where they are, in choosing and in drawing', () => {
  for (const wgsl of [sunwingScatterWgsl(plan, layout), sunwingDrawWgsl(plan, layout)]) assert.match(wgsl, /(?<!fn )inRay\(/);
});

test('the scatter writes exactly the floats the draw reads for each of them', () => {
  const fields = /struct Sunwing \{([^}]*)\}/.exec(sunwingScatterWgsl(plan, layout))![1]!.match(/vec4f/g)!;
  assert.equal(fields.length * 4, SUNWING_FLOATS);
});
