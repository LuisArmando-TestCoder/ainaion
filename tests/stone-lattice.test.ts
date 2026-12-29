/** @central Holds that the rift is worked out by the cheapest way its router allows and still comes out the same: wherever its skin runs, the lattice holds the very densities of its stone, and on the plain round its rim no stone is asked at all. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROOT_MESH } from '../src/engine/mesh/roots/root-mesh.ts';
import { stoneCubes } from '../src/engine/mesh/roots/stone-lattice.ts';
import type { Box } from '../src/engine/world/density/density.ts';
import { GORGE } from '../src/engine/world/roots/gorge.ts';
import { ROOT_STONE, shapeRoots } from '../src/engine/world/roots/root-shape.ts';

const shape = shapeRoots();
const { voxel, farVoxel } = ROOT_MESH;
const CORE = ROOT_STONE.core.min;
const boxFrom = ([x, y, z]: readonly [number, number, number], cubes: number): Box => ({ min: [CORE[0] + x * 26.25, CORE[1] + y * 26.25, CORE[2] + z * 26.25], max: [CORE[0] + (x + cubes) * 26.25, CORE[1] + (y + cubes) * 26.25, CORE[2] + (z + cubes) * 26.25] });

function asksOver(box: Box, step: number): { readonly asked: number; readonly wrong: number; readonly crossings: number; readonly spots: number } {
  let [asked, wrong, crossings, spots] = [0, 0, 0, 0];
  const counted = { ...shape, stone: (x: number, y: number, z: number): number => {
    asked++;
    return shape.stone(x, y, z);
  } };
  for (const cube of stoneCubes(counted, box, step)) {
    if (!cube) continue;
    const { from: [x, y, z], values, size } = cube;
    const truth = Float32Array.from(values, (_, at) => shape.stone(x + (at % size) * step, y + (Math.floor(at / size) % size) * step, z + Math.floor(at / size ** 2) * step));
    spots += truth.length;
    truth.forEach((value, at) => {
      const isEdge = [[1, at % size], [size, Math.floor(at / size) % size], [size * size, Math.floor(at / size ** 2)]].some(([stride, place]) => place! + 1 < size && (truth[at + stride!]! > 0) !== (value > 0));
      if (isEdge) crossings++;
      if ((isEdge && value !== values[at]) || (value > 0) !== (values[at]! > 0)) wrong++;
    });
  }
  return { asked, wrong, crossings, spots };
}

test('the lattice holds the very stone wherever the skin runs, and asks for less than three quarters of it', () => {
  const boxes = [boxFrom([7, 2, 0], 2), boxFrom([7, 6, 5], 2), boxFrom([0, 6, 0], 2), boxFrom([7, -2, -2], 2)];
  const all = boxes.map((box) => asksOver(box, voxel));
  assert.deepEqual(all.map(({ wrong }) => wrong), boxes.map(() => 0));
  assert.ok(all.reduce((sum, { crossings }) => sum + crossings, 0) > 1000);
  const [asked, spots] = [all.reduce((sum, each) => sum + each.asked, 0), all.reduce((sum, each) => sum + each.spots, 0)];
  assert.ok(asked < (spots * 3) / 4, `${asked} of ${spots}`);
});

test('on the plain round the rim the router needs no stone, only a height', () => {
  const [x, , z] = ROOT_STONE.bounds.min;
  const { asked, wrong, crossings } = asksOver({ min: [x - 53, GORGE.rim - 26, z - 26], max: [x - 27, GORGE.rim + 26, z] }, farVoxel / 2);
  assert.deepEqual({ asked, wrong }, { asked: 0, wrong: 0 });
  assert.ok(crossings > 0);
});
