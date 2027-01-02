/** @central Holds that grass on steep ground reads as one coat and not as a net of tufts on dark earth. The ground between the blades takes its glow from the very same words as the blades; tufts stray far enough to hide the lattice they are sown on; a lawn grows shorter toward its rim but hardly thinner; and the grass is drawn before the costly stone it hides. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CAVE_WALL_WGSL, glowOnGrass } from '../src/engine/gpu/shaders/cave-wall.wgsl.ts';
import { CHESSBOARD_STRAYS } from '../src/engine/gpu/shaders/grass-soils.wgsl.ts';
import { CAVE_LAWN_WGSL } from '../src/engine/gpu/shaders/lawn-light.wgsl.ts';
import { lawnSods, ROOT_LAWN } from '../src/engine/mesh/roots/root-lawn.ts';

const METRES = 24;
const DEEP = -200;
const corners = Float32Array.from([0, DEEP, 0, METRES, DEEP, 0, 0, DEEP, METRES, METRES, DEEP, METRES]);
const triangles = Uint32Array.from([0, 2, 1, 1, 2, 3]);

const lawnAt = (level: number): ReturnType<typeof lawnSods> =>
  lawnSods({ corners, triangles, levelAt: () => level, openAt: () => 1, clue: [0, 1e4, 0], pass: [0, 1e4, 0], grassUntil: Infinity }, { first: 0, count: triangles.length });

const meanOf = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

test('the ground between the blades glows by the same words as the blades', () => {
  const words = glowOnGrass('MOSS').split('MOSS')[0]!;
  for (const painted of [CAVE_WALL_WGSL, CAVE_LAWN_WGSL]) assert.ok(painted.includes(words));
});

test('tufts sown on every other sod stray over the gap between two of them', () => {
  assert.ok(CHESSBOARD_STRAYS >= Math.SQRT2);
});

test('a lawn grows shorter toward its rim, and hardly thinner', () => {
  const [rim, within] = [lawnAt(ROOT_LAWN.levelFrom + 0.001), lawnAt(ROOT_LAWN.thickFrom)];
  assert.ok(within.length > 1000 && rim.length === within.length, `${rim.length} and ${within.length} sods`);
  assert.ok(meanOf(rim.map(({ tall }) => tall)) < 0.6 * meanOf(within.map(({ tall }) => tall)));
  assert.ok(meanOf(rim.map(({ grows }) => grows)) > 0.8 * meanOf(within.map(({ grows }) => grows)));
});

test('the grass is drawn before the stone it hides', () => {
  const pass = readFileSync('src/engine/gpu/roots-pass.ts', 'utf8');
  const [grass, stone] = [pass.indexOf('grown.forEach((layer) => layer.draw('), pass.indexOf('pass.setPipeline(stone.now)')];
  assert.ok(grass > 0 && grass < stone);
});
