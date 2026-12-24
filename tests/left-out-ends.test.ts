/** @central A point a shader leaves out must end right there. Leaving it out only forbids it to be shown: the rest still runs, and in some browsers it then keeps its depth without its colour, which the picture takes for the being's blackness, so the hole turns black with a golden line around it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHADERS } from '../verify/shader-sources.ts';

const RUNS_ON = /\bdiscard;(?!\s*return\b[^;]*;)/g;

test('the rule finds a point that runs on after it is left out, and lets one that ends pass', () => {
  assert.equal('if (gone) { discard; } return colour;'.match(RUNS_ON)?.length, 1);
  assert.equal('if (gone) { discard; return vec4f(0.0); } return colour;'.match(RUNS_ON), null);
});

for (const [name, code] of Object.entries(SHADERS)) {
  test(`every point the ${name} shader leaves out ends right there`, () => {
    assert.deepEqual(code.match(RUNS_ON) ?? [], [], 'return at once after discard; anything that needs its neighbours, such as fwidth or textureSample, goes before it');
  });
}
