/** @central A stone in the woods has one shape. These tests lay its mesh and ask the feet the same places. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vec3 } from '../src/engine/math/index.ts';
import { createParts, SOLID_FLOATS } from '../src/engine/mesh/woodland/parts.ts';
import { WOOD_STONES, woodStone, type WoodStoneKind } from '../src/engine/world/woodland/index.ts';

const VARIANTS = [0, 1, 2, 3];
const KINDS = Object.keys(WOOD_STONES) as readonly WoodStoneKind[];
const OFF_BY = 0.005;
const GRAZED = 0.03;
const CROWN = 0.5;

test('feet stand on a stone of the woods where its mesh is', () => {
  for (const kind of KINDS) for (const variant of VARIANTS) {
    const stone = woodStone(kind, variant);
    const parts = createParts();
    parts.stone(stone, [1, 1, 1]);
    const { corners } = parts.solids();
    const off = Array.from({ length: corners.length / SOLID_FLOATS }, (_, corner) => corners.subarray(corner * SOLID_FLOATS, corner * SOLID_FLOATS + 3) as unknown as Vec3)
      .filter(([x, y, z]) => y > stone.lies && Math.hypot(x / stone.reach[0], z / stone.reach[2]) < CROWN)
      .map(([x, y, z]) => (y - stone.topOver(x, z)) / stone.reach[1]);
    const grazed = off.filter((share) => share > OFF_BY).length / off.length;
    assert.ok(grazed < GRAZED, `${kind} ${variant} holds feet under its mesh on ${grazed} of its crown`);
  }
});

test('a stone of the woods is broken into its own shape, and no two are alike', () => {
  for (const kind of KINDS) {
    const tops = VARIANTS.map((variant) => woodStone(kind, variant).topOver(0, 0));
    const sides = VARIANTS.map((variant) => woodStone(kind, variant).reachToward([0.6, 0.8, 0]).far);
    assert.equal(new Set(sides).size, VARIANTS.length);
    tops.forEach((top) => assert.ok(top > 0.3 * WOOD_STONES[kind].reach[1]));
  }
});
