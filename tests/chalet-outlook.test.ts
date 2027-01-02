/** @central What shows of the open world from inside a chalet. Rays are sent from many places in the rooms against the walls that are really drawn; one that gets out must do so within the part of the picture that is kept, or a hole would open in the world, for a small house and a large one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, cross, dot, lookAt, multiply, normalize, perspectiveReversedInfinite, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { chaletMesh } from '../src/engine/mesh/chalet/chalet-mesh.ts';
import { WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { type Chalet, CHALET, chaletOutlook, chaletSite, type ChaletWish, localIn, openingsOf } from '../src/engine/world/chalet/index.ts';
import { WHOLE_SCREEN } from '../src/engine/world/portal.ts';

const RADIUS = 1000;
const WATER: Vec3 = [0, 1, 0];
const WISHES: readonly ChaletWish[] = [CHALET, { ...CHALET, long: CHALET.long * 1.4 }];
const RAYS = 500;

const houseFor = (wish: ChaletWish): Chalet => chaletSite({ radius: RADIUS, heightAt: () => RADIUS + 1, toWater: (up) => Math.hypot(up[0], up[2]) * RADIUS - 30, isFree: () => true, waters: [WATER] }, wish)!;
const inWorld = ({ foot, ahead, up, aside }: Chalet, [x, y, z]: Vec3): Vec3 => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));
const lens = (chalet: Chalet, eye: Vec3, target: Vec3): Float32Array => multiply(perspectiveReversedInfinite(1, 1.34, 0.1), lookAt(eye, target, chalet.up));

function meets(mesh: Float32Array, eye: Vec3, way: Vec3): boolean {
  const corner = (index: number): Vec3 => [mesh[index * WORK_VERTEX_FLOATS]!, mesh[index * WORK_VERTEX_FLOATS + 1]!, mesh[index * WORK_VERTEX_FLOATS + 2]!];
  for (let index = 0; index < mesh.length / WORK_VERTEX_FLOATS; index += 3) {
    const at = corner(index);
    const [one, other, from] = [sub(corner(index + 1), at), sub(corner(index + 2), at), sub(eye, at)];
    const over = cross(way, other);
    const flat = dot(one, over);
    if (Math.abs(flat) < 1e-9) continue;
    const across = dot(from, over) / flat;
    const turned = cross(from, one);
    const along = dot(way, turned) / flat;
    if (across >= 0 && along >= 0 && across + along <= 1 && dot(other, turned) / flat > 0) return true;
  }
  return false;
}

for (const [size, wish] of WISHES.entries()) {
  const chalet = houseFor(wish);
  const openings = openingsOf(chalet);
  const { room, loft } = chalet.house.plan;
  const eyes: readonly Vec3[] = [[0, 1.6, 0], [room.front - 0.8, 1.6, 2], [room.back + 0.8, 1.6, -1], [loft.front - 1, loft.floor + 1.6, 0]];
  const seen = (eye: Vec3, target: Vec3) => chaletOutlook(chalet, openings, inWorld(chalet, eye), lens(chalet, inWorld(chalet, eye), inWorld(chalet, target)));

  test(`house ${size}: every ray that leaves the rooms leaves through a part of the picture that is kept`, () => {
    const { whole, detail, small } = chaletMesh(chalet);
    const escaped = eyes.flatMap((eye) => Array.from({ length: RAYS }, (_, index): Vec3 => {
      const y = 1 - (2 * index + 1) / RAYS;
      const turn = index * 2.3999632;
      return [Math.sqrt(1 - y * y) * Math.cos(turn), y, Math.sqrt(1 - y * y) * Math.sin(turn)];
    }).filter((way) => way[1] > -0.95 && !meets(whole, eye, way) && !meets(detail, eye, way) && !meets(small, eye, way)).map((way) => ({ eye, way })));
    assert.ok(escaped.length > 50);
    const holes = escaped.filter(({ eye, way }) => !openings.some((opening) => leavesBy(opening.map((corner) => localIn(chalet, corner)), eye, way)));
    assert.deepEqual(holes, []);
  });

  test(`house ${size}: nothing of the world shows toward the hearth floor, all of it from outside`, () => {
    assert.equal(seen([room.front - 1, 1.6, 0], [room.front - 1.2, 0, 0]), null);
    assert.notEqual(seen([0, 1.6, 0], [room.front, 1.8, 0]), null);
    assert.equal(seen([room.front + 3, 1.6, 0], [0, 1.6, 0]), WHOLE_SCREEN);
  });
}

function leavesBy(corners: readonly Vec3[], eye: Vec3, way: Vec3): boolean {
  const sides = corners.map((corner, index) => dot(cross(sub(corner, eye), sub(corners[(index + 1) % corners.length]!, eye)), normalize(way)));
  const middle = scale(corners.reduce((sum, corner) => add(sum, corner)), 1 / corners.length);
  return dot(sub(middle, eye), way) > 0 && (sides.every((side) => side >= 0) || sides.every((side) => side <= 0));
}
