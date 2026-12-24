/** @central Raising a number below nothing to a power gives no number at all, and one such pixel shows as a black dot. Graphics cards round `cos` and `dot` a little past one, so a base that is never below nothing on paper still can be. Every base must therefore be guarded where it is raised. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHADERS } from '../verify/shader-sources.ts';

const RAISED = /(?<![\w.])pow\(/g;
const PLAIN_NUMBER = /^[\d.]+$/;
const GUARD = /^(?:1\.0 - )?(?:clamp|smoothstep)\(|^(?:max|abs|length|unitOf)\(/;

function endOf(code: string, from: number, closing: string): number {
  let depth = 0;
  for (let at = from; at < code.length; at++) {
    if (depth === 0 && code[at] === closing) return at;
    if ('([{'.includes(code[at]!)) depth++;
    if (')]}'.includes(code[at]!)) depth--;
  }
  return code.length;
}

function isGuarded(base: string): boolean {
  if (PLAIN_NUMBER.test(base)) return true;
  const guard = GUARD.exec(base);
  return guard !== null && endOf(base, guard[0].length, ')') === base.length - 1;
}

function basesIn(code: string): readonly string[] {
  return [...code.matchAll(RAISED)].map(({ index, 0: call }) => code.slice(index + call.length, endOf(code, index + call.length, ',')));
}

test('a base that could fall below nothing is told apart from a guarded one', () => {
  assert.deepEqual(basesIn('pow(1.0 - max(dot(n, v), 0.0), 4.0) + pow(max(wave, vec3f(0.0)), vec3f(2.5))').map(isGuarded), [false, true]);
  assert.deepEqual(['wave', '0.5 + 0.5 * cos(turn)', 'max(a, 0.0) - b', '1.0 - clamp(a, 0.0, 1.0)'].map(isGuarded), [false, false, false, true]);
});

for (const [shader, code] of Object.entries(SHADERS)) {
  test(`the ${shader} shader raises only guarded numbers to a power`, () => {
    assert.deepEqual(basesIn(code).filter((base) => !isGuarded(base)), [], 'wrap each of these in max(..., 0.0)');
  });
}
