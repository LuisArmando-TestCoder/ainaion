import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FRAME } from '../src/engine/gpu/frame-layout.ts';
import { defineStruct } from '../src/engine/gpu/struct-layout.ts';

test('struct offsets follow the declared field order', () => {
  const layout = defineStruct('Sample', [
    { name: 'matrix', type: 'mat4x4f' },
    { name: 'vector', type: 'vec4f' },
  ]);
  assert.deepEqual(layout.offsets, { matrix: 0, vector: 16 });
  assert.equal(layout.floats, 20);
  assert.match(layout.wgsl, /struct Sample \{\n {2}matrix: mat4x4f,\n {2}vector: vec4f,\n\}/);
});

test('the frame uniform fits WebGPU uniform alignment', () => {
  assert.equal((FRAME.floats * 4) % 16, 0);
});
