import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHADERS } from '../verify/shader-sources.ts';

const CLOCK = String.raw`(?:frame\.camera\.w|\bseconds|\btime|\bbeat)`;
const CHANGING = String.raw`(?:lean|wind|speed|gust|bend|flow|fast|state\.)`;
const TIED_CLOCK = new RegExp(String.raw`${CLOCK} \* (?:${CHANGING}[\w.]*|\([^()]*${CHANGING}[^()]*\))`, 'g');

test('the rule finds a clock whose speed follows the wind, and lets a steady clock pass', () => {
  assert.equal('sin(seconds * (5.0 + 9.0 * lean) + seed)'.match(TIED_CLOCK)?.length, 1);
  assert.equal('sin(frame.camera.w * fast * own)'.match(TIED_CLOCK)?.length, 1);
  assert.equal('lean * sin(seconds * 7.0 + seed * 40.0)'.match(TIED_CLOCK), null);
});

for (const [name, code] of Object.entries(SHADERS)) {
  test(`nothing the ${name} shader draws is thrown about when the wind changes`, () => {
    assert.deepEqual(code.match(TIED_CLOCK) ?? [], [], 'let the wind scale how far a thing moves, never how fast its clock runs: after a few minutes a small change of speed is a jump of many turns');
  });
}
