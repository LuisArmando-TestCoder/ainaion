/** @central The caves are carved out of the wall of the rift, and these tests hold the two to one surface where they meet. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/patience.ts';
import { caveRockWgsl } from '../src/engine/gpu/shaders/cave-rock.wgsl.ts';
import { CAVE_WALL_WGSL } from '../src/engine/gpu/shaders/cave-wall.wgsl.ts';
import { rootsStoneWgsl } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { CAVE_VERTEX_BYTES } from '../src/engine/mesh/cave/cave-mesh.ts';
import { loadCavePatiently } from '../src/engine/mesh/cave/cave-load.ts';
import { opennessAt } from '../src/engine/mesh/roots/root-load.ts';
import { skinMouthPatiently } from '../src/engine/mesh/roots/root-mesh.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { outOfCaveMetres } from '../src/engine/world/roots/pass-metres.ts';
import { CAVE_MOUTH, caveSpace, inPortal, planCave, type Portal, rootSpace, shapeCave, shapeRoots, type Spot } from '../src/engine/world/index.ts';
import { LARGE } from './support/large-planet.ts';

const roots = shapeRoots();
const { pass } = roots.plan;
const cave = shapeCave(planCave());
const caves = caveSpace({ foot: [0, 420, 0], inward: [0, 0, 1] } as Parameters<typeof caveSpace>[0], cave.bounds);
const rift = rootSpace({ foot: [0, 420, 0], inward: [0, 0, 1] });
const { near, far } = rift.passInto(caves.door, pass);
const AROUND = 0.3;
const rockOfCave = (x: number, y: number, z: number): number => cave.rock(cave.column(x, z)!, y);
const rockOfRift = (x: number, y: number, z: number): number => roots.stone(...outOfCaveMetres(pass, [x, y, z]));
const seenThroughDoor = (door: Portal, world: Vec3, turned: 1 | -1): Spot => {
  const [across, above, ahead] = inPortal(door, world);
  return [across * turned, above, ahead * turned];
};
const cornersIn = (count: number, cornerAt: (index: number) => Spot): Spot[] => Array.from({ length: count }, (_, index) => cornerAt(index)).filter(([x, y, z]) => Math.abs(z) < AROUND && Math.abs(x) < 4 && Math.abs(y) < 6);
const { corners } = hurried(skinMouthPatiently(roots));
const { rock } = hurried(loadCavePatiently());
const metres = new Float32Array(rock.vertices);
const signed = new Int8Array(rock.vertices);
const stride = CAVE_VERTEX_BYTES / 4;
const cornerOfRift = (index: number): Spot => [corners[index * 3]!, corners[index * 3 + 1]!, corners[index * 3 + 2]!];
const cornerOfCave = (index: number): Spot => [metres[index * stride]!, metres[index * stride + 1]!, metres[index * stride + 2]!];

test('around the door the rock of the caves and the wall of the rift are one formula', () => {
  for (let z = -0.9; z <= CAVE_MOUTH.becomesCave.from; z += 0.1) for (let x = -3; x <= 3; x += 0.25) for (let y = -1; y <= 4; y += 0.25) {
    assert.ok(Math.abs(rockOfCave(x, y, z) - rockOfRift(x, y, z)) < 1e-6, `the rock differs at ${[x, y, z].map((each) => each.toFixed(2))}`);
  }
});

test('seen through the door, the skins of both worlds meet corner to corner, so there is neither a slit nor a shifted wall', () => {
  const ofRift = cornersIn(corners.length / 3, (index) => seenThroughDoor(near, rift.worldOf(cornerOfRift(index)), 1));
  const ofCave = cornersIn(metres.length / stride, (index) => seenThroughDoor(far, caves.worldOf(cornerOfCave(index)), -1));
  assert.ok(ofCave.length > 20, `only ${ofCave.length} corners of the caves stand around the door`);
  for (const [x, y, z] of ofCave) {
    const nearest = Math.min(...ofRift.map((other) => Math.hypot(other[0] - x, other[1] - y, other[2] - z)));
    assert.ok(nearest < 0.005, `a corner of the caves stands ${nearest.toFixed(3)} m off the rift at ${[x, y, z].map((each) => each.toFixed(2))}`);
  }
});

test('a wall is as open to the light on one side of the door as on the other', () => {
  for (let index = 0; index < metres.length / stride; index++) {
    const at = cornerOfCave(index);
    if (Math.abs(at[2]) > AROUND || Math.abs(at[0]) > 4 || Math.abs(at[1]) > 6) continue;
    const [nx, ny, nz, open] = [0, 1, 2, 3].map((axis) => signed[index * CAVE_VERTEX_BYTES + 12 + axis]! / 127) as [number, number, number, number];
    const there = opennessAt(roots, outOfCaveMetres(pass, at), [nx, ny, nz]);
    assert.ok(Math.abs((open + 1) / 2 - there) < 0.06, `${((open + 1) / 2).toFixed(2)} open in the caves and ${there.toFixed(2)} in the rift at ${at.map((each) => each.toFixed(2))}`);
  }
});

test('the wall of the rift is drawn in to the cave little by little, never in one step', () => {
  const halfAt = (z: number): number => {
    let x = 0;
    while (x < 40 && rockOfRift(x, 1.2, z) < 0) x += 0.1;
    return x;
  };
  let before = halfAt(-1);
  for (let z = -1.5; z >= CAVE_MOUTH.bends.from; z -= 0.5) {
    const half = halfAt(z);
    assert.ok(half - before < 3, `the opening leaps from ${before.toFixed(1)} m to ${half.toFixed(1)} m at ${z}`);
    before = half;
  }
  assert.ok(before > 4 * halfAt(-1), `the opening is only ${before.toFixed(1)} m wide where the great cave begins`);
});

test('one paint covers the caves and the rift, so a wall cannot change its stone at the door', () => {
  assert.ok(caveRockWgsl({ recipe: LARGE, seed: 7 }).includes(CAVE_WALL_WGSL) && rootsStoneWgsl({ recipe: LARGE, seed: 7 }).includes(CAVE_WALL_WGSL));
});
