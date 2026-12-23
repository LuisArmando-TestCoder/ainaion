import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHADERS } from '../verify/shader-sources.ts';

const THROWN = /vec4f\((?:0\.0, 0\.0, -1\.0|2\.0, 2\.0, 2\.0), 1\.0\)/;
const CORNER = /\b(?:world|local|place)\b/;

function conditionsThatThrow(code: string): readonly string[] {
  const lines = code.split('\n');
  return lines.flatMap((line, index) => {
    if (!THROWN.test(line)) return [];
    const inline = line.match(/select\(.*,\s*([^,]*(?:\([^)]*\))?[^,]*)\);/);
    if (inline) return [inline[1]!];
    const opened = lines.slice(0, index).filter((before) => before.trim().startsWith('if (')).at(-1);
    return opened ? [opened] : [];
  });
}

for (const [shader, code] of Object.entries(SHADERS)) {
  test(`the ${shader} shader throws away whole shapes, never one corner of one, which would stretch it into a spike`, () => {
    conditionsThatThrow(code).forEach((condition) => assert.ok(!CORNER.test(condition), condition));
  });
}
