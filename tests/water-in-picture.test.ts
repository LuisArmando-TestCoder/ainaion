import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SALT_MIRROR } from '../src/engine/gpu/shaders/salt-mirror.wgsl.ts';
import { heldInWater, mirroredView, mirrorLens } from '../src/engine/gpu/salt-mirror.ts';
import { seenBy, sidesSeen } from '../src/engine/world/in-view.ts';
import { type GrassPass, growAhead } from '../src/engine/gpu/scattered-pass.ts';
import type { FrameView } from '../src/engine/gpu/view.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { add, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { projected, type ScreenRegion } from '../src/engine/world/portal.ts';
import { type LevelWater, mirroredPart, waterInPicture } from '../src/engine/world/water-in-picture.ts';

const RADIUS = 4600;
const eye: Vec3 = [0, RADIUS + 1.7, 0];
const lensToward = (toward: Vec3): { readonly camera: Vec3; readonly viewProjection: ReturnType<typeof multiply> } => ({ camera: eye, viewProjection: multiply(perspectiveReversedInfinite(1, 1.6, 0.1), lookAt(eye, add(eye, toward), [0, 1, 0])) });
const onWater = (x: number, z: number): Vec3 => scale(normalize([x, RADIUS, z]), RADIUS);
const pool = (x: number, z: number, reach: number): LevelWater => ({ middle: onWater(x, z), reach });
const placeOf = (viewProjection: ArrayLike<number>, at: Vec3): readonly [number, number] | undefined => {
  const [x, y, w] = projected(viewProjection, at);
  const place = [x / w / 2 + 0.5, 0.5 - y / w / 2] as const;
  return w > 0.1 && place.every((share) => share > 0 && share < 1) ? place : undefined;
};
const holds = ({ left, top, right, bottom }: ScreenRegion, [x, y]: readonly [number, number]): boolean => x >= left && x <= right && y >= top && y <= bottom;
const inside = ({ middle: [x, , z], reach }: LevelWater): readonly Vec3[] => Array.from({ length: 200 }, (_, index) => onWater(x + reach * Math.sqrt(index / 200) * Math.cos(index * 2.4), z + reach * Math.sqrt(index / 200) * Math.sin(index * 2.4)));
const turned = Array.from({ length: 12 }, (_, turn): Vec3 => [Math.sin(turn), (turn % 3) * -0.3, Math.cos(turn)]);

test('every spot of water in the picture lies in its part, and so does its mirrored place', () => {
  const pools = [pool(0, 0, 6), pool(12, 20, 5), pool(-40, 60, 15), pool(200, -90, 30)];
  let met = 0;
  for (const toward of turned) for (const water of pools) {
    const lens = lensToward(toward);
    const part = waterInPicture(RADIUS, lens, [water]);
    const under = mirrorLens(lens, RADIUS).viewProjection;
    for (const spot of inside(water)) {
      const place = placeOf(lens.viewProjection, spot);
      if (!place) continue;
      met += 1;
      assert.ok(part && holds(part, place), `${spot} at ${place}`);
      assert.ok(holds(mirroredPart(part, SALT_MIRROR.widens), placeOf(under, spot)!));
    }
  }
  assert.ok(met > 1000, `${met} spots in the picture`);
});

test('a small far pool takes a small part, and no mirror is made where no water shows', () => {
  const level = { share: 1, radius: RADIUS };
  const ahead = lensToward([0, 0, 1]);
  const { water } = heldInWater(level, ahead, () => [pool(0, 120, 8)]);
  assert.ok(water && (water.right - water.left) * (water.bottom - water.top) < 0.03);
  assert.equal(heldInWater(level, ahead, () => [pool(0, -120, 8)]).share, 0);
  assert.equal(heldInWater(level, lensToward([0, 1, 0.1])).share, 0);
  const mirrored = mirroredView({ ...ahead, portals: [], mirror: { isMirrored: false, share: 1, radius: RADIUS, water } } as unknown as FrameView);
  assert.notDeepEqual(sidesSeen(mirrored), sidesSeen({ viewProjection: mirrorLens(ahead, RADIUS).viewProjection }));
  const beside = onWater(85, 120);
  assert.equal(seenBy(mirrored)(beside, 1), false);
  assert.equal(seenBy({ ...mirrored, mirror: undefined })(beside, 1), true);
});

test('grass is sown for the eye that the mirror belongs to, so it is sown once a picture', () => {
  const sownFor: Vec3[] = [];
  const layer = { scatter: (_: unknown, lens: Vec3) => sownFor.push(lens), look: () => undefined } as unknown as GrassPass;
  const view = { ...lensToward([0, 0, 1]), centre: eye, seconds: 0, portals: [], mirror: { isMirrored: false, share: 1, radius: RADIUS } } as unknown as FrameView;
  [mirroredView(view), view].forEach((each) => growAhead({} as GPUComputePassEncoder, [layer], each));
  assert.deepEqual(sownFor, [eye, eye]);
});
