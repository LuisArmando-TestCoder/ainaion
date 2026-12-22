import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstPersonShare, PORTAL_APPROACH, towardTheBeingsEyes } from '../src/app/portal-nearness.ts';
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
  assert.equal(towardTheBeingsEyes(third, GROUND, AHEAD, 0), third);
});

test('the view closes in steadily on the way to either portal and is first person at the doorway', () => {
  const shares = [9, 7, 5, 3, 1.2, 0].map((metres) => firstPersonShare(pair, away(metres)));
  shares.slice(1).forEach((share, index) => assert.ok(share >= shares[index]!));
  assert.equal(shares.at(-1), 1);
  assert.equal(firstPersonShare(pair, [420, 0, 0]), 1);
});

test('in first person the eye sits at the being\'s eyes, just ahead of the head, looking where it walks', () => {
  const pose = towardTheBeingsEyes(third, GROUND, AHEAD, 1);
  const eyes = add(GROUND, add(scale(normalize(GROUND), PORTAL_APPROACH.eyeHeight), scale(AHEAD, PORTAL_APPROACH.eyeAhead)));
  assert.ok(distanceBetween(pose.eye, eyes) < 1e-9);
  assert.ok(pose.target[2] - pose.eye[2] > PORTAL_APPROACH.looksAhead - 1e-9);
});

test('on the way in, the eye passes beside the head and never through it', () => {
  const head = add(GROUND, scale(normalize(GROUND), PORTAL_APPROACH.eyeHeight));
  const behind = { ...third, eye: add(head, scale(AHEAD, -3)) };
  [0.3, 0.5, 0.7, 0.85, 0.95].forEach((share) => {
    const eye = towardTheBeingsEyes(behind, GROUND, AHEAD, share).eye;
    assert.ok(distanceBetween(eye, head) > HEAD_RADIUS, `at ${share} the eye is ${distanceBetween(eye, head).toFixed(2)} m from the head's middle`);
  });
});
