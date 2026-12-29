import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importsIn, leadsBack } from '../lint/no-early-loop-reads.js';

test('only what is really loaded counts as an import', () => {
  assert.deepEqual(importsIn("import { a, type B } from './a.ts';\nimport type { C } from './c.ts';\nimport { type D } from './d.ts';\nimport {\n  e,\n} from './e.ts';\nexport * from './f.ts';\nimport g from 'node:fs';\n"), ['./a.ts', './e.ts', './f.ts']);
});

test('a circle of imports is found however long it is, and a straight line is none', () => {
  const imports = new Map([['a', ['b']], ['b', ['c']], ['c', ['a', 'd']], ['d', []]]);
  const importsOf = (file: string): readonly string[] => imports.get(file) ?? [];
  assert.ok(leadsBack('b', 'a', importsOf));
  assert.ok(!leadsBack('d', 'a', importsOf));
});
