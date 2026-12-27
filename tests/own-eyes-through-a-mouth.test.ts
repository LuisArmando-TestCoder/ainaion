/** @central Through his own eyes a crossing cannot be felt. Somebody walks into a wormhole straight, at a slant and aside, slowly and fast, while he looks ahead, to the side, or back at where he comes from. From one step to the next his look must not turn and his eyes must not leap, and the world a line of sight ends in, his own or the second one, must be the same just before his eyes step across and just after. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFollowCamera } from '../src/app/follow-camera.ts';
import { createPointOfView } from '../src/app/point-of-view.ts';
import { createPortalTravel } from '../src/app/portal-travel.ts';
import { lensOf, withPortals } from '../src/app/portal-views.ts';
import type { BodyPose } from '../src/engine/body/anatomy.ts';
import type { FrameView } from '../src/engine/gpu/view.ts';
import { add, distanceBetween, dot, normalize, rotateAround, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import type { WalkerState } from '../src/engine/physics/index.ts';
import { footOf, type Passage } from '../src/engine/world/portal.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';
import type { Sight } from '../src/engine/world/voxel-sight.ts';
import { mouthOn, WORMHOLE } from '../src/engine/world/wormhole.ts';

const STEP = 1 / 60;
const LOOKS_AT = 60;
const near = mouthOn([0, PLANET.radius, 0], [0, PLANET.radius, 10]);
const far = mouthOn([PLANET.radius, 0, 0], [PLANET.radius, 7, 7]);
const pair = { near, far };
const openAir = { clear: () => true, clearShare: () => 1 } as unknown as Sight;
const SAME: Passage = { point: (at) => at, direction: (toward) => toward };
const BEARINGS = Array.from({ length: 12 }, (_, at) => (at / 12) * Math.PI * 2);

interface Seen {
  readonly eye: Vec3;
  readonly look: Vec3;
  readonly opening: number;
  readonly worlds: readonly string[];
}

const flat = (portal: typeof near, eye: Vec3): Vec3 => {
  const offset = sub(eye, portal.origin);
  return sub(offset, scale(portal.up, dot(offset, portal.up)));
};

function worldsAround(eye: Vec3, look: Vec3): readonly string[] {
  const isNear = distanceBetween(eye, near.origin) < distanceBetween(eye, far.origin);
  const [home, other] = isNear ? [near, 'far'] : [far, 'near'];
  const offset = flat(home, eye);
  return BEARINGS.map((bearing) => {
    const ray = rotateAround(normalize(sub(look, scale(home.up, dot(look, home.up)))), home.up, bearing);
    const along = -dot(offset, ray);
    const misses = Math.hypot(...add(offset, scale(ray, along)));
    return along > 0 && misses < WORMHOLE.radius ? other : isNear ? 'near' : 'far';
  });
}

function walked(pace: number, aside: number, look: number): readonly (readonly [Seen, Seen])[] {
  const camera = createFollowCamera(openAir, 1);
  const eyes = createPointOfView();
  eyes.toggle();
  let heading = scale(near.normal, -1);
  let position = scale(normalize(add(footOf(near), add(scale(near.right, aside), scale(near.normal, 4 + 2 * pace)))), PLANET.radius);
  let carried = SAME;
  const travel = createPortalTravel(() => pair, {
    being: [({ point, direction }) => { [position, heading] = [point(position), direction(heading)]; }],
    camera: [camera.carry, (passage) => eyes.carry(passage.direction), (passage) => { carried = passage; }],
  });
  const steps: (readonly [Seen, Seen])[] = [];
  let last: Seen | undefined;
  for (let at = 0; at < (7 + 2 * pace) / (pace * STEP); at++) {
    const before = position;
    carried = SAME;
    position = scale(normalize(add(position, scale(heading, pace * STEP))), PLANET.radius);
    travel.beingMoved(before, position);
    const followed = travel.followed({ position, forward: heading, speed: pace, grounded: true, fallSpeed: 0, phase: 0 } as unknown as WalkerState, heading);
    camera.update(followed.walker, { heading: followed.heading, yaw: 0, pitch: 0, zoom: 1, resting: false }, STEP);
    camera.look(eyes.view(camera.pose(), followed.walker.position, followed.heading, STEP, 0, { turned: [at === LOOKS_AT ? look : 0, 0], isLooking: at >= LOOKS_AT, isMoving: true, isCarried: false }));
    camera.aim(travel.squeezedEye(camera.pose(), STEP, 1 - eyes.atTheEyes()));
    travel.cameraMoved(camera.pose().eye, followed.walker.position);
    const pose = camera.pose();
    const plain = { ...lensOf(pose, 1.6), portals: [near, far], walker: position, centre: position } as unknown as FrameView;
    const view = withPortals(plain, { camera: pose, body: {} as BodyPose, aspect: 1.6, blend: 1, span: STEP, detail: 1, lag: travel.lag(), emergingFrom: travel.emergingFrom(), ownBodyShown: 0 }, { pair, arches: [near, far], sight: openAir, isLand: () => false });
    const seen = { eye: pose.eye, look: normalize(sub(pose.target, pose.eye)), opening: view.window?.mouth?.straight.opening ?? 0, worlds: worldsAround(view.camera, normalize(sub(pose.target, pose.eye))) };
    if (last && at > LOOKS_AT + 1) steps.push([{ ...last, eye: carried.point(last.eye), look: carried.direction(last.look) }, seen]);
    last = seen;
  }
  return steps;
}

const WALKS = [1.6, 5, 11].flatMap((pace) => [0, 0.8, -1.1].flatMap((aside) => [0, 0.6, -1.2, Math.PI].map((look) => ({ pace, aside, look }))));

test('his look does not turn and his eyes do not leap while he steps through', () => {
  for (const { pace, aside, look } of WALKS) {
    const name = `${pace} m/s, ${aside} m aside, looking ${look.toFixed(1)}`;
    walked(pace, aside, look).forEach(([before, after]) => {
      const turned = (Math.acos(Math.min(1, dot(before.look, after.look))) * 180) / Math.PI;
      assert.ok(turned < 0.2, `${name}: the look turned ${turned.toFixed(2)} degrees in one step`);
      assert.ok(distanceBetween(before.eye, after.eye) < pace * STEP + 0.05, `${name}: the eyes leapt ${distanceBetween(before.eye, after.eye).toFixed(2)} m`);
    });
  }
});

test('he sees the second world where he looks through the ball and his own where he looks out, before and after', () => {
  for (const { pace, aside, look } of WALKS) {
    const steps = walked(pace, aside, look);
    assert.ok(new Set(steps.map(([, after]) => distanceBetween(after.eye, near.origin) < distanceBetween(after.eye, far.origin))).size === 2, 'his eyes never stepped across');
    for (const [before, after] of steps) {
      const strangers = before.worlds.filter((world, at) => world !== after.worlds[at]).length;
      assert.equal(after.opening, 0);
      assert.ok(strangers <= 4, `${pace} m/s, ${aside} m aside: ${strangers} of ${BEARINGS.length} directions changed world in one step`);
    }
  }
});
