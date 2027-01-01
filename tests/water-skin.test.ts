/** @central What the layers of water promise: waves as fast as gravity and the pull of the skin let them be, a pattern that begins anew without a seam, a sea whose waves depend on where one stands, and no water anywhere without layers. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { wornWater } from '../lint/worn-water.js';
import { GRAVITY } from '../src/engine/gravity/pull.ts';
import { beatsOf, crestOf, type TrainLayer, trainsOf, WATER_SKINS, WATER_WRAPS, waterOnBallWgsl, type WaterGrammar } from '../src/engine/mappings/textures/index.ts';

const grammars: readonly (readonly [string, WaterGrammar])[] = Object.entries(WATER_SKINS);

test('a wave runs as fast as its length lets it, and the slowest is as long as in real water', () => {
  assert.ok(Math.abs(beatsOf(5, GRAVITY) * 5 - 2.79) < 0.02);
  const speeds = Array.from({ length: 60 }, (_, step) => 0.005 + step * 0.0005).map((metres) => ({ metres, speed: beatsOf(metres, GRAVITY) * metres }));
  const slowest = speeds.reduce((slow, each) => (each.speed < slow.speed ? each : slow));
  assert.ok(slowest.metres > 0.016 && slowest.metres < 0.019, `${slowest.metres} m`);
});

test('every wave fits the pattern a whole number of times and keeps its length', () => {
  for (const [water, { blows, layers }] of grammars) layers.forEach((layer, index) => {
    if (layer.made !== 'trains') return;
    for (const { turns, metres } of trainsOf(layer as TrainLayer, blows, index, GRAVITY)) {
      assert.ok(turns.every(Number.isInteger) && Math.hypot(...turns) > 0, `${water} ${layer.name}`);
      assert.ok(metres < layer.metres[0] * 1.1 && metres > layer.metres[1] * 0.9, `${water} ${layer.name}: ${metres} m`);
    }
  });
});

test('every layer is finer than the one it hears, and the whole skin leans no more than real water does', () => {
  for (const [water, { layers }] of grammars) {
    layers.slice(1).forEach(({ name, metres }, index) => assert.ok(metres[0] < layers[index]!.metres[0], `${water} ${name}`));
    assert.ok(Math.hypot(...layers.map(({ steep }) => steep[1])) < 0.2, water);
  }
  assert.ok(crestOf(1.3).mean < 0.5);
});

test('the waves of a round sea are counted from where they lie, never along its own level ways, where every place is nought', () => {
  const onBall = waterOnBallWgsl('sea');
  assert.ok(onBall.includes(`floor(lens / ${WATER_WRAPS}.0000)`));
  assert.doesNotMatch(onBall, /eastOf|dot\(at, /);
});

test('a water without layers is refused', () => {
  const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'worn-water': wornWater } } }, rules: { 'ainaion/worn-water': 'error' } }] as unknown as Linter.Config[];
  const complaints = (code: string): number => new Linter().verify(code, config, { filename: 'src/engine/gpu/shaders/well.wgsl.ts' }).length;
  assert.equal(complaints('export const WELL = `${STILL_WATER_WGSL}`;'), 1);
  assert.equal(complaints("export const WELL = `${STILL_WATER_WGSL}${wornWaterWgsl('cavePool', { lies: 'level' })}`;"), 0);
});
