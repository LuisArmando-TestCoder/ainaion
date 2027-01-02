/** @central Holds the pieces built things are laid from: a stone that sinks with distance ends exactly as the flat face that takes over, no two stones of a wall share a place, no upright joint stands over another, and a boulder never leaves its box. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coursesIn, type Courses, goneFrom, highOn, openedBy, pixelFrom, type Raised, raisedFaces, reachOfBoulder, restingFace, type SettlingCorner, stillStands } from '../src/engine/mappings/geometry/index.ts';
import { add, length, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';

const STONE: Raised = { outline: [[0, 0, 0], [0, 0, 0.6], [0, 0.3, 0.6], [0, 0.3, 0]], out: [-1, 0, 0], rise: 0.03, bevel: 0.01, tilts: [0, 0.01, -0.01], level: 0.02, grows: 0.007 };
const WALL: Courses = { along: [-4, 4], up: [0, 5], tall: [0.24, 0.38], long: [0.42, 0.95], joint: 0.014, seed: 7 };
const facesOf = (lay: (piece: Raised, each: (corners: readonly SettlingCorner[]) => void) => void): readonly (readonly SettlingCorner[])[] => {
  const faces: (readonly SettlingCorner[])[] = [];
  lay(STONE, (corners) => faces.push(corners));
  return faces;
};

test('a stone that has sunk lies exactly in the flat face that takes its place', () => {
  const resting = facesOf(restingFace)[0]!;
  const [, rim] = facesOf(raisedFaces);
  rim!.slice(0, 2).forEach(({ at, sinks }, nth) => assert.ok(length(sub(add(at, sinks), resting[nth]!.at)) < 1e-9));
  for (const corner of facesOf(raisedFaces).flat()) assert.ok(Math.abs(add(corner.at, corner.sinks)[0] + STONE.level!) < 1e-9);
});

test('a height is gone from where the mesh without it takes over', () => {
  assert.ok(stillStands(0.03, pixelFrom(goneFrom(0.03))) < 1e-9);
  assert.ok(stillStands(0.03, pixelFrom(goneFrom(0.03) / 2)) > 0.99);
});

test('a stone is as high as its mesh: nothing beside it, its bevel at the edge, its rise inside', () => {
  const high = highOn(STONE);
  assert.equal(high([0, -0.1, 0.3]), 0);
  assert.ok(Math.abs(high([0, 0.15, 0.3]) - 0.03) < 1e-9);
  assert.ok(high([0, 0.001, 0.3]) < 0.0235);
});

test('no two stones of a wall share a place, and no upright joint stands over another', () => {
  const stones = coursesIn(WALL).map(({ outline }) => ({ left: outline[0]![0], low: outline[0]![1], right: outline[2]![0], high: outline[2]![1] }));
  const rows = [...new Set(stones.map(({ low }) => low))].map((low) => stones.filter((stone) => stone.low === low));
  rows.forEach((row, nth) => {
    row.slice(1).forEach(({ left }, at) => assert.ok(left - row[at]!.right > WALL.joint * 0.99));
    for (const { left } of row.slice(1)) for (const below of rows[nth - 1]?.slice(1) ?? []) assert.ok(Math.abs(left - below.left) > 0.02, `${left} over ${below.left}`);
  });
  const opening = { half: 1, floor: 0, spring: 1.8, rise: 1 };
  for (const { outline } of coursesIn(WALL).flatMap((stone) => openedBy(opening, stone, 0))) for (const [along, up] of outline) assert.ok(Math.abs(along) > 0.999 || up > 1.8);
});

test('a boulder stays inside its box whichever way one looks', () => {
  for (let nth = 0; nth < 200; nth++) {
    const way: Vec3 = normalize([Math.sin(nth * 1.7), Math.cos(nth * 2.3), Math.sin(nth * 0.9 + 1)]);
    const reach = reachOfBoulder(nth / 200)(way);
    assert.ok(reach > 0.3 && way.every((share) => Math.abs(share * reach) <= 1 + 1e-9));
  }
});
