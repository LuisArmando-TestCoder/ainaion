import { firstPlan } from '../src/engine/world/planets/first-planet.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIREFLY_FLOATS, FIREFLY_LAYER, FIREFLIES, fireflyLightAt, fireflyStrength } from '../src/engine/world/fireflies.ts';
import { fireflyDrawWgsl, fireflyScatterWgsl } from '../src/engine/gpu/shaders/firefly.wgsl.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';
import { layoutOf } from '../src/engine/world/grass-field.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';

test('fireflies are out at night, gone by day and fade in through dusk', () => {
  assert.equal(fireflyStrength(0.6), 0);
  assert.equal(fireflyStrength(-0.5), 1);
  const dusk = fireflyStrength((FIREFLIES.showsBelowSun + FIREFLIES.fullBelowSun) / 2);
  assert.ok(dusk > 0 && dusk < 1);
});

test('gardens hold several times more fireflies than open ground', () => {
  assert.ok(FIREFLIES.gardenShare > FIREFLIES.share * 3);
  assert.ok(FIREFLIES.gardenShare <= 1);
});

test('they fly between knee and reach height and glow warm, red over green over blue', () => {
  assert.ok(FIREFLIES.lowestMetres > 0 && FIREFLIES.highestMetres < 3);
  const [red, green, blue] = FIREFLIES.glow;
  assert.ok(red > green && green > blue);
});

test('the scatter writes exactly the floats the draw reads for each firefly', () => {
  const layout = layoutOf(FIREFLY_LAYER, PLANET.radius);
  const fields = /struct Firefly \{([^}]*)\}/.exec(fireflyScatterWgsl(firstPlan(WORLD_SEED), layout))![1]!.match(/vec4f/g)!;
  assert.equal(fields.length * 4, FIREFLY_FLOATS);
  assert.ok(fireflyDrawWgsl(firstPlan(WORLD_SEED), layout).includes('struct Firefly {'));
});

test('a firefly dims steadily the farther it is, and is gone at the edge with no jump', () => {
  assert.equal(fireflyLightAt(1), 1);
  let last = fireflyLightAt(0);
  for (let metres = 1; metres <= FIREFLY_LAYER.fadeEnd; metres++) {
    const light = fireflyLightAt(metres);
    assert.ok(light <= last, `brighter at ${metres} m than nearer`);
    assert.ok(last - light < 0.2, `jumps at ${metres} m`);
    last = light;
  }
  assert.equal(fireflyLightAt(FIREFLY_LAYER.fadeEnd), 0);
  assert.ok(fireflyLightAt(FIREFLY_LAYER.fadeEnd / 2) < 0.1, 'half way out it is already faint');
});
