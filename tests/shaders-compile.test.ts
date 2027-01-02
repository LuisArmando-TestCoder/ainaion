/** @central Holds the command that compiles the shaders without a card: what reads a value that is gone or calls a function nobody wrote is refused by name and line, and a sound shader passes. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { refusalsOf } from '../scripts/shaders-compile.mjs';

const FRAME = 'struct Frame {\n  camera: vec4f,\n}\n@group(0) @binding(0) var<uniform> frame: Frame;\n';
const painted = (colour: string): string => `${FRAME}@fragment\nfn paint() -> @location(0) vec4f {\n  return ${colour};\n}\n`;

test('a shader that reads what is not there is refused, and a sound one is not', async () => {
  const refused = await refusalsOf(new Map([[painted('frame.camera'), 'sound'], [painted('frame.midnight'), 'gone'], [painted('nobody(1.0)'), 'unwritten']]));
  assert.equal(refused.length, 2);
  assert.match(refused[0]!, /^gone, line 7: .*midnight/);
  assert.match(refused[1]!, /^unwritten, line 7: .*nobody/);
});

test('the page is built without the compiler of the shaders', () => {
  assert.ok(!readFileSync('package-lock.json', 'utf8').includes('node_modules/webgpu"'));
});
