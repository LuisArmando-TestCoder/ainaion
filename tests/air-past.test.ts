/** @central The air seen round a falling body: it parts before the body and closes behind it, hands and feet draw the road they took, and it stays within what one draw can hold. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { anglesOf, shapedBody } from '../src/engine/anim/index.ts';
import { airPast, type BodyInAir, partedBy, PLUME, roadOf } from '../src/engine/life/index.ts';
import { distanceBetween, length, sub, type Vec3 } from '../src/engine/math/index.ts';

const pose = shapedBody(anglesOf('spread'));
const falling = (speed: number, spin: Vec3 = [0, 0, 0]): BodyInAir => ({ pose, centre: [0, 0, 0], velocity: [0, -speed, 0], spin, density: 1.2 });
const DOWN: Vec3 = [0, -1, 0];

test('still air is not drawn, fast air is, and never more of it than there is room for', () => {
  assert.equal(airPast(falling(3)).length, 0);
  const seen = [20, 55, 95].map((speed) => airPast(falling(speed, [9, 0, 0])).filter(({ strength }) => strength > 0));
  assert.ok(seen.every((puffs) => puffs.length > 80 && puffs.length < 0.8 * PLUME.most), seen.map((puffs) => puffs.length).join());
  const strongest = seen.map((puffs) => Math.max(...puffs.map(({ strength }) => strength)));
  assert.ok(strongest[0]! < strongest[1]!);
});

test('the air parts round the body and closes behind it', () => {
  const beside: Vec3 = [pose.chest[0] + 0.05, pose.chest[1], pose.chest[2]];
  const opened = partedBy(pose, DOWN, beside);
  assert.ok(distanceBetween(opened, pose.chest) > 0.3);
  const [before, behind] = [[0.05, -4, 0], [0.05, 30, 0]] as const satisfies readonly Vec3[];
  assert.ok(distanceBetween(partedBy(pose, DOWN, before), before) < 1e-6);
  assert.ok(distanceBetween(partedBy(pose, DOWN, behind), behind) < 0.05);
});

test('a ribbon lies on the road the hand took', () => {
  const body = falling(50, [0, 6, 0]);
  assert.ok(distanceBetween(roadOf(pose.handR, body, 0), pose.handR) < 1e-9);
  const ago = roadOf(pose.handR, body, 0.1);
  assert.ok(Math.abs(ago[1] - pose.handR[1] - 5) < 1e-9);
  assert.ok(Math.abs(length([ago[0], 0, ago[2]]) - length([pose.handR[0], 0, pose.handR[2]])) < 1e-9);
  assert.ok(length(sub(ago, pose.handR)) > 5);
});

test('the same moment always shows the same air', () => assert.deepEqual(airPast(falling(50)), airPast(falling(50))));

test('the air round the body is drawn over both planets', () => {
  const pipeline = readFileSync('src/engine/gpu/view-pipeline.ts', 'utf8');
  assert.match(pipeline, /const LAND: .*\bburning\b/);
  assert.match(pipeline, /const inRoots = .*\bairOverVoluna\b/);
});
