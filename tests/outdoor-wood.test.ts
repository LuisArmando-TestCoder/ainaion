/** @central Holds the promises of wood that stands outdoors: what years take from a stick never makes it grow out of its box, far off it is that box again, a boat loses corners and never its wear from one level to the next, and a bridge lays shapes only within reach. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROWBOATS_SEEN, hullAt } from '../src/engine/gpu/rowboat-pass.ts';
import { timberRuns } from '../src/engine/gpu/timber-pass.ts';
import { HEWN_STICK, JOINED_STICK, LAID_ROPE, stationsFor, STICK_RING, turnedShare, WORN_STICK, wornStick, type Stick } from '../src/engine/mappings/geometry/index.ts';
import { OLD_PAINT_GRAMMAR, ROPE_GRAMMAR } from '../src/engine/mappings/textures/index.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { BOAT_DETAIL, BOAT_VERTEX_FLOATS, OAR_DETAIL, oarMesh, PARTS_APART, rowboatMesh } from '../src/engine/mesh/rowboat-mesh.ts';
import { ROWBOAT } from '../src/engine/world/rowboat.ts';
import type { Piece, TimberSite } from '../src/engine/world/timberwork.ts';

const STICKS: readonly Stick[] = [[0.13, 0.014, 0.6], [0.075, 0.075, 0.7], [0.13, 0.022, 0.5], [0.03, 0.02, 0.1]].flatMap((half) => [0.07, 0.38, 0.81].map((own) => ({ half: half as unknown as Vec3, own })));
const trodden = (_across: number, along: number): number => Math.exp(-(along ** 2) / 0.1);

test('a worn stick stays inside the box of the plain one, and with a wide pixel it is that box', () => {
  for (const form of [WORN_STICK, HEWN_STICK, JOINED_STICK]) for (const stick of STICKS) {
    const beyond = (pixel: number): readonly Vec3[] => wornStick(form, stick, { pixel, trodden }).corners.map(({ at }) => at.map((value, axis) => Math.abs(value) - stick.half[axis]!) as unknown as Vec3);
    beyond(0).forEach((over) => assert.ok(Math.max(...over) < 1e-9, over.join()));
    beyond(0.02).forEach(([x, y]) => assert.ok(Math.abs(Math.max(x, y)) < 1e-9));
  }
});

test('every triangle of a worn stick names a corner that is there, and a far one has fewer', () => {
  const laid = wornStick(WORN_STICK, STICKS[0]!, { pixel: 0 });
  assert.equal(laid.triangles.length % 3, 0);
  assert.ok(laid.triangles.every((corner) => corner < laid.corners.length));
  assert.ok(stationsFor(1, 0.01) < stationsFor(1, 0.0001) && laid.corners.length % STICK_RING === 0);
});

test('the strands of one piece of rope go on in the next', () => {
  const [first, second] = [1.37, 0.84].map((metres) => turnedShare(LAID_ROPE, 0.03, metres)) as [number, number];
  const gap = (first + second - turnedShare(LAID_ROPE, 0.03, 2.21)) % 1;
  assert.ok(Math.min(Math.abs(gap), 1 - Math.abs(gap)) < 1e-9);
});

test('rope and old paint are laid from coarse to fine', () => {
  for (const { bands } of [ROPE_GRAMMAR, OLD_PAINT_GRAMMAR]) bands.forEach(({ metres }, index) => assert.ok(index === 0 || metres < bands[index - 1]!.metres));
});

test('a boat farther off has fewer triangles, and a part keeps its number and paint', () => {
  const meshes = Object.values(BOAT_DETAIL).map(rowboatMesh);
  meshes.slice(1).forEach(({ indices }, index) => assert.ok(indices.length < meshes[index]!.indices.length));
  assert.ok(oarMesh(OAR_DETAIL.far).indices.length < oarMesh(OAR_DETAIL.near).indices.length / 2);
  const paintOf = new Map<number, number>();
  meshes.forEach(({ vertices }) => {
    for (let at = 3; at < vertices.length; at += BOAT_VERTEX_FLOATS) {
      const [part, paint] = [Math.floor(vertices[at]! / PARTS_APART), vertices[at]! % PARTS_APART];
      assert.equal(paintOf.get(part) ?? paint, paint);
      paintOf.set(part, paint);
    }
  });
  assert.deepEqual([0, ROWBOATS_SEEN.closeWithin, ROWBOATS_SEEN.plainFrom, ROWBOATS_SEEN.farFrom].map(hullAt), Object.keys(BOAT_DETAIL));
});

test('only boards within reach are laid worn, and from some metres on a bridge is one call of boxes', () => {
  const pieces = Array.from({ length: 40 }, (_, row) => ({ at: [0, 0, row * 0.5], half: [0.1, 0.02, 0.4], matter: 'board' })) as unknown as readonly Piece[];
  const site = { first: 0, firstFine: 40, end: 40, endFar: 40 } as unknown as TimberSite;
  const near = timberRuns(pieces, site, 0, [0, 1.6, 0]);
  assert.deepEqual(near.map(({ stage }) => stage), ['worn', 'box']);
  assert.equal(near.reduce((sum, { count }) => sum + count, 0), pieces.length);
  assert.deepEqual(timberRuns(pieces, site, 12, [0, 1.6, -12]), [{ stage: 'box', first: 0, count: 40 }]);
});

test('what lies inside a boat is laid before its hull, so the hull is not painted only to be covered', () => {
  for (const detail of Object.values(BOAT_DETAIL)) {
    const { vertices, indices } = rowboatMesh(detail);
    const parts = Array.from(indices, (corner) => Math.floor(vertices[corner * BOAT_VERTEX_FLOATS + 3]! / PARTS_APART));
    const firstOfHull = parts.findIndex((part) => part < 4 * ROWBOAT.strakes);
    assert.ok(firstOfHull > 0 && parts.slice(firstOfHull).every((part) => part <= 4 * ROWBOAT.strakes));
  }
});
