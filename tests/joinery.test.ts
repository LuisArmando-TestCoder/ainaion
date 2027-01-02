/** @central Holds what is laid along the walls and stairs of a building: a moulding and a bay sink into the very wall they stand on, bays fill their wall without a gap, and a handrail runs at one height over every step of its flight. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bayFaces, mouldingFaces, type SettlingCorner } from '../src/engine/mappings/geometry/index.ts';
import { add, type Vec3 } from '../src/engine/math/vec3.ts';
import { block, flightsIn, handrailsIn } from '../src/engine/world/burrow/index.ts';
import { HOTEL_JOINERY } from '../src/engine/mesh/hotel/hotel-joinery.ts';
import { HOTEL_STAIRS } from '../src/engine/world/hotel/index.ts';

const OUT: Vec3 = [1, 0, 0];
const HAIR = 1e-9;
const settled = ({ at, sinks }: SettlingCorner): Vec3 => add(at, sinks);

test('a moulding and a panel sink into the wall they stand on', () => {
  const corners: SettlingCorner[] = [];
  const keep = (each: readonly SettlingCorner[]): void => void corners.push(...each);
  mouldingFaces({ from: [0, 0, 0], to: [0, 0, 2], out: OUT, over: [0, 1, 0], profile: HOTEL_JOINERY.dado }, keep, keep);
  bayFaces({ corner: [0, 0, 0], along: [0, 0, 1], over: [0, 1, 0], out: OUT, size: [0.46, 0.95], steps: HOTEL_JOINERY.wainscot.steps }, keep);
  for (const corner of corners) assert.ok(Math.abs(settled(corner)[0]) < HAIR);
});

test('a bay fills its whole rectangle', () => {
  let area = 0;
  bayFaces({ corner: [0, 0, 0], along: [0, 0, 1], over: [0, 1, 0], out: OUT, size: [0.46, 0.95], steps: HOTEL_JOINERY.wainscot.steps }, (corners) => {
    const flat = corners.map(settled);
    area += Math.abs(flat.reduce((sum, [, y, z], nth) => sum + y * flat[(nth + 1) % 4]![2] - z * flat[(nth + 1) % 4]![1], 0)) / 2;
  });
  assert.ok(Math.abs(area - 0.46 * 0.95) < HAIR, `${area}`);
});

test('a handrail runs at one height over every step', () => {
  const [cell, storey] = [block([0, 6.2], [0, 7.6], [0, 3]), 4.32];
  const steps = flightsIn(cell, storey, HOTEL_STAIRS).filter(({ climbs }) => climbs !== undefined);
  assert.equal(steps.length, 2 * HOTEL_STAIRS.steps);
  for (const { climbs, low, high } of steps) {
    const { from, to } = handrailsIn(cell, storey, HOTEL_STAIRS)[climbs === 1 ? 0 : 1]!;
    const share = ((low[0] + high[0]) / 2 - from[0]) / (to[0] - from[0]);
    assert.ok(share > 0 && share < 1);
    assert.ok(Math.abs(from[1] + share * (to[1] - from[1]) - high[1] - HOTEL_STAIRS.rail) < HAIR);
  }
});
