/** @central Grass never goes because it is far. These tests hold the order in which its stages hand over as the lens rises or the being walks away: the simpler stage stands before the finer one fades, by the distance from the lens, and what the ground wears moves with the wind of the blades. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAR_SWARD } from '../src/engine/gpu/shaders/far-sward.wgsl.ts';
import { grassDrawWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { terrainWgsl } from '../src/engine/gpu/shaders/terrain.wgsl.ts';
import { turfWornWgsl } from '../src/engine/gpu/shaders/turf-ground.wgsl.ts';
import { smoothstep } from '../src/engine/math/smoothstep.ts';
import { SEEN_FROM_AFAR, stillSeen } from '../src/engine/techniques/index.ts';
import { BLADES, CLUMPS, layoutOf } from '../src/engine/world/grass-field.ts';
import { FIRST_PLANET, WORLD_SEED } from '../src/engine/world/index.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const PLANS = [FIRST_PLANET, VOLUNA_OF_THE_WORLD].map((recipe) => ({ recipe, seed: WORLD_SEED }));
const FARTHEST = 600;

test('at the feet of the being some stage of the grass is whole at every height of the lens', () => {
  for (let lens = 0; lens <= FARTHEST; lens += 0.25) {
    const blades = 1 - smoothstep(BLADES.cameraFadeStart, BLADES.cameraFadeEnd, lens);
    const clumps = smoothstep(CLUMPS.fillsIn!.from, CLUMPS.fillsIn!.to, lens) * (1 - smoothstep(CLUMPS.cameraFadeStart, CLUMPS.cameraFadeEnd, lens));
    const painted = smoothstep(FAR_SWARD.shownFrom[0], FAR_SWARD.shownFrom[1], lens);
    assert.ok(Math.max(blades, clumps, painted) > 0.999, `${lens} m`);
  }
});

test('the ground is painted as grass before the last clump fades, from the lens or from the being', () => {
  assert.ok(FAR_SWARD.shownFrom[1] <= CLUMPS.cameraFadeStart && FAR_SWARD.shownFrom[1] <= CLUMPS.fadeStart);
});

test('a detail settles into its mean by the size of a pixel, and never comes back farther away', () => {
  for (const metres of FAR_SWARD.tuftMetres) {
    assert.equal(stillSeen(metres, metres * SEEN_FROM_AFAR.until[0]), 1);
    assert.equal(stillSeen(metres, metres * SEEN_FROM_AFAR.until[1]), 0);
    const seen = Array.from({ length: 50 }, (_, step) => stillSeen(metres, (metres * step) / 40));
    assert.ok(seen.every((share, index) => index === 0 || share <= seen[index - 1]!));
  }
});

test('on every planet the far ground rolls the very wave the blades bow to', () => {
  for (const plan of PLANS) {
    const wave = (shader: string): string => shader.slice(shader.indexOf('fn windWave('), shader.indexOf('}', shader.indexOf('fn windWave(')));
    const [ground, blades] = [terrainWgsl(plan), grassDrawWgsl(plan, layoutOf(CLUMPS, plan.recipe.shape.radius))];
    assert.ok(wave(ground).length > 50);
    assert.equal(wave(ground), wave(blades));
  }
});

test('the clumps and the ground under them lose the shade of the tresses together, so no dark tuft is left on smooth land', () => {
  const [land, plain] = [VOLUNA_OF_THE_WORLD, FIRST_PLANET].map((recipe) => ({ recipe, seed: WORLD_SEED }));
  const { lens, tuftsLeft } = land!.recipe.meadow.smooths!;
  const settles = `smoothstep(${lens.map((metres) => metres.toFixed(4)).join(', ')}, distance(`;
  const drawn = (plan: typeof land): string => grassDrawWgsl(plan!, layoutOf(CLUMPS, plan!.recipe.shape.radius));
  assert.ok(lens[0] > FAR_SWARD.shownFrom[1] && lens[1] <= CLUMPS.cameraFadeEnd && tuftsLeft < 0.5);
  for (const shader of [drawn(land), turfWornWgsl(land!.recipe.meadow)]) assert.ok(shader.includes(settles));
  for (const shader of [drawn(plain), turfWornWgsl(plain!.recipe.meadow)]) assert.ok(!shader.includes(settles));
});

test('the tresses of Voluna are gone from hills before they would lie on them like scales, and never thin out underfoot', () => {
  const { lens: [settles, settled] } = VOLUNA_OF_THE_WORLD.meadow.smooths!;
  assert.ok(settled <= 80 && settles < settled);
  assert.ok(settles >= BLADES.cameraFadeEnd);
  assert.match(turfWornWgsl(FIRST_PLANET.meadow), /let smoothed = 0\.0;/);
});
