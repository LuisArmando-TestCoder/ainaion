import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { PACES, type Ground, type WalkerIntent } from '../src/engine/physics/walker.ts';
import { fromRuinFrame, highestUnder, inRuin, inRuinFrame, ruinOn, ruinTopUnder, withRuins } from '../src/engine/world/ruins.ts';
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

const RADIUS = 420;
const ruin = ruinOn([0, RADIUS, 0], [0, RADIUS, 10]);
const flatBall: Solid = (point) => Math.hypot(...point) < RADIUS;
const over = (x: number, z: number): Vec3 => {
  const point = fromRuinFrame(ruin, [x, 0, z]);
  const far = Math.hypot(...point);
  return [point[0] / far, point[1] / far, point[2] / far];
};

test('ruin walls raise the walkable ground by their height, and the arch leaves its doorway open', () => {
  const top = (x: number): number => ruinTopUnder(ruin, over(x, 0.5), RADIUS) - RADIUS;
  assert.ok(Math.abs(top(-7.5) - 0.5) < 0.1, 'first stair');
  assert.ok(Math.abs(top(-6.5) - 1) < 0.1, 'second stair');
  assert.ok(Math.abs(top(-0.5) - 1) < 0.1, 'the low wall');
  assert.ok(Math.abs(top(8) - 3.5) < 0.1, 'the high wall');
  assert.ok(Math.abs(top(4)) < 0.1, 'under the arch the ground is the ground');
  assert.ok(Math.abs(top(2.5) - 3) < 0.1, 'an arch column');
  assert.ok(Math.abs(ruinTopUnder(ruin, over(4, 6), RADIUS) - RADIUS) < 1e-9, 'beside the ruin nothing changes');
});

test('the lintel of the arch is stone overhead and air below', () => {
  assert.ok(inRuin(ruin, fromRuinFrame(ruin, [4, 3.5, 0.5])));
  assert.ok(!inRuin(ruin, fromRuinFrame(ruin, [4, 1.5, 0.5])));
});

test('sight passes through the arch and stops at the walls beside it', () => {
  const sight = createSight(createVolume(withRuins(flatBall, [ruin])));
  const eye = fromRuinFrame(ruin, [4, 1.6, 8]);
  assert.ok(sight.clear(eye, fromRuinFrame(ruin, [4, 1.6, -8])), 'through the doorway');
  assert.ok(!sight.clear(eye, fromRuinFrame(ruin, [8, 1.6, -8])), 'the high wall is in the way');
  assert.ok(!sight.clear(fromRuinFrame(ruin, [4, 3.5, 8]), fromRuinFrame(ruin, [4, 3.5, -8])), 'the lintel is in the way');
});

function runAt(x: number, intent: WalkerIntent): { readonly feats: ReadonlySet<string>; readonly endsAt: Vec3; readonly blocked: boolean } {
  const ground: Ground = { under: (direction) => ({ radius: highestUnder([ruin], direction, RADIUS) }) };
  const simulation = createSimulation(ground, over(x, 7), ruin.forward.map((part) => -part) as unknown as Vec3);
  const feats = new Set<string>();
  let blocked = false;
  for (let frame = 0; frame < 240; frame++) {
    simulation.step(intent, 1 / 60);
    feats.add(simulation.walker().feat);
    blocked ||= simulation.walker().blocked;
  }
  return { feats, endsAt: inRuinFrame(ruin, simulation.walker().position), blocked };
}

test('the being vaults the low ruin wall at a sprint, walks through the arch, and is stopped by the high wall', () => {
  const vaulted = runAt(-0.5, { forward: PACES.sprint, turn: 0 });
  assert.ok(vaulted.feats.has('vault'), `feats were ${[...vaulted.feats]}`);
  assert.ok(vaulted.endsAt[2] < 0, 'it ends beyond the wall');
  const through = runAt(4, { forward: PACES.jog, turn: 0 });
  assert.ok(through.endsAt[2] < 0 && !through.blocked, 'the doorway is open');
  const stopped = runAt(8, { forward: PACES.jog, turn: 0 });
  assert.ok(stopped.blocked && stopped.endsAt[2] > 1, 'the high wall holds');
});

const CORE: readonly ('pelvis' | 'belly' | 'chest' | 'neck' | 'head')[] = ['pelvis', 'belly', 'chest', 'neck', 'head'];

function coreAgainstStone(x: number, intent: WalkerIntent): { readonly inStone: string[]; readonly fastestHead: number } {
  const ground: Ground = { under: (direction) => ({ radius: highestUnder([ruin], direction, RADIUS) }) };
  const simulation = createSimulation(ground, over(x, 6), ruin.forward.map((part) => -part) as unknown as Vec3);
  const inStone = new Set<string>();
  let fastestHead = 0;
  let headBefore = simulation.body().head;
  for (let frame = 0; frame < 240; frame++) {
    simulation.step(intent, 1 / 60);
    const body = simulation.body();
    CORE.filter((joint) => inRuin(ruin, body[joint])).forEach((joint) => inStone.add(joint));
    fastestHead = Math.max(fastestHead, Math.hypot(body.head[0] - headBefore[0], body.head[1] - headBefore[1], body.head[2] - headBefore[2]) * 60);
    headBefore = body.head;
  }
  return { inStone: [...inStone], fastestHead };
}

test('meeting a wall, the being stays outside the stone and its head never thrashes', () => {
  const HEAD_TOP_SPEED = 25;
  const meetings: readonly (readonly [string, number, WalkerIntent])[] = [
    ['sprinting at the 2 m block', -4, { forward: PACES.sprint, turn: 0 }],
    ['jogging at the 2 m block', -4, { forward: PACES.jog, turn: 0 }],
    ['walking at the 2 m block', -4, { forward: PACES.walk, turn: 0 }],
    ['sprinting at the high wall', 8, { forward: PACES.sprint, turn: 0 }],
    ['jogging at the high wall', 8, { forward: PACES.jog, turn: 0 }],
    ['sprinting at the low wall', -0.5, { forward: PACES.sprint, turn: 0 }],
  ];
  for (const [name, x, intent] of meetings) {
    const met = coreAgainstStone(x, intent);
    assert.deepEqual(met.inStone, [], `${name}: ${met.inStone} entered the stone`);
    assert.ok(met.fastestHead < HEAD_TOP_SPEED, `${name}: the head moved at ${met.fastestHead.toFixed(1)} m/s`);
  }
});
