/** @central A loop on the graphics card that does not end freezes the whole computer until the system resets the card, and every page on it is lost. So every loop in every shader must count up from a start, by itself alone, to an end that the code itself fixes: a number, or what a buffer says but never more than a number. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTileBook, isTiled, mostSplits, TILE_HEADER } from '../src/engine/world/ground-tiles.ts';
import { COMPARED } from '../verify/compared-planets.ts';
import { shadersOf } from '../verify/shader-sources.ts';

const LOOP = /\b(?:for|while|loop)\b.*/g;
const COUNTED = /^for \(var (?<counter>\w+)(?:: \w+)? = (?<start>.+?); (?<condition>.+); (?<step>[^;]+)\) \{$/;
const KNOWN_WORDS = new Set(['u32', 'i32', 'f32', 'min', 'max']);

function argumentsOf(call: string, name: string): readonly string[] | undefined {
  if (!call.startsWith(`${name}(`) || !call.endsWith(')')) return undefined;
  const inner = call.slice(name.length + 1, -1);
  let depth = 0;
  const parts = [''];
  for (const letter of inner) {
    depth += Number(letter === '(') - Number(letter === ')');
    if (depth < 0) return undefined;
    if (letter === ',' && depth === 0) parts.push('');
    else parts[parts.length - 1] += letter;
  }
  return parts.map((part) => part.trim());
}

function bodyAfter(code: string, from: number): string {
  let depth = 1;
  let at = from;
  while (depth > 0 && at < code.length) {
    depth += Number(code[at] === '{') - Number(code[at] === '}');
    at++;
  }
  return code.slice(from, at);
}

function endlessLoops(code: string): readonly string[] {
  const fixed = new Set([...code.matchAll(/^\s*const (\w+)/gm)].map(([, name]) => name!));
  const isFixed = (value: string): boolean => [...value.matchAll(/\b[A-Za-z_]\w*/g)].every(([word]) => fixed.has(word) || KNOWN_WORDS.has(word));
  const isCapped = (value: string): boolean => isFixed(value) || (argumentsOf(value, 'min')?.some(isFixed) ?? false);
  const ends = (line: string, body: string): boolean => {
    const { counter, start, condition, step } = COUNTED.exec(line)?.groups ?? {};
    if (!counter || !start || !condition || !new RegExp(`^${counter}(?:\\+\\+| \\+= [1-9][\\d.]*u?)$`).test(step)) return false;
    if (new RegExp(`\\b${counter}\\s*(?:=[^=]|[-+*/]=|\\+\\+|--)`).test(body)) return false;
    return condition.split(' && ').some((part) => {
      const end = new RegExp(`^${counter} <=? (.+)$`).exec(part)?.[1];
      if (!end) return false;
      return isFixed(start) ? isCapped(end) : end.startsWith(`${start} + `) && isCapped(end.slice(start.length + 3));
    });
  };
  return [...code.matchAll(LOOP)].filter((found) => !ends(found[0].trim(), bodyAfter(code, found.index + found[0].length))).map(([line]) => line.trim());
}

for (const [planet, recipe] of Object.entries(COMPARED)) {
  test(`every loop in the shaders of the ${planet} planet comes to an end by itself`, () => {
    const endless = Object.entries(shadersOf({ recipe, seed: 7 })).flatMap(([shader, code]) => endlessLoops(code).map((line) => `${shader}: ${line}`));
    assert.deepEqual([...new Set(endless)], []);
  });
}

test('a loop that a buffer could keep going is found out', () => {
  const kept = 'fn a() {\n  for (var i = 0u; i < 4u; i++) {\n    b(i);\n  }\n}';
  assert.deepEqual(endlessLoops(kept), []);
  const endless = [
    'while (node >= 0) {\n  }',
    'loop {\n  }',
    'for (var i = 0u; i < rows[0]; i++) {\n  }',
    'for (var i = first; i < 8; i++) {\n  }',
    'for (var i = 0u; i < 4u; i += step) {\n  }',
    'for (var i = 0u; i < 4u; i++) {\n    i = 0u;\n  }',
  ];
  endless.forEach((loop) => assert.equal(endlessLoops(loop).length, 1, loop));
  assert.deepEqual(endlessLoops('for (var i = first; i < first + min(rows[0], 8); i++) {\n  }'), []);
});

test('no tile lies deeper in the tree than the shaders look', () => {
  Object.values(COMPARED).filter(({ shape }) => isTiled(shape)).forEach(({ shape }) => {
    const book = createTileBook(shape);
    book.attend([0, shape.radius, 0]);
    const tree = book.header().subarray(TILE_HEADER.treeFrom);
    const depthOf = (node: number): number => (tree[node]! < 0 ? 0 : 1 + Math.max(...[0, 1, 2, 3].map((quarter) => depthOf(tree[node]! + quarter))));
    assert.equal(Math.max(...[0, 1, 2, 3, 4, 5].map(depthOf)), mostSplits(shape));
  });
});
