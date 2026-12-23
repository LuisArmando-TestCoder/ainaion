import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAMERA_PROFILES, CAMERA_STATES, GROUND_PITCH_LIMIT, mixProfiles, type CameraProfile } from '../src/engine/camera/profiles.ts';
import { clampPitch, createCameraRig, desiredDistance, type Occluder } from '../src/engine/camera/rig.ts';
import { createShake } from '../src/engine/camera/shake.ts';
import { createCameraStack } from '../src/engine/camera/state-stack.ts';
import { dot, length, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createRng } from '../src/engine/rng/rng.ts';

const STEP = 1 / 60;
const RADIUS = 140;
const ANCHOR: Vec3 = [0, RADIUS, 0];
const FORWARD: Vec3 = [0, 0, 1];
const open: Occluder = () => 1;
const fields = Object.keys(CAMERA_PROFILES.walk) as (keyof CameraProfile)[];

test('every ground profile keeps pitch within ±70° of local up', () => {
  const random = createRng(8);
  for (const state of CAMERA_STATES.filter((name) => CAMERA_PROFILES[name].overview === 0)) {
    for (let i = 0; i < 200; i++) {
      const pitch = clampPitch((random() - 0.5) * 10, CAMERA_PROFILES[state]);
      assert.ok(Math.abs(pitch) <= GROUND_PITCH_LIMIT + 1e-12, `${state} pitch ${pitch}`);
    }
  }
});

test('the rig never pitches past the clamp, whatever the input', () => {
  const rig = createCameraRig();
  const random = createRng(9);
  for (let i = 0; i < 300; i++) {
    const pose = rig.update({ anchor: ANCHOR, forward: FORWARD, yaw: random() * 6, pitchOffset: (random() - 0.5) * 20, zoom: 1, profile: CAMERA_PROFILES.walk }, open, STEP);
    const toEye = normalize(sub(pose.eye, pose.target));
    const elevation = Math.asin(dot(toEye, normalize(ANCHOR)));
    assert.ok(Math.abs(elevation) <= GROUND_PITCH_LIMIT + 1e-6, `elevation ${elevation}`);
  }
});

test('pushing and popping states blends every profile field without jumps', () => {
  const stack = createCameraStack('walk');
  const random = createRng(10);
  let previous = stack.profile();
  for (let i = 0; i < 2000; i++) {
    if (i % 37 === 0) {
      const state = CAMERA_STATES[Math.floor(random() * CAMERA_STATES.length)]!;
      if (random() < 0.5) stack.push(state);
      else stack.pop(state);
    }
    const next = stack.update(STEP);
    const target = CAMERA_PROFILES[stack.top()];
    const fraction = 1 - Math.exp(-target.blendRate * STEP);
    for (const field of fields) {
      const allowed = Math.abs(target[field] - previous[field]) * fraction + 1e-9;
      assert.ok(Math.abs(next[field] - previous[field]) <= allowed, `${field} jumped`);
    }
    previous = next;
  }
  assert.equal(stack.states()[0], 'walk');
});

test('flying down from space to the ground moves the eye smoothly', () => {
  const stack = createCameraStack('walk');
  stack.push('space');
  const rig = createCameraRig();
  let zoom = 70;
  let last = rig.update({ anchor: ANCHOR, forward: FORWARD, yaw: 0, pitchOffset: 0, zoom, profile: stack.settle() }, open, STEP);
  for (let i = 0; i < 60 * 20; i++) {
    zoom += (1 - zoom) * (1 - Math.exp(-0.9 * STEP));
    stack.sync('space', zoom > 12);
    const pose = rig.update({ anchor: ANCHOR, forward: FORWARD, yaw: 0, pitchOffset: 0, zoom, profile: stack.update(STEP) }, open, STEP);
    const moved = length(sub(pose.eye, last.eye));
    const reach = length(sub(last.eye, last.target));
    assert.ok(moved < reach * 0.05 + 0.05, `eye jumped ${moved} at frame ${i}`);
    last = pose;
  }
  assert.equal(stack.top(), 'walk');
});

test('a wall between the walker and the camera pulls the eye in front of it', () => {
  const rig = createCameraRig();
  const wallAt = 3;
  const wall: Occluder = (from, to) => {
    const span = length(sub(to, from));
    return span > wallAt ? wallAt / span : 1;
  };
  let pose = rig.update({ anchor: ANCHOR, forward: FORWARD, yaw: 0, pitchOffset: 0, zoom: 1, profile: CAMERA_PROFILES.walk }, wall, STEP);
  for (let i = 0; i < 120; i++) {
    pose = rig.update({ anchor: ANCHOR, forward: FORWARD, yaw: 0, pitchOffset: 0, zoom: 1, profile: CAMERA_PROFILES.walk }, wall, STEP);
    assert.ok(length(sub(pose.eye, pose.target)) <= wallAt + 1e-6);
  }
});

test('the camera recovers its distance slowly once the obstruction is gone', () => {
  const rig = createCameraRig();
  const input = { anchor: ANCHOR, forward: FORWARD, yaw: 0, pitchOffset: 0, zoom: 1, profile: CAMERA_PROFILES.walk };
  rig.update(input, () => 0.2, STEP);
  const distances: number[] = [];
  for (let i = 0; i < 240; i++) {
    const pose = rig.update(input, open, STEP);
    distances.push(length(sub(pose.eye, pose.target)));
  }
  const wanted = desiredDistance(1, CAMERA_PROFILES.walk.pitch, CAMERA_PROFILES.walk);
  assert.ok(distances[1]! < wanted * 0.5, 'distance snapped back instead of recovering');
  assert.ok(distances.every((d, i) => i === 0 || d >= distances[i - 1]! - 1e-9), 'recovery is not monotone');
  assert.ok(Math.abs(distances.at(-1)! - wanted) < wanted * 0.05);
});

test('camera shake decays to rest and is bounded', () => {
  const shake = createShake();
  for (let i = 0; i < 50; i++) shake.kick(1);
  assert.ok(shake.amplitude() <= 0.25);
  for (let i = 0; i < 120; i++) shake.update(STEP);
  assert.ok(shake.amplitude() < 1e-3);
});

test('mixing profiles at the ends returns the ends', () => {
  const a = CAMERA_PROFILES.walk;
  const b = CAMERA_PROFILES.space;
  assert.deepEqual(mixProfiles(a, b, 0), a);
  for (const field of fields) assert.ok(Math.abs(mixProfiles(a, b, 1)[field] - b[field]) < 1e-12);
});
