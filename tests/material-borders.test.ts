import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BORDERED_MATERIALS, borderShare, MATERIAL_BORDERS, materialBordersWgsl } from '../src/engine/world/material-borders.ts';

test('a material shows its border only where it gives way to another', () => {
  BORDERED_MATERIALS.forEach((material) => {
    const border = MATERIAL_BORDERS[material];
    assert.equal(borderShare(border, 0), 0);
    assert.equal(borderShare(border, 1), 0);
    assert.equal(borderShare(border, border.strongestAt), border.strength);
  });
});

test('every material reacts in its own way, and a planet may choose otherwise', () => {
  assert.equal(new Set(BORDERED_MATERIALS.map((material) => MATERIAL_BORDERS[material].tint.join())).size, BORDERED_MATERIALS.length);
  const own = materialBordersWgsl({ sand: { tint: [0.1234, 1, 1], strength: 0.5, strongestAt: 0.5 } });
  assert.ok(own.includes('vec3f(0.1234, 1.0000, 1.0000)'));
  assert.ok(!materialBordersWgsl().includes('0.1234'));
});
