/** @central Pieces of shader that any other may hold. Each must stand on its own: every name it declares carries its prefix, so that two pieces and whatever holds them never clash, and the frame is all it reads from around it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cloudscapeFarWgsl } from '../src/engine/gpu/shaders/cloudscape.wgsl.ts';
import { groundLitWgsl } from '../src/engine/gpu/shaders/ground-lit.wgsl.ts';
import { standaloneWgsl } from '../src/engine/gpu/shaders/standalone.wgsl.ts';
import { firstPlan, SUNSET_TOWERS } from '../src/engine/world/index.ts';

const plan = firstPlan(7);
const PIECES = {
  farCloud: { name: 'cloudsFar', wgsl: cloudscapeFarWgsl(SUNSET_TOWERS, plan, { group: 1, shell: 7, sampler: 8 }) },
  groundLit: { name: 'groundLit', wgsl: groundLitWgsl(plan, { group: 1, transmittance: 7, sampler: 8 }) },
};
const OF_THE_LANGUAGE = new Set('vec2f vec3f vec4f vec3i vec4i vec4u f32 i32 u32 array bitcast abs select length normalize cross cos sin dot sqrt pow max min exp mix clamp floor fract smoothstep distance textureSampleLevel group binding for if return'.split(' '));

test('a piece keeps its names to itself and calls nothing it does not bring', () => {
  for (const [prefix, { name, wgsl }] of Object.entries(PIECES)) {
    const declared = [...wgsl.matchAll(/^(?:@group\(1\) @binding\([78]\) )?(?:fn|const|struct|var) (\w+)/gm)].map(([, own]) => own!);
    assert.ok(declared.length >= 10);
    assert.deepEqual(declared.filter((own) => own !== name && !own.startsWith(`${prefix}_`)), []);
    const called = new Set([...wgsl.matchAll(/(\w+)(?:<[^>()]*>)? ?\(/g)].map(([, own]) => own!));
    assert.deepEqual([...called].filter((own) => !OF_THE_LANGUAGE.has(own) && !declared.includes(own)), [], prefix);
  }
});

test('members of a struct and longer names are left as they are', () => {
  const wgsl = standaloneWgsl('own', ['shown'], 'struct Pair {\n  light: f32,\n}\nfn light() -> f32 {\n  return frame.light + lights;\n}\nfn shown() -> f32 {\n  return light();\n}\n');
  assert.match(wgsl, /struct own_Pair/);
  assert.match(wgsl, /fn own_light\(\)[^]*frame\.light \+ lights[^]*fn shown[^]*own_light\(\)/);
});
