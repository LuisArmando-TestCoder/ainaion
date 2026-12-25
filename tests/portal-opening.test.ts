/** @central Every portal opens from the smallest hole to the largest: each hole lies inside every later one, and the room its outline has grows with it. scripts/verify-portals.mjs watches the drawn outline itself. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DoorSpot } from '../src/engine/life/monster.ts';
import { doorPair } from '../src/engine/physics/monster-door.ts';
import { PORTAL, type Portal, portalOn } from '../src/engine/world/portal.ts';
import { holeOf, outlineRoomOf } from '../src/engine/world/portal-opening.ts';
import { RUIN_PORTAL } from '../src/engine/world/ruin-portals.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const STEPS = 200;
const standard = portalOn([0, PLANET.radius, 0], [0, PLANET.radius, 9]);
const portals: Readonly<Record<string, Portal>> = {
  standard,
  'as tall as a tree': portalOn([0, PLANET.radius, 0], [0, PLANET.radius, 9], RUIN_PORTAL),
  'of ink': { ...standard, outline: 'ink' },
};
const moments = Array.from({ length: STEPS + 1 }, (_, step) => step / STEPS);

function edgesOf(portal: Portal): readonly number[] {
  const { middle, width, height } = holeOf(portal);
  return [width / 2, middle + height / 2, height / 2 - middle];
}

for (const [name, portal] of Object.entries(portals)) {
  test(`a portal ${name} grows from nothing to its full size and never draws back`, () => {
    const holes = moments.map((openness) => edgesOf({ ...portal, openness }));
    const rooms = moments.map((openness) => outlineRoomOf({ ...portal, openness }));
    assert.equal(holeOf({ ...portal, openness: 0 }).share, 0);
    assert.equal(rooms[0], 0);
    assert.deepEqual(holeOf({ ...portal, openness: 1 }), { share: 1, middle: 0, width: portal.width, height: portal.height });
    for (let step = 1; step <= STEPS; step++) {
      holes[step]!.forEach((edge, side) => assert.ok(edge > holes[step - 1]![side]!, `side ${side} draws back at ${moments[step]}`));
      assert.ok(rooms[step]! >= rooms[step - 1]!, `the outline's room shrinks at ${moments[step]}`);
    }
  });
}

test('a portal without an openness is wide open', () => {
  assert.equal(holeOf(standard).share, 1);
});

test('a portal opens around the waist of whoever stands before it', () => {
  const { middle } = holeOf({ ...standard, openness: 0 });
  assert.equal(middle + standard.height / 2 - PORTAL.sunk, PORTAL.walkerMiddle);
});

test('both ends of every door the Wendigo opens are outlined in ink, and no other portal is', () => {
  const spot = (x: number): DoorSpot => ({ ground: [x, PLANET.radius, 0], facing: [0, 0, 1] });
  const { near, far } = doorPair({ here: spot(0), there: spot(30), openness: 0.5 });
  assert.deepEqual([near.outline, far.outline], ['ink', 'ink']);
  assert.equal(standard.outline, undefined);
});
