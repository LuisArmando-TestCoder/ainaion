/** @central The road of the great bridge as one walks it: from the last tread before either gate it goes on without a gap and straight ahead, no stone of the fortress and no brink of the rift stands in it, and in the west it runs on until a path of the wood takes it up. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, dot, length, normalize, sub, type Vec3 } from '../src/engine/math/index.ts';
import { ROAD, roadPiece } from '../src/engine/mesh/bridges/index.ts';
import { WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { approachOf, APPROACH } from '../src/engine/world/bridges/index.ts';
import { GREAT_BRIDGE, greatRoads, isBuiltOn } from '../src/engine/world/planets/voluna-ways.ts';
import { GORGE, intoWall } from '../src/engine/world/roots/gorge.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const { trails, shape: { radius } } = VOLUNA_OF_THE_WORLD;
const bridge = trails!.bridgesOf(WORLD_SEED).at(-1)!;
const roads = trails!.roadsOf(WORLD_SEED);
const LONGEST_STEP = 1.4;
const STRAIGHT_ON = 4;
const onBridge = (at: Vec3): readonly [front: number, side: number] => {
  const away = sub(at, bridge.foot);
  return [dot(away, bridge.ahead), dot(away, bridge.aside)];
};

test('from the last tread before either gate the road goes on, straight ahead and without a gap', () => ([-1, 1] as const).forEach((end, index) => {
  const last = approachOf(bridge, end).at(-1)!;
  const brink = end * last.front + APPROACH.going / 2;
  const road = roads[index]!.map(onBridge);
  const gap = end * road[0]![0] - brink;
  assert.ok(gap >= 0 && gap < 1, `${gap.toFixed(2)} m between the last tread and the road`);
  road.filter(([front]) => end * front - brink < STRAIGHT_ON).forEach(([front, side]) => assert.ok(Math.abs(side) < 0.4, `${side.toFixed(2)} m aside ${(end * front - brink).toFixed(1)} m out`));
}));

test('the stones begin at the tread, as wide as it, and none is missing there', () => ([-1, 1] as const).forEach((end, index) => {
  const road = roads[index]!;
  const { mesh, foot, ahead } = roadPiece(road, { from: 0, to: 6 }, 7);
  const whole = Array.from({ length: mesh.length / WORK_VERTEX_FLOATS }, (_, vertex) => mesh.subarray(vertex * WORK_VERTEX_FLOATS, vertex * WORK_VERTEX_FLOATS + 3));
  const nearest = Math.min(...whole.map(([x]) => x!)) + dot(sub(foot, road[0]!), ahead);
  assert.ok(nearest < 0.5, `the first stone lies ${nearest.toFixed(2)} m from the beginning`);
  const wide = Math.max(...whole.map(([, , z]) => z!)) - Math.min(...whole.map(([, , z]) => z!));
  assert.ok(wide > 2 && wide < 2 * approachOf(bridge, end).at(-1)!.half + 1, `${wide.toFixed(2)} m wide`);
  assert.equal(mesh.length % (6 * ROAD.stones), 0);
}));

test('the road has no gap, and keeps off the walls and the rift', () => {
  roads.forEach((road) => road.slice(1).forEach((at, index) => assert.ok(distanceBetween(at, road[index]!) < LONGEST_STEP)));
  greatRoads().flat().forEach(([x, z]) => {
    assert.ok(!isBuiltOn(x, z, 0.2) || Math.abs(z - GREAT_BRIDGE.inward) < 2, `stone stands on the road at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    assert.ok(intoWall(x, GORGE.rim, z) > 4, `the road comes to the brink at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  });
});

test('in the west the road runs into a path of the wood, where that path can be seen', () => {
  const end = normalize(roads[0]!.at(-1)!);
  const nearest = Math.min(...trails!.pathsOf(WORLD_SEED).flat().map((at) => distanceBetween(at, end) * radius));
  assert.ok(nearest < 0.5, `it ends ${nearest.toFixed(1)} m from the nearest path`);
  assert.ok(trails!.metres.measure(end, WORLD_SEED) < 0.5);
  assert.ok(VOLUNA_OF_THE_WORLD.woodsOpen!.measure(end, WORLD_SEED) > 0.95, 'the path is hidden by the open lawn there');
  assert.ok(Math.abs(length(roads[0]!.at(-1)!) - radius) < 40);
});
