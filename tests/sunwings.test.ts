import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sunwingDrawWgsl, sunwingScatterWgsl } from '../src/engine/gpu/shaders/sunwing.wgsl.ts';
import { layoutOf } from '../src/engine/world/grass-field.ts';
import { firstPlan } from '../src/engine/world/planets/first-planet.ts';
import { SUNWING_FLOATS, SUNWING_LAYER, SUNWINGS, sunwingStrength } from '../src/engine/world/sunwings.ts';
import { buildPlanet, volunaAt } from '../src/engine/world/index.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { RIFT_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const plan = firstPlan(WORLD_SEED);
const voluna = buildPlanet(WORLD_SEED, volunaAt(RIFT_OF_THE_WORLD));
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

test('the shade of the trees chooses their spots', () => {
  assert.match(sunwingScatterWgsl(plan, layout), /(?<!fn )inRay\(home, /);
});

test('one is seen only as much as the beam it flies in is seen', () => {
  for (const planet of [plan, voluna]) {
    const wgsl = sunwingDrawWgsl(planet, layout);
    assert.match(wgsl, /let shown = [^;]*beamSeen\(centre, up\);\s*if \(shown <= 0\.0\)/);
    assert.match(wgsl, /out\.bright = shown \*/);
    assert.equal(wgsl.split('fn beamStands(').length, 2);
  }
});

test('the fog of the view tells where a beam is seen, and closed crowns tell on Voluna', () => {
  assert.match(sunwingDrawWgsl(plan, layout), /beamStands[^]*hazeBefore\(p, metres\)/);
  assert.match(sunwingDrawWgsl(voluna, layout), /beamStands[^]*crownsOver\(p - toward/);
  assert.doesNotMatch(sunwingDrawWgsl(voluna, layout), /fogVolume/);
});

test('the scatter writes exactly the floats the draw reads for each of them', () => {
  const fields = /struct Sunwing \{([^}]*)\}/.exec(sunwingScatterWgsl(plan, layout))![1]!.match(/vec4f/g)!;
  assert.equal(fields.length * 4, SUNWING_FLOATS);
});
