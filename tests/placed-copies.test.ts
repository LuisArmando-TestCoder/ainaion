/** @central Every copy of a repeated part is written where the shader reads it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rowsOf } from '../src/engine/gpu/mountain-works-pass.ts';
import { ROCK_INSTANCE, ROCK_PLACEMENT_WGSL } from '../src/engine/gpu/shaders/rock.wgsl.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';

const FLOATS_OF_A_FIELD = 4;

test('the writer of copies steps as far as the shader that reads them', () => {
  const body = /struct RockInstance \{([^}]*)\}/.exec(ROCK_PLACEMENT_WGSL)![1]!;
  const step = body.match(/: vec4f/g)!.length * FLOATS_OF_A_FIELD;
  const feet: readonly Vec3[] = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
  const ahead: Vec3 = [0, 1, 0];
  const rows = rowsOf({ mesh: new Float32Array(0), foot: feet[0]!, ahead, own: 0, middle: feet[0]!, reach: 1, copies: feet.map((foot, own) => ({ foot, own })) });
  assert.equal(rows.length, feet.length * step);
  feet.forEach((foot, own) => {
    const from = own * step;
    assert.deepEqual([...rows.subarray(from + ROCK_INSTANCE.offsets.foot!, from + ROCK_INSTANCE.offsets.foot! + 3)], [...foot], `the foot of copy ${own}`);
    assert.deepEqual([...rows.subarray(from + ROCK_INSTANCE.offsets.ahead!, from + ROCK_INSTANCE.offsets.ahead! + FLOATS_OF_A_FIELD)], [...ahead, own], `the way of copy ${own}`);
  });
});
