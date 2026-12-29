/** @central What a shader reads from the points beside it, such as fwidth or textureSample, is read before any loop that points leave at different steps. After such a loop the points no longer run together, and browsers refuse the shader. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHADERS } from '../verify/shader-sources.ts';

const EACH_FUNCTION = /^(?=(?:@\w+[^\n]*\n)?fn )/m;
const NEIGHBOURS_AFTER_BREAK = /\bbreak;[\s\S]*\b(?:fwidth|dpdx|dpdy|textureSample)\(/;
const readsTooLate = (code: string): readonly string[] => code.split(EACH_FUNCTION).filter((body) => NEIGHBOURS_AFTER_BREAK.test(body));

test('the rule finds a neighbour read after a broken loop, and lets one before it pass', () => {
  assert.equal(readsTooLate('fn a() { loop { break; } let w = fwidth(x); }').length, 1);
  assert.equal(readsTooLate('fn a() { let w = fwidth(x); loop { break; } }\nfn b() { let w = fwidth(x); }').length, 0);
});

for (const [name, code] of Object.entries(SHADERS)) {
  test(`the ${name} shader reads its neighbours before it breaks out of a loop`, () => assert.deepEqual(readsTooLate(code), []));
}
