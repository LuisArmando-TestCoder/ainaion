import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keptByPlace } from '../src/engine/math/kept-by-place.ts';
import { block, holderOf, inBlock, type Block } from '../src/engine/world/burrow/index.ts';
import { closerCells } from '../src/engine/world/roots/closer-cells.ts';
import { groundCellsOf, ROOT_GROUND, type RootSkin } from '../src/engine/world/roots/root-ground.ts';
import { createRng } from '../src/engine/rng/rng.ts';

const WIDE = 12;

function scatteredSkin(count: number, size: number): RootSkin {
  const random = createRng(5);
  const corners = Float32Array.from({ length: count }).fill(0);
  const placed = new Float32Array(count * 9);
  corners.forEach((_, triangle) => {
    const at = [random() * WIDE, random() * 4, random() * WIDE];
    for (let place = 0; place < 9; place++) placed[triangle * 9 + place] = at[place % 3]! + random() * size;
  });
  return { corners: placed, triangles: Uint32Array.from({ length: count * 3 }, (_, corner) => corner) };
}

const planOf = ({ corners, triangles }: RootSkin, triangle: number, axis: 0 | 2): readonly number[] => [0, 1, 2].map((corner) => corners[triangles[triangle + corner]! * 3 + axis]!);
const reaches = (along: readonly number[], metres: number): boolean => metres >= Math.min(...along) && metres <= Math.max(...along);

test('the cut cells miss no triangle over a spot, keep their order and hand over far fewer', () => {
  const skin = scatteredSkin(6000, 0.5);
  const cells = groundCellsOf(skin);
  const over = closerCells(skin, cells, ROOT_GROUND.cell);
  const random = createRng(9);
  let handed = 0;
  let met = 0;
  for (let spot = 0; spot < 200; spot++) {
    const [x, z] = [random() * WIDE, random() * WIDE];
    const listed = [...over(x, z)];
    const needed = Array.from({ length: 6000 }, (_, each) => each * 3).filter((triangle) => reaches(planOf(skin, triangle, 0), x) && reaches(planOf(skin, triangle, 2), z));
    assert.deepEqual(needed.filter((triangle) => !listed.includes(triangle)), []);
    assert.deepEqual(listed, listed.toSorted((one, other) => one - other));
    handed += listed.length;
    met += needed.length;
  }
  assert.ok(met > 200, `only ${met} triangles lay over the spots`);
  assert.ok(handed < (200 * cells.listed.length) / (cells.wide * cells.long) / 5, `${handed} triangles handed over`);
  assert.equal(over(-5, 3).length, 0);
});

test('a spot is held by many blocks exactly when one of them holds it', () => {
  const random = createRng(3);
  const blocks = Array.from({ length: 80 }, (): Block => {
    const [x, y, z] = [random() * 40 - 20, random() * 6, random() * 40 - 20];
    return block([x, x + random() * 9], [y, y + 3], [z, z + random() * 9]);
  });
  const holds = holderOf(blocks, 0.05);
  const spots = Array.from({ length: 2000 }, () => [random() * 50 - 25, random() * 9, random() * 50 - 25] as const);
  const held = spots.filter((spot) => blocks.some((each) => inBlock(each, spot, 0.05)));
  assert.ok(held.length > 200 && held.length < 1800, `${held.length} of the spots are held`);
  assert.deepEqual(spots.filter((spot) => holds(spot)), held);
});

test('what was asked before is not looked for again, and a place never gets the answer of another', () => {
  let looks = 0;
  const ask = keptByPlace((x, z) => {
    looks++;
    return `${x} ${z}`;
  });
  const places = Array.from({ length: 300 }, (_, each) => [each * 0.37 - 50, each * -0.11] as const);
  for (const [x, z] of [...places, ...places.toReversed()]) assert.equal(ask(x, z), `${x} ${z}`);
  assert.ok(looks < 450, `looked ${looks} times for 300 places`);
});
