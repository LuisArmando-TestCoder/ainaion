/** @central A work keeps its shape, its colours and its matter when it is packed for the graphics card. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { foldedNormal, PACKED_WORK_BYTES, packedWork } from '../src/engine/mesh/packed-work.ts';
import { shellTrim, templeShell } from '../src/engine/mesh/temple-shell.ts';
import { WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';

function unfolded([across, along]: readonly [number, number]): readonly number[] {
  const up = 1 - Math.abs(across) - Math.abs(along);
  const under = Math.max(-up, 0);
  const opened = (value: number): number => value - (value >= 0 ? under : -under);
  const open = [opened(across), up, opened(along)];
  return open.map((value) => value / Math.hypot(...open));
}

test('every corner of the temple comes back as it was shaped', () => {
  for (const mesh of [templeShell(), shellTrim()]) {
    const { vertices, indices } = packedWork(mesh);
    const view = new DataView(vertices);
    let strayed = 0;
    indices.forEach((corner, index) => {
      const from = index * WORK_VERTEX_FLOATS;
      const at = corner * PACKED_WORK_BYTES;
      const exact = [0, 4, 8, 12].map((byte) => view.getFloat32(at + byte, true));
      const normal = unfolded([view.getInt16(at + 16, true) / 32767, view.getInt16(at + 18, true) / 32767]);
      const paint = [20, 22, 24].map((byte) => view.getUint16(at + byte, true) / 65535);
      if (exact.some((value, part) => value !== mesh[from + [0, 1, 2, 9][part]!])) strayed = Infinity;
      [...normal, ...paint].forEach((value, part) => (strayed = Math.max(strayed, Math.abs(value - mesh[from + 3 + part]!))));
    });
    assert.ok(strayed < 1e-4);
  }
});

test('the packed temple takes less than half the room', () => {
  const mesh = templeShell();
  const { vertices, indices } = packedWork(mesh);
  assert.ok(vertices.byteLength + indices.byteLength < mesh.byteLength / 2);
});

test('a corner without a normal is given one', () => {
  assert.deepEqual(foldedNormal(0, 0, 0), [0, 0]);
});
