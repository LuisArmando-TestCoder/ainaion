/** @central A name inside a loop or a branch of a shader that hides an input of the function around it changes what every line below it means, without an error. So no variable takes the name of an input of its own function. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMPARED } from '../verify/compared-planets.ts';
import { shadersOf } from '../verify/shader-sources.ts';

const FUNCTION = /\bfn (?<name>\w+)\((?<inputs>[^{]*)\{(?<body>[\s\S]*?)\n\}/g;

function hiddenInputs(code: string): readonly string[] {
  return [...code.matchAll(FUNCTION)].flatMap(({ groups }) => {
    const { name, inputs, body } = groups!;
    const own = new Set([...body!.matchAll(/\b(?:let|var) (\w+)/g)].map(([, variable]) => variable));
    return [...inputs!.matchAll(/(\w+)\s*:/g)].filter(([, input]) => own.has(input)).map(([, input]) => `${name} hides its input ${input}`);
  });
}

function toldTwice(code: string): readonly string[] {
  const names = [...code.matchAll(/^\s*(?:@\w+(?:\([^)]*\))?\s*)*fn (\w+)\(/gm)].map(([, name]) => name!);
  return names.filter((name, index) => names.indexOf(name) !== index);
}

const callsItself = (code: string): readonly string[] => [...code.matchAll(FUNCTION)].filter(({ groups }) => new RegExp(`\\b${groups!.name}\\(`).test(groups!.body!)).map(({ groups }) => groups!.name!);

test('the check itself sees a function that calls itself', () => {
  assert.deepEqual(callsItself('fn a(b: f32) -> f32 {\n  return a(b);\n}\nfn c() {\n  a(1.0);\n}'), ['a']);
});

test('the check itself sees a function written twice', () => {
  assert.deepEqual(toldTwice('fn a() {\n}\n@vertex fn b() {\n}\nfn a() {\n}'), ['a']);
});

test('the check itself sees an input that a loop hides', () => {
  assert.deepEqual(hiddenInputs('fn a(far: f32) -> f32 {\n  for (var i = 0; i < 2; i++) {\n    let far = 1.0;\n  }\n}'), ['a hides its input far']);
});

for (const [planet, recipe] of Object.entries(COMPARED)) {
  test(`every function of the ${planet} planet's shaders is written once in the shader that uses it`, () => {
    const twice = Object.entries(shadersOf({ recipe, seed: 7 })).flatMap(([shader, code]) => toldTwice(code).map((name) => `${shader}: ${name}`));
    assert.deepEqual([...new Set(twice)], []);
  });

  test(`no function calls itself in the shaders of the ${planet} planet`, () => {
    const calling = Object.entries(shadersOf({ recipe, seed: 7 })).flatMap(([shader, code]) => callsItself(code).map((name) => `${shader}: ${name}`));
    assert.deepEqual([...new Set(calling)], []);
  });

  test(`no input is hidden in the shaders of the ${planet} planet`, () => {
    const hidden = Object.entries(shadersOf({ recipe, seed: 7 })).flatMap(([shader, code]) => hiddenInputs(code).map((line) => `${shader}: ${line}`));
    assert.deepEqual([...new Set(hidden)], []);
  });
}
