import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPortalApproach, firstPersonShare, PORTAL_APPROACH, towardTheBeingsEyes } from '../src/app/portal-nearness.ts';
import { add, distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import type { PortalPair } from '../src/engine/world/portal.ts';

const GROUND: Vec3 = [0, 420, 0];
const HEAD_RADIUS = 0.13;
const AHEAD: Vec3 = [0, 0, 1];
const portalAt = (origin: Vec3) => ({ origin, right: [1, 0, 0] as Vec3, up: [0, 1, 0] as Vec3, normal: AHEAD });
const pair = { near: portalAt(GROUND), far: portalAt([420, 0, 0]) } as unknown as PortalPair;
const away = (metres: number): Vec3 => add(GROUND, scale(AHEAD, -metres));
const third = { eye: add(GROUND, [0, 3, -6] as Vec3), target: add(GROUND, [0, 1, 0] as Vec3), up: [0, 1, 0] as Vec3, fieldOfView: 1 };

test('far from every portal the camera is left in third person, and with no portals at all', () => {
  assert.equal(firstPersonShare(pair, away(PORTAL_APPROACH.thirdPersonBeyond + 1)), 0);
  assert.equal(firstPersonShare(null, GROUND), 0);
  assert.equal(towardTheBeingsEyes(third, GROUND, AHEAD, AHEAD, 0), third);
});

test('the view closes in steadily on the way to either portal and is first person at the doorway', () => {
  const shares = [9, 7, 5, 3, 1.2, 0].map((metres) => firstPersonShare(pair, away(metres)));
  shares.slice(1).forEach((share, index) => assert.ok(share >= shares[index]!));
  assert.equal(shares.at(-1), 1);
  assert.equal(firstPersonShare(pair, [420, 0, 0]), 1);
});

test('in first person the eye sits at the being\'s eyes, just ahead of the head, looking where it walks', () => {
  const pose = towardTheBeingsEyes(third, GROUND, AHEAD, AHEAD, 1);
  const eyes = add(GROUND, add(scale(normalize(GROUND), PORTAL_APPROACH.eyeHeight), scale(AHEAD, PORTAL_APPROACH.eyeAhead)));
  assert.ok(distanceBetween(pose.eye, eyes) < 1e-9);
  assert.ok(pose.target[2] - pose.eye[2] > PORTAL_APPROACH.looksAhead - 1e-9);
});

test('on the way in, the eye passes beside the head and never through it', () => {
  const head = add(GROUND, scale(normalize(GROUND), PORTAL_APPROACH.eyeHeight));
  const behind = { ...third, eye: add(head, scale(AHEAD, -3)) };
  [0.3, 0.5, 0.7, 0.85, 0.95].forEach((share) => {
    const eye = towardTheBeingsEyes(behind, GROUND, AHEAD, AHEAD, share).eye;
    assert.ok(distanceBetween(eye, head) > HEAD_RADIUS, `at ${share} the eye is ${distanceBetween(eye, head).toFixed(2)} m from the head's middle`);
  });
});

test('in first person the look turns slowly from where the camera pointed to where the body faces, and ends there', () => {
  const sideways: Vec3 = [1, 0, 0];
  const fromTheSide = { ...third, eye: add(GROUND, [-6, 3, 0] as Vec3), target: add(GROUND, [0, 1, 0] as Vec3) };
  const approach = createPortalApproach();
  const lookOf = (pose: typeof third): Vec3 => normalize([pose.target[0] - pose.eye[0], 0, pose.target[2] - pose.eye[2]]);
  approach.view(fromTheSide, GROUND, AHEAD, 0, 1 / 60);
  const first = lookOf(approach.view(fromTheSide, GROUND, AHEAD, 1, 1 / 60));
  assert.ok(first[0] * sideways[0] > 0.9, 'the look snapped to the body at once');
  const turns: number[] = [];
  let look = first;
  for (let frame = 0; frame < 300; frame++) {
    const next = lookOf(approach.view(fromTheSide, GROUND, AHEAD, 1, 1 / 60));
    turns.push(Math.acos(Math.min(1, look[0] * next[0] + look[2] * next[2])) * 60);
    look = next;
  }
  assert.ok(Math.max(...turns) < 2, `the look turned at ${Math.max(...turns).toFixed(2)} radians a second`);
  assert.ok(look[2] > 0.999, 'the look never reached where the body faces');
});

test('the eye sits ahead of the head along the body, not along the camera', () => {
  const approach = createPortalApproach();
  const pose = approach.view({ ...third, eye: add(GROUND, [-6, 3, 0] as Vec3) }, GROUND, AHEAD, 1, 1 / 60);
  assert.ok(pose.eye[2] - GROUND[2] > PORTAL_APPROACH.eyeAhead - 1e-6 && Math.abs(pose.eye[0]) < 1e-6);
});
