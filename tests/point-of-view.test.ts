import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPointOfView, POINT_OF_VIEW, towardTheBeingsEyes } from '../src/app/point-of-view.ts';
import { add, distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';

const GROUND: Vec3 = [0, 420, 0];
const HEAD_RADIUS = 0.13;
const AHEAD: Vec3 = [0, 0, 1];
const STEP = 1 / 60;
const FASTEST_LOOK_TURN = 3;
const SETTLED = Math.ceil(POINT_OF_VIEW.switchSeconds / STEP) + 2;
const third = { eye: add(GROUND, [0, 3, -6] as Vec3), target: add(GROUND, [0, 1, 0] as Vec3), up: [0, 1, 0] as Vec3, fieldOfView: 1 };

function settled(view: ReturnType<typeof createPointOfView>, pose: typeof third): typeof third {
  let shown = pose;
  for (let frame = 0; frame < SETTLED; frame++) shown = view.view(pose, GROUND, AHEAD, STEP);
  return shown;
}

test('the view starts in third person and stays there however near a portal the being stands, until toggled', () => {
  const view = createPointOfView();
  assert.equal(view.isFirstPerson(), false);
  assert.equal(settled(view, third), third);
  assert.equal(towardTheBeingsEyes(third, GROUND, AHEAD, AHEAD, 0), third);
});

test('the toggle eases to the being\'s eyes within the switch time, and back to third person again', () => {
  const view = createPointOfView();
  const eyes = add(GROUND, add(scale(normalize(GROUND), POINT_OF_VIEW.eyeHeight), scale(AHEAD, POINT_OF_VIEW.eyeAhead)));
  view.toggle();
  const justAfter = view.view(third, GROUND, AHEAD, STEP);
  assert.ok(distanceBetween(justAfter.eye, third.eye) < 0.5, 'the view jumped');
  assert.ok(distanceBetween(settled(view, third).eye, eyes) < 1e-9);
  view.toggle();
  assert.equal(settled(view, third), third);
});

test('in first person the eye sits at the being\'s eyes, just ahead of the head, looking where it walks', () => {
  const pose = towardTheBeingsEyes(third, GROUND, AHEAD, AHEAD, 1);
  const eyes = add(GROUND, add(scale(normalize(GROUND), POINT_OF_VIEW.eyeHeight), scale(AHEAD, POINT_OF_VIEW.eyeAhead)));
  assert.ok(distanceBetween(pose.eye, eyes) < 1e-9);
  assert.ok(pose.target[2] - pose.eye[2] > POINT_OF_VIEW.looksAhead - 1e-9);
});

test('on the way in, the eye passes beside the head and never through it', () => {
  const head = add(GROUND, scale(normalize(GROUND), POINT_OF_VIEW.eyeHeight));
  const behind = { ...third, eye: add(head, scale(AHEAD, -3)) };
  [0.3, 0.5, 0.7, 0.85, 0.95].forEach((share) => {
    const eye = towardTheBeingsEyes(behind, GROUND, AHEAD, AHEAD, share).eye;
    assert.ok(distanceBetween(eye, head) > HEAD_RADIUS, `at ${share} the eye is ${distanceBetween(eye, head).toFixed(2)} m from the head's middle`);
  });
});

test('in first person the look turns slowly from where the camera pointed to where the body faces, and ends there', () => {
  const sideways: Vec3 = [1, 0, 0];
  const fromTheSide = { ...third, eye: add(GROUND, [-6, 3, 0] as Vec3), target: add(GROUND, [0, 1, 0] as Vec3) };
  const approach = createPointOfView();
  const lookOf = (pose: typeof third): Vec3 => normalize([pose.target[0] - pose.eye[0], 0, pose.target[2] - pose.eye[2]]);
  approach.view(fromTheSide, GROUND, AHEAD, STEP);
  approach.toggle();
  const first = lookOf(approach.view(fromTheSide, GROUND, AHEAD, STEP));
  assert.ok(first[0] * sideways[0] > 0.9, 'the look snapped to the body at once');
  const turns: number[] = [];
  let look = first;
  for (let frame = 0; frame < 300; frame++) {
    const next = lookOf(approach.view(fromTheSide, GROUND, AHEAD, STEP));
    turns.push(Math.acos(Math.min(1, look[0] * next[0] + look[2] * next[2])) * 60);
    look = next;
  }
  assert.ok(Math.max(...turns) < FASTEST_LOOK_TURN, `the look turned at ${Math.max(...turns).toFixed(2)} radians a second`);
  assert.ok(look[2] > 0.999, 'the look never reached where the body faces');
});

test('the eye sits ahead of the head along the body, not along the camera', () => {
  const approach = createPointOfView();
  approach.toggle();
  const pose = settled(approach, { ...third, eye: add(GROUND, [-6, 3, 0] as Vec3) });
  assert.ok(pose.eye[2] - GROUND[2] > POINT_OF_VIEW.eyeAhead - 1e-6 && Math.abs(pose.eye[0]) < 1e-6);
});
