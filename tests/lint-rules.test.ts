/** @central Holds that every part of the code is linted by the rules meant for all of it. A later block of eslint.config.js replaces the list of an earlier one, so a rule for everywhere can fall away in one folder without a word. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ESLint } from 'eslint';

const EVERYWHERE = ['src/engine/gpu/any.ts', 'src/engine/gpu/late-pipeline.ts', 'src/engine/world/any.ts', 'src/engine/physics/any.ts', 'src/engine/mesh/any.ts', 'src/app/any.ts', 'src/app/audio/any.ts', 'tests/any.test.ts', 'verify/any.ts'];
const eslint = new ESLint();

test('no part of the code may pass off an unfinished plan as a whole one', async () => {
  for (const filePath of EVERYWHERE) {
    const [linted] = await eslint.lintText('export const plan = { seed: 7 } as PlanetPlan;\n', { filePath });
    assert.ok(linted!.messages.some(({ ruleId }) => ruleId === 'no-restricted-syntax'), filePath);
  }
});
