import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFollowCamera, FARTHEST_ZOOM, NEAREST_ZOOM, type CameraIntent, type CameraPose } from '../src/app/follow-camera.ts';
import { cross, distanceBetween, dot, normalize, rotateAround, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import type { WalkerState } from '../src/engine/physics/index.ts';
import { PLANET } from '../src/engine/world/index.ts';

const STEP = 1 / 60;
const SECONDS_TO_SETTLE = 14;
const SPRINT_METRES_PER_SECOND = 9;
const CHEST_HEIGHT = 1.3;
const FARTHEST_FROM_THE_CENTRE = 0.12;
const NOTICEABLE_METRES = 0.02;
const LONGEST_LOOK_PER_STEP = 10000;
const START: Vec3 = [0, PLANET.radius + 8, 0];
const GROUND_RADIUS = Math.hypot(...START);

function clearShare(from: Vec3, to: Vec3): number {
  const along = sub(to, from);
  const a = dot(along, along);
  const b = dot(from, along);
  const inside = b * b - a * (dot(from, from) - GROUND_RADIUS ** 2);
  const hit = inside < 0 ? -1 : (-b - Math.sqrt(inside)) / a;
  return hit > 0 && hit < 1 ? hit : 1;
}

const smoothPlanet = { clearShare, clear: (from: Vec3, to: Vec3) => clearShare(from, to) === 1 };

const standing = (position: Vec3, speed = 0): WalkerState => ({ position, speed, grounded: true, fallSpeed: 0, phase: 0 }) as WalkerState;

function cameraOn(startZoom: number) {
  const camera = createFollowCamera(smoothPlanet, startZoom);
  let position = START;
  let heading: Vec3 = [0, 0, 1];
  return {
    pose: camera.pose,
    position: (): Vec3 => position,
    run: (seconds: number, intent: Partial<CameraIntent>, speed = 0, everyFrame: (pose: CameraPose, position: Vec3) => void = () => {}): void => {
      for (let frame = 0; frame < seconds / STEP; frame++) {
        const axis = normalize(cross(position, heading));
        const angle = (speed * STEP) / GROUND_RADIUS;
        position = rotateAround(position, axis, angle);
        heading = rotateAround(heading, axis, angle);
        camera.update(standing(position, speed), { heading, yaw: 0, pitch: 0, zoom: 1, resting: false, ...intent }, STEP);
        everyFrame(camera.pose(), position);
      }
    },
  };
}

function awayFromTheMiddle(pose: CameraPose, position: Vec3): number {
  const chest = scale(normalize(position), GROUND_RADIUS + CHEST_HEIGHT);
  const cosine = dot(normalize(sub(chest, pose.eye)), normalize(sub(pose.target, pose.eye)));
  return Math.acos(Math.min(1, cosine)) / (pose.fieldOfView / 2);
}

const JOURNEYS: readonly { readonly name: string; readonly intent: Partial<CameraIntent> }[] = [
  { name: 'standing still', intent: {} },
  { name: 'with the camera turned', intent: { yaw: 2.4 } },
  { name: 'looking from low down', intent: { yaw: 1, pitch: -1.2 } },
];

for (const { name, intent } of JOURNEYS) {
  test(`the being stays in the middle of the picture from the closest view to the farthest and back, ${name}`, () => {
    const camera = cameraOn(1);
    camera.run(SECONDS_TO_SETTLE, { ...intent, zoom: 1 });
    const allowed = Math.max(FARTHEST_FROM_THE_CENTRE, awayFromTheMiddle(camera.pose(), camera.position()) * 1.02);
    for (const zoom of [FARTHEST_ZOOM, 1, 30, 1]) {
      camera.run(SECONDS_TO_SETTLE, { ...intent, zoom }, 0, (pose, position) => {
        const away = awayFromTheMiddle(pose, position);
        assert.ok(away < allowed, `${(away * 100).toFixed(0)}% of the way to the edge`);
        assert.ok(Math.hypot(...pose.eye) > GROUND_RADIUS, 'the camera went under the ground');
        assert.ok(Math.abs(dot(cross(sub(pose.target, pose.eye), pose.up), normalize(position))) < 1e-6 * Math.hypot(...sub(pose.target, pose.eye)), 'the picture rolled');
      });
    }
  });
}

test('the being stays near the middle while it sprints through the whole zoom', () => {
  const camera = cameraOn(1);
  camera.run(SECONDS_TO_SETTLE, { zoom: 1 }, SPRINT_METRES_PER_SECOND);
  let farthest = 0;
  const watch = (pose: CameraPose, position: Vec3): void => void (farthest = Math.max(farthest, awayFromTheMiddle(pose, position)));
  camera.run(2, { zoom: 1 }, SPRINT_METRES_PER_SECOND, watch);
  const onTheGround = farthest;
  for (const zoom of [FARTHEST_ZOOM, 1]) camera.run(SECONDS_TO_SETTLE, { zoom }, SPRINT_METRES_PER_SECOND, watch);
  assert.ok(farthest < Math.max(FARTHEST_FROM_THE_CENTRE, onTheGround * 1.5), `${farthest.toFixed(2)} against ${onTheGround.toFixed(2)} on the ground`);
});

test('zooming all the way out and back in ends at the very view it left, also after walking and turning the camera out there', () => {
  for (const zoom of [NEAREST_ZOOM, 1, 4]) {
    const camera = cameraOn(zoom);
    camera.run(SECONDS_TO_SETTLE, { zoom });
    const before = distanceBetween(camera.pose().eye, camera.position());
    const eye = camera.pose().eye;
    camera.run(SECONDS_TO_SETTLE, { zoom: FARTHEST_ZOOM });
    camera.run(SECONDS_TO_SETTLE, { zoom });
    assert.ok(distanceBetween(camera.pose().eye, eye) < NOTICEABLE_METRES, `${distanceBetween(camera.pose().eye, eye)} m off at zoom ${zoom}`);
    camera.run(SECONDS_TO_SETTLE, { zoom: FARTHEST_ZOOM, yaw: 1.7 }, SPRINT_METRES_PER_SECOND);
    camera.run(SECONDS_TO_SETTLE, { zoom });
    assert.ok(Math.abs(distanceBetween(camera.pose().eye, camera.position()) - before) < NOTICEABLE_METRES, `closest view changed at zoom ${zoom}`);
  }
});

test('looking for walls stays cheap at every zoom, all the way out to space and back', () => {
  let looked = 0;
  const measured = (from: Vec3, to: Vec3): number => {
    looked += distanceBetween(from, to);
    return clearShare(from, to);
  };
  const settled: number[] = [];
  const camera = createFollowCamera({ clearShare: measured, clear: (from, to) => measured(from, to) === 1 }, 1);
  for (const zoom of [1, FARTHEST_ZOOM, 1, 30, 8]) {
    for (let frame = 0; frame < SECONDS_TO_SETTLE / STEP; frame++) {
      looked = 0;
      camera.update(standing(START), { heading: [0, 0, 1], yaw: 0, pitch: 0, zoom, resting: false }, STEP);
      assert.ok(looked < LONGEST_LOOK_PER_STEP, `${looked.toFixed(0)} m of sight in one step on the way to zoom ${zoom.toFixed(0)}`);
    }
    settled.push(looked);
  }
  assert.ok(settled[1]! <= settled[0]!, `${settled[1]!.toFixed(0)} m in every step from space, ${settled[0]!.toFixed(0)} m on the ground`);
});

test('a camera nobody looks through asks nothing about walls, and stands where it belongs in the first step it is seen again', () => {
  let looks = 0;
  const walled = { clearShare: (from: Vec3, to: Vec3) => ((looks += 1), clearShare(from, to)), clear: smoothPlanet.clear };
  const camera = createFollowCamera(walled, 8);
  const intent: CameraIntent = { heading: [0, 0, 1], yaw: 0, pitch: 0, zoom: 8, resting: false };
  for (let step = 0; step < 60; step++) camera.update(standing(START), { ...intent, isUnseen: true }, STEP);
  assert.equal(looks, 0);
  camera.update(standing(START), intent, STEP);
  assert.ok(looks > 0);
  const fresh = createFollowCamera(smoothPlanet, 8);
  fresh.update(standing(START), intent, STEP);
  assert.ok(distanceBetween(camera.pose().eye, fresh.pose().eye) < NOTICEABLE_METRES);
});
