/** @central Holds the rule that keeps the levels one flat row of numbers, read from above to below. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { flatLevels } from '../lint/flat-levels.js';

const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'flat-levels': flatLevels } } }, rules: { 'ainaion/flat-levels': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, filename: string): number => new Linter().verify(code, config, { filename }).length;

test('a level that reads from above it, a named folder and a folder in a level are refused', () => {
  assert.equal(complaints("import { ROOM } from '../1/room.ts';", 'src/engine/world/inn/levels/0/chair.ts'), 1);
  assert.equal(complaints("export * from '../../levels/12/city.ts';", 'src/engine/mappings/levels/2/house.ts'), 1);
  assert.equal(complaints('const CHAIR = 1;', 'src/engine/world/inn/levels/chairs/chair.ts'), 1);
  assert.equal(complaints('const CHAIR = 1;', 'src/engine/world/inn/levels/0/seats/chair.ts'), 1);
});

test('its own level, a lower one, the engine above the numbers and files elsewhere pass', () => {
  assert.equal(complaints("import { CHAIR } from '../0/chair.ts'; import { RUG } from './rug.ts'; import { snapped } from '../snapping.ts';", 'src/engine/mappings/levels/1/room.ts'), 0);
  assert.equal(complaints("export * from './2/floor-plan.ts';", 'src/engine/mappings/levels/index.ts'), 0);
  assert.equal(complaints("import { LEVELS } from './levels/1/room.ts';", 'src/engine/world/inn/inn.ts'), 0);
});
