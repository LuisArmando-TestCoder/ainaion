/** @central No shader function is written twice. Two functions count as one when only the names of their own variables differ, so a renamed copy is found as well; what both need belongs in a piece that each of them includes. An entry point of one line only hands over to such a piece, so it may stand in every shader. */
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const SHORTEST = 70;
const FUNCTION = /(?<!^@(?:vertex|fragment)\n(?=.*\n.*\n\}))^fn (\w+)\(([^)]*)\)[^\n]*\{\n[\s\S]*?^\}/gm;

const namesOwnedBy = (text: string, parameters: string): string[] => [
  ...[...parameters.matchAll(/(\w+):/g)].map(([, name]) => name),
  ...[...text.matchAll(/\b(?:let|var|const)\s+(\w+)/g)].map(([, name]) => name),
];

const shapeOf = (text: string, parameters: string): string => {
  const own = new Map([...new Set(namesOwnedBy(text, parameters))].map((name, place) => [name, `v${place}`]));
  return text.replace(/^fn \w+/, 'fn').replace(/(?<!\.)\b[a-zA-Z_]\w*\b/g, (word) => own.get(word) ?? word).replace(/\s+/g, '');
};

const functionsIn = (file: string): { shape: string; where: string }[] =>
  [...readFileSync(file, 'utf8').matchAll(FUNCTION)].map(([text, name, parameters]) => ({ shape: shapeOf(text, parameters), where: `${name} in ${file}` }));

const writtenTwice = (files: readonly string[]): string[][] => {
  const all = files.flatMap(functionsIn).filter(({ shape }) => shape.length > SHORTEST);
  const shapes = new Set(all.map(({ shape }) => shape));
  return [...shapes].map((shape) => all.filter((each) => each.shape === shape).map(({ where }) => where)).filter((same) => same.length > 1);
};

test('a function that only renames its variables is known as a copy', () => {
  assert.equal(shapeOf('fn a(p: f32) -> f32 {\n  let q = p.x;\n}', 'p: f32'), shapeOf('fn b(r: f32) -> f32 {\n  let s = r.x;\n}', 'r: f32'));
  assert.notEqual(shapeOf('fn a(p: f32) -> f32 {\n  let q = p.x;\n}', 'p: f32'), shapeOf('fn b(r: f32) -> f32 {\n  let s = r.y;\n}', 'r: f32'));
});

test('no shader function is written twice', () => {
  assert.deepEqual(writtenTwice(globSync('src/engine/**/*.ts')), []);
});
