/** @central Holds the paint of the rock under the earth to the water that runs beside it: wherever a brook has fallen to, the rock is wet at its water line and in its bed, and dry above. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WaterCourse } from '../src/engine/world/rivers/index.ts';
import { CAVE_RIVER, RIFT_RIVER } from '../src/engine/world/roots/cave-rivers.ts';
import { OVER_WATER, wetShareAt } from '../src/engine/world/roots/over-water.ts';

const metresOver = (share: number): number => OVER_WATER.dryFrom - OVER_WATER.span * (Math.round(share * 255) / 255);

for (const course of [CAVE_RIVER, RIFT_RIVER] satisfies WaterCourse[]) {
  const levels = course.net().lines.flat().flatMap(({ at: [x, z] }) => {
    const water = course.waterAt(x, z);
    return water ? [{ x, z, level: water.level }] : [];
  });

  test(`${course.plan.name}: the rock knows the water line at every height the brooks run at`, () => {
    const heights = levels.map(({ level }) => level);
    assert.ok(Math.max(...heights) - Math.min(...heights) > OVER_WATER.span, 'the brooks do not fall enough to try this');
    for (const { x, z, level } of levels) {
      for (const over of [-0.5, 0, 0.5, 1.5]) {
        const seen = metresOver(wetShareAt([x, level + over, z]));
        assert.ok(Math.abs(seen - over) < 0.01, `${over} m over the water at ${x.toFixed(1)}, ${z.toFixed(1)} is painted as ${seen.toFixed(2)} m`);
      }
    }
  });

  test(`${course.plan.name}: rock high over the water or far under it is dry`, () => {
    for (const { x, z, level } of levels) {
      assert.equal(wetShareAt([x, level + OVER_WATER.dryFrom + 0.01, z]), 0);
      assert.equal(wetShareAt([x, level - OVER_WATER.under - 0.01, z]), 0);
    }
  });
}
