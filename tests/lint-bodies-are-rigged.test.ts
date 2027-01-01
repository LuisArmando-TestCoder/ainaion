/** @central The lint rule that keeps every being on the one rigging engine. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { bodiesAreRigged } from '../lint/bodies-are-rigged.js';

const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'bodies-are-rigged': bodiesAreRigged } } }, rules: { 'ainaion/bodies-are-rigged': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, being: string): number => new Linter().verify(code, config, { filename: `src/engine/life/${being}.ts` }).length;
const FOLDS = 'const leg = solveTwoBone(hip, foot, 1, 1, pole);';
const DOOR = "import { steppedChain } from '../mappings/rigging/index.ts';";

test('a new being that folds its own limbs is refused until it takes the rigging engine', () => {
  assert.equal(complaints(FOLDS, 'heron'), 1);
  assert.equal(complaints(`${DOOR} ${FOLDS}`, 'heron'), 0);
});

test('a being that has been moved over is struck from the list', () => {
  assert.equal(complaints(FOLDS, 'wendigo-body'), 0);
  assert.equal(complaints(`${DOOR} ${FOLDS}`, 'wendigo-body'), 1);
});
