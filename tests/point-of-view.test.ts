import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FARTHEST_ZOOM, NEAREST_ZOOM } from '../src/app/follow-camera.ts';
import { createPointOfView, EYES_LEFT_ALONE, type EyesTurned, POINT_OF_VIEW, towardTheBeingsEyes } from '../src/app/point-of-view.ts';
import { add, cross, distanceBetween, dot, normalize, rotateAround, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';

const GROUND: Vec3 = [0, 420, 0];
const HEAD_RADIUS = 0.13;
const AHEAD: Vec3 = [0, 0, 1];
const STEP = 1 / 60;
const FASTEST_LOOK_TURN = 3;
const FASTEST_FADE = 0.15;
const BODY_REACH = 1.3;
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

const DRAG = 0.05;
const UP = normalize(GROUND);

function throughTheEyes() {
  const view = createPointOfView();
  view.toggle();
  settled(view, third);
  const frame = (eyes: Partial<EyesTurned>, facing = AHEAD): typeof third => view.view(third, GROUND, facing, STEP, 0, { ...EYES_LEFT_ALONE, ...eyes });
  const lookOf = (pose: typeof third): Vec3 => normalize(sub(pose.target, pose.eye));
  return { view, frame, lookOf };
}

test('in first person a drag turns the look all the way around, step for step, and the eye never enters the head', () => {
  for (const by of [DRAG, -DRAG]) {
    const { frame, lookOf } = throughTheEyes();
    const head = add(GROUND, scale(UP, POINT_OF_VIEW.eyeHeight));
    for (let turned = by; Math.abs(turned) < 4 * Math.PI; turned += by) {
      const pose = frame({ turned: [by, 0], isLooking: true });
      assert.ok(dot(lookOf(pose), rotateAround(AHEAD, UP, turned)) > 1 - 1e-6, `fell behind at ${turned}`);
      assert.ok(distanceBetween(pose.eye, head) > HEAD_RADIUS);
      assert.ok(dot(sub(pose.eye, head), lookOf(pose)) > HEAD_RADIUS, 'the head is in the picture');
    }
  }
});

test('in first person a drag looks from the sky to the feet without turning the picture over', () => {
  const { frame, lookOf } = throughTheEyes();
  const heights = [-DRAG, DRAG].map((by) => {
    let pose = third;
    for (let step = 0; step < 100; step++) pose = frame({ turned: [0, by], isLooking: true });
    assert.ok(dot(pose.up, cross(cross(lookOf(pose), pose.up), lookOf(pose))) > 0 && dot(pose.up, UP) > 0);
    return dot(lookOf(pose), UP);
  });
  assert.ok(heights[0]! > 0.99 && heights[1]! < -0.99, `${heights}`);
});

test('the look stays where it was left while the being stands, and turns ahead once it has walked on', () => {
  const { frame, lookOf } = throughTheEyes();
  for (let step = 0; step < 40; step++) frame({ turned: [DRAG, 0], isLooking: true });
  const left = lookOf(frame({}));
  let pose = third;
  for (let step = 0; step < 600; step++) pose = frame({});
  assert.ok(dot(lookOf(pose), left) > 1 - 1e-9, 'the look was pulled back');
  let before = lookOf(pose);
  for (let step = 0; step < 600; step++) {
    const now = lookOf(frame({ isMoving: true }));
    assert.ok(Math.acos(Math.min(1, dot(now, before))) / STEP < FASTEST_LOOK_TURN);
    before = now;
  }
  assert.ok(dot(before, AHEAD) > 0.999, 'the look never came back ahead');
});

test('in a boat the drag is followed at once and counted once', () => {
  const { frame, lookOf } = throughTheEyes();
  let turned = 0;
  for (let step = 0; step < 200; step++) {
    turned += DRAG;
    const bow = rotateAround(AHEAD, UP, turned);
    assert.ok(dot(lookOf(frame({ turned: [DRAG, 0], isLooking: true, isCarried: true }, bow)), bow) > 1 - 1e-6);
  }
});

test('arriving somewhere else looks ahead again', () => {
  const { view, frame, lookOf } = throughTheEyes();
  for (let step = 0; step < 20; step++) frame({ turned: [DRAG, DRAG], isLooking: true });
  view.lookAhead();
  assert.ok(dot(lookOf(frame({})), AHEAD) > 1 - 1e-9);
});

test('the being is wholly there from outside, fades without a jump, and is gone from its own sight before the eye comes near its body', () => {
  const view = createPointOfView();
  view.view(third, GROUND, AHEAD, STEP);
  assert.equal(view.ownBodyShown(), 1);
  const middle = add(GROUND, [0, 1, 0]);
  for (const isGoingIn of [true, false]) {
    view.toggle();
    let last = view.ownBodyShown();
    for (let frame = 0; frame < SETTLED; frame++) {
      const { eye } = view.view(third, GROUND, AHEAD, STEP);
      const shown = view.ownBodyShown();
      assert.ok(isGoingIn ? shown <= last : shown >= last, `turned back at frame ${frame}`);
      assert.ok(Math.abs(shown - last) < FASTEST_FADE, `jumped by ${Math.abs(shown - last)} at frame ${frame}`);
      if (distanceBetween(eye, middle) < BODY_REACH) assert.equal(shown, 0, `the eye is inside a body still shown ${shown}`);
      last = shown;
    }
    assert.equal(last, isGoingIn ? 0 : 1);
  }
});

test('first person takes nothing from a zoom far out, and gives it back on return', () => {
  const view = createPointOfView();
  assert.equal(view.zoom(FARTHEST_ZOOM), FARTHEST_ZOOM);
  view.toggle();
  assert.equal(view.zoom(FARTHEST_ZOOM), POINT_OF_VIEW.zoom);
  assert.equal(view.zoom(NEAREST_ZOOM), NEAREST_ZOOM);
  view.toggle();
  assert.equal(view.zoom(FARTHEST_ZOOM), FARTHEST_ZOOM);
});
