import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { createSight } from '../src/engine/world/voxel-sight.ts';
import { CELL_KINDS, createVolume, VOXEL, type Solid } from '../src/engine/world/voxel-volume.ts';
import { voxelCellOf, walkCells, type VoxelCell } from '../src/engine/world/voxel-walk.ts';

const THIN = 0.04;
const wallAt = (x: number): Solid => (point) => Math.abs(point[0] - x) < THIN / 2;
const floor: Solid = (point) => point[1] < 0;

function cellsBetween(from: Vec3, to: Vec3, size: number): VoxelCell[] {
  const cells: VoxelCell[] = [];
  walkCells(from, to, size, (cell) => {
    cells.push([...cell]);
    return false;
  });
  return cells;
}

test('the grid walk visits each cell once, in order, each one touching the last by a face', () => {
  const cells = cellsBetween([0.2, 0.3, 0.1], [7.6, -3.2, 4.9], 1);
  assert.deepEqual(cells[0], [0, 0, 0]);
  assert.deepEqual(cells.at(-1), voxelCellOf([7.6, -3.2, 4.9], 1));
  cells.slice(1).forEach((cell, index) => {
    const moved = cell.map((value, axis) => Math.abs(value - cells[index]![axis]!));
    assert.equal(moved[0]! + moved[1]! + moved[2]!, 1, `step ${index} moved ${moved}`);
  });
  assert.equal(new Set(cells.map(String)).size, cells.length);
});

test('the grid walk hands each cell the share of the segment that lies inside it', () => {
  const [from, to]: [Vec3, Vec3] = [[-2.5, 0.5, 0.5], [3.5, 0.5, 0.5]];
  let last = 0;
  walkCells(from, to, 1, (cell, enters, leaves) => {
    assert.ok(Math.abs(enters - last) < 1e-12 && leaves > enters);
    const middle = from[0] + (to[0] - from[0]) * (enters + leaves) / 2;
    assert.equal(Math.floor(middle), cell[0]);
    last = leaves;
    return false;
  });
  assert.equal(last, 1);
});

test('a walk along one axis, a walk of no length and a walk backwards all end where they should', () => {
  assert.equal(cellsBetween([0.5, 0.5, 0.5], [0.5, 0.5, 0.5], 1).length, 1);
  assert.deepEqual(cellsBetween([0.5, 0.5, 2.5], [0.5, 0.5, -1.5], 1).map((cell) => cell[2]), [2, 1, 0, -1, -2]);
});

test('cells are classified once as air, ground or boundary and kept in bricks', () => {
  let asked = 0;
  const volume = createVolume((point) => {
    asked++;
    return floor(point);
  });
  assert.equal(volume.kindOf([0, 3, 0]), CELL_KINDS.air);
  assert.equal(volume.kindOf([0, -3, 0]), CELL_KINDS.ground);
  const sloped = createVolume((point) => point[1] < 0.1 + 0.2 * point[0]);
  assert.equal(sloped.kindOf([0, 0, 0]), CELL_KINDS.boundary);
  const before = asked;
  volume.kindOf([0, 3, 0]);
  assert.equal(asked, before, 'a known cell is not classified again');
  assert.equal(volume.bricks(), 2);
});

test('sight stops at a wall thinner than any sampling step, and reports where', () => {
  const sight = createSight(createVolume(wallAt(5.013)));
  const [from, to]: [Vec3, Vec3] = [[0.2, 1.1, 0.3], [10.2, 1.4, 0.9]];
  assert.ok(!sight.clear(from, to), 'the thin wall blocks the view');
  const hit = from[0] + (to[0] - from[0]) * sight.clearShare(from, to);
  assert.ok(Math.abs(hit - 5.013) < VOXEL.fineStep, `stopped at x ${hit}`);
  assert.ok(sight.clear(from, [4.9, 1.2, 0.5]), 'short of the wall the view is clear');
});

test('sight grazing just above the ground is clear and just below it is not', () => {
  const sight = createSight(createVolume(floor));
  assert.ok(sight.clear([0, 0.02, 0], [40, 0.02, 3]));
  assert.ok(!sight.clear([0, 0.3, 0], [40, -0.02, 3]));
  assert.equal(sight.clearShare([0, 1, 0], [0, 2, 0]), 1);
  assert.equal(sight.clearShare([0, -1, 0], [0, -2, 0]), 0);
});
