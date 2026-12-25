/** @central The grains and glints of the ground never show as blocks: however close the eye comes and however low the sun, a grain stays about a pixel wide. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GROUND_GRAIN, grainCut } from '../src/engine/gpu/shaders/ground-grain.wgsl.ts';
import { SHADERS } from '../verify/shader-sources.ts';

const PIXELS_PER_RADIAN = 900;
const EYE_DISTANCES = [0.6, 0.8, 1, 1.5, 2, 3, 5, 9, 12];
const WIDEST_SEEN = { grain: 2, glint: 4 };

test('a grain never covers more than two pixels and a glint never more than four, from a hand away to where they fade', () => {
  for (const kind of ['grain', 'glint'] as const) {
    for (const metres of EYE_DISTANCES) {
      const metresPerPixel = metres / PIXELS_PER_RADIAN;
      const widest = (2 * grainCut(GROUND_GRAIN[kind], metresPerPixel).fine) / metresPerPixel;
      assert.ok(widest <= WIDEST_SEEN[kind], `at ${metres} m a ${kind} is ${widest.toFixed(1)} pixels wide`);
    }
  }
});

test('one size of grain fades into the next without a jump', () => {
  const widthAt = (metresPerPixel: number): number => {
    const { fine, coarseShare } = grainCut(GROUND_GRAIN.grain, metresPerPixel);
    return fine * (1 + coarseShare);
  };
  const widths = Array.from({ length: 400 }, (_, step) => widthAt(0.0004 + step * 0.00003));
  widths.slice(1).forEach((width, index) => assert.ok(width >= widths[index]! && width - widths[index]! < 0.0001));
});

test('no part of the ground is cut into random cells of a fixed size', () => {
  const fixedCells = SHADERS.terrain!.match(/randomUnit\(vec3i\(floor\(\w+ \* [^)]*\)/g) ?? [];
  assert.deepEqual(fixedCells, [], 'cut these with grainCutAt, a fixed cell shows as a block when the eye is near');
});
