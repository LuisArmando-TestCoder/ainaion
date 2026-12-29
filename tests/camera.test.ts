import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAMERA_PROFILES, CAMERA_STATES, mixProfiles, type CameraProfile } from '../src/engine/camera/profiles.ts';
import { elevationOf, headingOf, levelOf, pitchReach, rightedPitch, topOver, turnedPitch } from '../src/engine/camera/pitch.ts';
import { type CameraPose, createCameraRig, desiredDistance, type Occluder } from '../src/engine/camera/rig.ts';
import { createShake } from '../src/engine/camera/shake.ts';
import { createCameraStack } from '../src/engine/camera/state-stack.ts';
import { wrapped } from '../src/engine/math/angle.ts';
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createRng } from '../src/engine/rng/rng.ts';

const STEP = 1 / 60;
const RADIUS = 140;
const ANCHOR: Vec3 = [0, RADIUS, 0];
const FORWARD: Vec3 = [0, 0, 1];
const open: Occluder = () => 1;
const fields = Object.keys(CAMERA_PROFILES.walk) as (keyof CameraProfile)[];

const UP = normalize(ANCHOR);
const DRAGS = 1200;

function dragged(profile: CameraProfile, zoom: number, by: number): readonly { readonly pose: CameraPose; readonly level: number }[] {
  const rig = createCameraRig();
  const reach = pitchReach(profile);
  let pitchOffset = 0;
  return Array.from({ length: DRAGS }, () => {
    pitchOffset = turnedPitch(pitchOffset, by, reach);
    return { pose: rig.update({ anchor: ANCHOR, forward: FORWARD, yaw: 0, pitchOffset, zoom, profile }, open, STEP), level: levelOf(pitchOffset, profile) };
  });
}

test('over land a drag turns the view up, over and under without end, evenly and without a flip', () => {
  for (const state of CAMERA_STATES.filter((name) => CAMERA_PROFILES[name].overview === 0)) {
    for (const by of [0.02, -0.02]) {
      const seen = dragged(CAMERA_PROFILES[state], 1, by);
      seen.slice(1).forEach(({ pose, level }, index) => {
        const last = seen[index]!;
        assert.ok(Math.abs(wrapped(level - last.level) - by) < 1e-9, `${state} stopped at ${level}`);
        const [now, before] = [pose, last.pose].map(({ eye, target, up }) => [normalize(sub(target, eye)), normalize(cross(cross(sub(target, eye), up), sub(target, eye)))] as const) as [readonly [Vec3, Vec3], readonly [Vec3, Vec3]];
        assert.ok(dot(now[0], before[0]) > 0.999 && dot(now[1], before[1]) > 0.999, `${state} the picture flipped at ${level}`);
      });
    }
  }
});

test('from space a drag goes over the top from horizon to horizon, stops above the ground and turns back at once', () => {
  const profile = CAMERA_PROFILES.space;
  for (const by of [0.02, -0.02]) {
    const seen = dragged(profile, 70, by);
    assert.ok(seen.every(({ level }) => elevationOf(level) >= profile.lowest - 1e-9));
    assert.equal(seen.at(-1)!.level > Math.PI / 2, by > 0);
  }
  const reach = pitchReach(profile);
  const atTheStop = turnedPitch(0, -9, reach);
  assert.ok(Math.abs(levelOf(turnedPitch(atTheStop, 0.1, reach), profile) - profile.lowest - 0.1) < 1e-9);
});

test('a view left upside down comes upright again, and an upright one is left alone', () => {
  const profile = CAMERA_PROFILES.walk;
  const reach = pitchReach(profile);
  for (const start of [2, 2.8, -2, -2.8]) {
    const settled = Array.from({ length: 180 }).reduce<number>((pitch) => rightedPitch(pitch, reach, STEP), start);
    assert.ok(Math.cos(levelOf(settled, profile)) > 0.15, `${start} ended at ${levelOf(settled, profile)}`);
    assert.equal(Math.sign(levelOf(settled, profile)), Math.sign(start));
  }
  for (const start of [-1.2, 0, 1]) assert.equal(rightedPitch(start, reach, STEP), start);
});

test('the way ahead stays the same however far the view is turned over the top', () => {
  for (let level = -3.1; level < 3.1; level += 0.05) {
    const back = scale(FORWARD, -1);
    const looking = scale(add(scale(back, Math.cos(level)), scale(UP, Math.sin(level))), -1);
    assert.ok(dot(headingOf(looking, topOver(level, back, UP), UP), FORWARD) > 1 - 1e-9, `turned at ${level}`);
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

test('however fast the being goes, the camera keeps it near', () => {
  const rig = createCameraRig();
  const swift = 120;
  const poses = Array.from({ length: 240 }, (_, step) => {
    const anchor: Vec3 = [0, 4000, step * STEP * swift];
    return length(sub(rig.update({ anchor, forward: FORWARD, yaw: 0, pitchOffset: 0, zoom: 1, profile: CAMERA_PROFILES.walk }, open, STEP).eye, anchor));
  });
  assert.ok(Math.max(...poses) < 14, `it fell ${Math.max(...poses).toFixed(1)} m behind`);
});
