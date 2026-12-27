/** @central The giant in the sky of a planet wears the weather of a fluid: these tests hold that every shader that paints it reads that fluid, that the fluid is asked for steps it can take, and that the jets it is fed blow where its bands meet. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { farSkyWgsl } from '../src/engine/gpu/shaders/hyperdrive.wgsl.ts';
import { compositeWgsl } from '../src/engine/gpu/shaders/composite.wgsl.ts';
import { carryWgsl, GIANT_WEATHER, settleWgsl, spinWgsl } from '../src/engine/gpu/shaders/giant-weather.wgsl.ts';
import { rootsAirWgsl } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { buildPlanet, FIRST_PLANET, RIFT_FRAME, volunaAt } from '../src/engine/world/index.ts';

const voluna = buildPlanet(7, volunaAt(RIFT_FRAME));

test('every sky with a giant paints the fluid, and a sky without one never asks for it', () => {
  for (const shader of [rootsAirWgsl(voluna, { isClosing: true }), compositeWgsl(voluna), farSkyWgsl(voluna)]) assert.equal(shader.split('giantWeatherAt(').length - 1, 2);
  for (const shader of [compositeWgsl(buildPlanet(7, FIRST_PLANET)), farSkyWgsl(buildPlanet(7, FIRST_PLANET))]) assert.doesNotMatch(shader, /giantWeather/);
});

test('the fluid ends every step where the next one starts, and fills its pictures in whole groups', () => {
  const { flow, colours, group, settles } = GIANT_WEATHER;
  assert.equal(settles % 2, 0);
  for (const side of [...flow, ...colours]) assert.equal(side % group, 0);
});

test('the fluid of a giant takes its storm and its bands from the recipe', () => {
  const { sky } = voluna.recipe;
  assert.ok(sky);
  const calmer = { ...sky, spot: { ...sky.spot, spins: -3 } };
  assert.notEqual(spinWgsl(sky), spinWgsl(calmer));
  assert.equal(settleWgsl(sky), settleWgsl(calmer));
  assert.notEqual(carryWgsl(sky), carryWgsl({ ...sky, spot: { ...sky.spot, across: 0 } }));
});

test('the giant over the roots keeps its weather while the first planet is not drawn', async () => {
  const renderer = await readFile(new URL('../src/engine/gpu/renderer.ts', import.meta.url), 'utf8');
  const blows = renderer.indexOf('giantBeyond.blow(');
  assert.match(renderer, /if \(hasArrived\('stone roots'\) && roots\.isFilled\(\)\) giantBeyond\.blow\(/);
  assert.ok(blows > 0 && blows < renderer.indexOf('if (!isLandShown) return;'));
});
