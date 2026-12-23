/** @central Lamp posts stand lit on their own spot all night, float dark in the air all day, and pass between the two without a jump. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GARDEN_VERTEX_FLOATS, gardenMesh, gardenPaints } from '../src/engine/mesh/garden-mesh.ts';
import { FIREFLIES } from '../src/engine/world/fireflies.ts';
import { FLOATING_LAMPS, floatingLampPose } from '../src/engine/world/floating-lamps.ts';
import { GARDEN_FURNITURE, GARDEN_OBJECT_KINDS, GARDEN_OBJECTS } from '../src/engine/world/garden-objects.ts';
import { DAY_SECONDS, sunDirection } from '../src/engine/world/sky.ts';

const UP = [0.8, 0.36, -0.48] as const;
const OWNS = [0, 0.13, 0.37, 0.52, 0.71, 0.99];
const STEP = 1 / 60;

const elevationAt = (seconds: number): number => sunDirection(seconds).reduce((sum, value, axis) => sum + value * UP[axis]!, 0);
const poseAt = (seconds: number, own: number) => floatingLampPose(elevationAt(seconds), seconds, own);

test('lamps stand lit on their own spot by night and hang dark in the air by day', () => {
  for (const own of OWNS) {
    for (let seconds = 0; seconds < DAY_SECONDS; seconds += 3) {
      const { lift, lit, offset, sway, turn } = poseAt(seconds, own);
      if (elevationAt(seconds) < FLOATING_LAMPS.earliestSun) {
        assert.equal(lit, 1);
        assert.ok([lift, turn, ...offset, ...sway].every((value) => Math.abs(value) === 0));
      }
      if (elevationAt(seconds) > FLOATING_LAMPS.earliestSun + FLOATING_LAMPS.staggerSun + FLOATING_LAMPS.liftSun) {
        assert.equal(lift, 1);
        assert.equal(lit, 0);
        assert.ok(offset[1] > 0.9, 'it hangs clear of the ground');
      }
      assert.ok(offset[1] >= 0, 'it never sinks into the ground');
    }
  }
});

test('through a whole day a lamp drifts gently and never jumps', () => {
  for (const own of OWNS) {
    let last = poseAt(0, own);
    for (let step = 1; step <= DAY_SECONDS / STEP; step++) {
      const pose = poseAt(step * STEP, own);
      const moved = Math.sqrt(pose.offset.reduce((sum, value, axis) => sum + (value - last.offset[axis]!) ** 2, 0));
      assert.ok(moved < 1 * STEP, `moved ${moved} m in a step at ${step * STEP} s`);
      assert.ok(Math.abs(pose.turn - last.turn) < 0.3 * STEP);
      last = pose;
    }
  }
});

test('fireflies and lamps are the same yellow', () => {
  for (const channel of [1, 2] as const) {
    assert.ok(Math.abs(FIREFLIES.glow[channel] / FIREFLIES.glow[0] - GARDEN_OBJECTS.glow[channel] / GARDEN_OBJECTS.glow[0]) < 1e-9);
  }
  assert.ok(FIREFLIES.glow[1] > FIREFLIES.glow[0] * 0.55, 'yellow, not orange');
});

test('garden meshes are sound: finite, unit normals, every index and paint in range', () => {
  const parts = GARDEN_OBJECT_KINDS.reduce((sum, kind) => sum + GARDEN_FURNITURE[kind].length, 0);
  assert.equal(gardenPaints().length, parts * 8);
  for (const kind of GARDEN_OBJECT_KINDS) {
    const { vertices, indices } = gardenMesh(kind);
    const count = vertices.length / GARDEN_VERTEX_FLOATS;
    assert.ok(indices.every((index) => index < count));
    assert.ok(vertices.every(Number.isFinite));
    for (let vertex = 0; vertex < count; vertex++) {
      const [, , , part, x, y, z] = vertices.subarray(vertex * GARDEN_VERTEX_FLOATS) as unknown as [number, number, number, number, number, number, number];
      assert.ok(part < parts);
      assert.ok(Math.abs(Math.sqrt(x * x + y * y + z * z) - 1) < 1e-4, `${kind} vertex ${vertex}`);
    }
    assert.ok(indices.length / 3 < 6000, `${kind} has ${indices.length / 3} triangles`);
  }
});
