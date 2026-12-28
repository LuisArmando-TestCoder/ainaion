import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeViews } from '../src/engine/gpu/active-views.ts';
import { bodyBall } from '../src/engine/mesh/roots/jungle-grown.ts';
import { mirroredView, mirrorShare } from '../src/engine/gpu/salt-mirror.ts';
import type { FrameView } from '../src/engine/gpu/view.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { add, anyPerpendicular, cross, distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { farthestFrom, slicedAlong, standingBall } from '../src/engine/mesh/measured.ts';
import { growJungleTree } from '../src/engine/mesh/roots/jungle-trees.ts';
import { JUNGLE_VERTEX_FLOATS } from '../src/engine/mesh/roots/plant-body.ts';
import { courtMasses } from '../src/engine/mesh/temple-courts.ts';
import { WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { LEAF_FLOATS, SOLID_FLOATS } from '../src/engine/mesh/woodland/parts.ts';
import { woodModelsPatiently } from '../src/engine/mesh/woodland/models.ts';
import { seenBy, seenByAny, type ViewingLens } from '../src/engine/world/in-view.ts';
import { JUNGLE_TREES } from '../src/engine/world/roots/jungle-trees.ts';
import { saltFlatOf } from '../src/engine/world/salt-flat.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { templeOn } from '../src/engine/world/temple.ts';
import { PLANET, WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { SEA_RADIUS } from '../src/engine/world/sanctuary-site.ts';

const lensAt = (camera: Vec3, target: Vec3): ViewingLens => ({ viewProjection: multiply(perspectiveReversedInfinite(1, 16 / 9, 0.05), lookAt(camera, target, normalize(camera))), camera });
const inClip = ({ viewProjection: m }: ViewingLens, [x, y, z]: Vec3): boolean => {
  const along = (row: number): number => m[row]! * x + m[4 + row]! * y + m[8 + row]! * z + m[12 + row]!;
  return along(3) > 0 && Math.abs(along(0)) < along(3) && Math.abs(along(1)) < along(3);
};

const temple = templeOn(buildPlanet(WORLD_SEED))!;
const standing = { foot: temple.foot, ahead: temple.ahead };
const courts = slicedAlong(courtMasses(temple), WORK_VERTEX_FLOATS, 48).map((mesh) => ({ mesh, ...standingBall(mesh, WORK_VERTEX_FLOATS, standing) }));
const up = normalize(temple.foot);
const placed = (mesh: Float32Array, at: number): Vec3 => add(temple.foot, add(scale(temple.ahead, mesh[at]!), add(scale(up, mesh[at + 1]!), scale(cross(temple.ahead, up), mesh[at + 2]!))));

test('no step of the temple stairway in the picture is left out, wherever the middle of the picture points', () => {
  const lowest = courts.reduce((far, part) => (distanceBetween(part.middle, temple.foot) > distanceBetween(far.middle, temple.foot) ? part : far));
  const eye = add(lowest.middle, scale(normalize(lowest.middle), lowest.reach * 0.4));
  const [north, east] = [anyPerpendicular(normalize(eye)), cross(normalize(eye), anyPerpendicular(normalize(eye)))];
  let shown = 0;
  for (let turn = 0; turn < 12; turn++) for (const pitch of [-0.6, 0, 0.6]) {
    const way = add(add(scale(north, Math.cos(turn / 2)), scale(east, Math.sin(turn / 2))), scale(normalize(eye), pitch));
    const lens = lensAt(eye, add(eye, way));
    const sees = seenBy(lens);
    for (const { mesh, middle, reach } of courts) {
      let isIn = false;
      for (let at = 0; at < mesh.length && !isIn; at += WORK_VERTEX_FLOATS * 7) isIn = inClip(lens, placed(mesh, at));
      if (!isIn) continue;
      shown++;
      assert.ok(sees(middle, reach + 0.02), `a slice in the picture is left out at turn ${turn}`);
    }
  }
  assert.ok(shown > 20, `${shown} slices were in some picture`);
});

test('every plant and stone of the woods lies within the ball it is judged by', () => {
  const { models, leaves, corners } = hurried(woodModelsPatiently());
  models.forEach(({ ball, firstLeaf, leaves: count, firstCorner }, index) => {
    const last = models[index + 1]?.firstCorner ?? corners.length / SOLID_FLOATS;
    const middle: Vec3 = [0, ball.height, 0];
    assert.ok(farthestFrom(middle, corners.subarray(firstCorner * SOLID_FLOATS, last * SOLID_FLOATS), SOLID_FLOATS) <= ball.reach + 1e-3);
    for (let leaf = firstLeaf; leaf < firstLeaf + count; leaf++) {
      const [x, y, z, long] = leaves.subarray(leaf * LEAF_FLOATS, leaf * LEAF_FLOATS + 4) as unknown as [number, number, number, number];
      assert.ok(Math.hypot(x, y - ball.height, z) + long <= ball.reach + 1e-3);
    }
  });
});

test('every giant of the jungle lies within the ball it is judged by', () => {
  Array.from({ length: JUNGLE_TREES.gnarled.forms }, (_, form) => growJungleTree('gnarled', form, 'far')).forEach((body) => {
    const { height, reach } = bodyBall([body]);
    assert.ok(farthestFrom([0, height, 0], new Float32Array(body.vertices), JUNGLE_VERTEX_FLOATS) <= reach + 1e-3);
    assert.ok(reach < 60, `${reach.toFixed(1)} m is no tree`);
  });
});

test('a body is seen while any one of the cameras sees any part of it', () => {
  const at: Vec3 = [0, PLANET.radius + 20, 0];
  const beside = lensAt(add(at, [30, 0, 0]), add(at, [60, 0, 0]));
  const towards = lensAt(add(at, [0, 0, 30]), at);
  assert.ok(!seenByAny([beside])(at, 2));
  assert.ok(seenByAny([beside, towards])(at, 2));
  const edge = lensAt(add(at, [0, 0, 30]), add(at, [31, 0, 0]));
  assert.ok(!inClip(edge, at) && seenBy(edge)(at, 6), 'only its side reaches into the picture');
});

const SALTED = 1;

test('the water and what lies beyond a portal count among the cameras of a frame', () => {
  const flat = saltFlatOf(SALTED)!;
  const eye = scale(flat.up, SEA_RADIUS + 2);
  const over = { ...lensAt(eye, add(eye, anyPerpendicular(flat.up))), portals: [], window: undefined } as unknown as FrameView;
  const away = { ...lensAt(scale(eye, -1), scale(eye, -2)), portals: [], window: undefined } as unknown as FrameView;
  assert.ok(mirrorShare(over, SALTED) > 0);
  assert.deepEqual(activeViews(over, SALTED).map(({ view }) => view.camera), [over.camera, mirroredView(over).camera]);
  assert.equal(activeViews(away, SALTED).length, 1);
  const region = { left: 0, top: 0, right: 1, bottom: 1 };
  assert.equal(activeViews({ ...away, window: { portal: 0, region, beyond: over } }, SALTED).length, 3);
});
