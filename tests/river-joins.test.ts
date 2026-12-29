/** @central Two rivers that meet are one water: the side river ends in the middle of the other one, lies level with it from the bank on, and never rises on its way there. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAVE_RIVER } from '../src/engine/world/roots/cave-rivers.ts';
import { jointsOf } from '../src/engine/world/rivers/river-joins.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const NETS = { 'the caves': CAVE_RIVER.net(), 'the open land': VOLUNA_OF_THE_WORLD.rivers!.netOf(WORLD_SEED) };

for (const [name, { lines }] of Object.entries(NETS)) {
  const met = jointsOf(lines).flatMap((joint, river) => (joint ? [{ side: lines[river]!, taking: lines[joint.into]![joint.index]! }] : []));

  test(`${name}: a side river ends level with the river that takes it in, and lies wholly inside it there`, () => {
    assert.ok(met.length > 0);
    for (const { side, taking } of met) {
      const end = side.at(-1)!;
      assert.ok(Math.abs(end.level - taking.level) < 1e-6);
      assert.ok(end.half < taking.half);
      assert.equal(end.leaves, 1);
    }
  });

  test(`${name}: a side river never rises on its way into the other`, () => {
    for (const { side } of met) side.forEach(({ level }, index) => assert.ok(index === 0 || level <= side[index - 1]!.level + 1e-9));
  });
}
