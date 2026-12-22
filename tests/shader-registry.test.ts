import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const SHADER_FOLDERS = ['src/engine/gpu/shaders', 'src/engine/gpu'];
const ENTRY_POINT = /@(vertex|fragment|compute)\b/;

test('every shader with an entry point is compiled by the GPU verification', () => {
  const registry = readFileSync('verify/shader-sources.ts', 'utf8');
  const unchecked = SHADER_FOLDERS.flatMap((folder) =>
    readdirSync(folder)
      .filter((file) => file.endsWith('.ts') && ENTRY_POINT.test(readFileSync(`${folder}/${file}`, 'utf8')))
      .filter((file) => !registry.includes(`/${file}'`))
      .map((file) => `${folder}/${file}`),
  );
  assert.deepEqual(unchecked, [], 'add these to verify/shader-sources.ts so their WGSL is compiled by npm run verify:gpu');
});
