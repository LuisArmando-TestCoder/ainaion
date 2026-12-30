/** @central Holds the rule that only the map of space reckons which bodies pull together. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';
import { oneSpace } from '../lint/one-space.js';

const config = [{ files: ['**/*.ts'], plugins: { ainaion: { rules: { 'one-space': oneSpace } } }, rules: { 'ainaion/one-space': 'error' } }] as unknown as Linter.Config[];
const complaints = (code: string, filename = 'src/app/radar.ts'): number => new Linter().verify(code, config, { filename }).length;

test('a second list of what pulls is refused outside the map of space', () => {
  for (const code of ['pullInFreeFall(home, others, at);', 'pullOfAll(masses, at);', 'circledIn(at, 1, 2, 3);', 'asDenseAs(home, at, 26);']) {
    assert.equal(complaints(code), 1, code);
    assert.equal(complaints(code, 'src/engine/world/space/star-map.ts'), 0, code);
  }
  assert.equal(complaints('starMap.pullAt(place, seconds);'), 0);
});
