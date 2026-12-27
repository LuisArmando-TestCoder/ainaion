/** @central The camera's own passage through a portal. He walks through while the camera follows in fine steps; carried back into one space, neither the eye, nor what it looks at, nor which way is up may jump, the picture may never show the wrong world, and the past picture stays lined up. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFollowCamera, type CameraPose, carriedCamera } from '../src/app/follow-camera.ts';
import { between } from '../src/app/interpolation.ts';
import { createPointOfView } from '../src/app/point-of-view.ts';
import { createPortalTravel, sightThrough } from '../src/app/portal-travel.ts';
import { lensOf, withPortals } from '../src/app/portal-views.ts';
import { JOINTS, type BodyPose } from '../src/engine/body/anatomy.ts';
import { EASY_HANDS } from '../src/engine/body/hands.ts';
import { carriedPast } from '../src/engine/gpu/temporal.ts';
import type { FrameView } from '../src/engine/gpu/view.ts';
import { add, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import type { WalkerState } from '../src/engine/physics/index.ts';
import { type Crossing, inPortal, passageThrough, PORTAL, type Portal, portalOn, projected } from '../src/engine/world/portal.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';
import type { Sight } from '../src/engine/world/voxel-sight.ts';

const STEP = 1 / 60;
const WALK = { runUp: 7, metres: 15, blends: [0, 0.25, 0.5, 0.75, 0.99] } as const;
const near = portalOn([0, PLANET.radius, 0], [0, PLANET.radius, 10]);
const far = portalOn([PLANET.radius, 0, 0], [PLANET.radius, 7, 7]);
const pair = { near, far };
const openAir = { clear: () => true, clearShare: () => 1 } as unknown as Sight;
const STILL = Object.fromEntries(JOINTS.map((joint) => [joint, [0, 0, 0]])) as unknown as BodyPose;

interface Shown {
  readonly camera: CameraPose;
  readonly side: Portal;
  readonly view: FrameView;
  readonly hasPassed: boolean;
}

interface Walk {
  readonly metresPerSecond: number;
  readonly zoom: number;
  readonly pitch: number;
  readonly isFirstPerson: boolean;
  readonly aside: number;
  readonly sways?: { readonly wide: number; readonly pace: number };
  readonly stops?: number;
  readonly hasNoReturn?: boolean;
}

const groundAt = (portal: Portal, across: number, ahead: number): Vec3 => {
  const point = add(portal.origin, add(scale(portal.right, across), scale(portal.normal, ahead)));
  return scale(normalize(point), PLANET.radius);
};

function filmed({ metresPerSecond, zoom, pitch, isFirstPerson, aside, sways = { wide: 0, pace: 0 }, stops = Infinity, hasNoReturn = false }: Walk): Shown[] {
  const camera = createFollowCamera(openAir, zoom);
  const pointOfView = createPointOfView();
  if (isFirstPerson) pointOfView.toggle();
  let position = groundAt(near, aside, WALK.runUp + metresPerSecond);
  let heading = scale(near.normal, -1);
  let side = near;
  let previous = camera.pose();
  const shots: Shown[] = [];
  const travel = createPortalTravel(() => pair, {
    being: [(passage) => { [position, heading] = [passage.point(position), passage.direction(heading)]; }],
    camera: [camera.carry, (passage) => pointOfView.carry(passage.direction), (passage) => {
      previous = carriedCamera(previous, passage);
      side = side === near ? far : near;
    }],
  }, () => hasNoReturn && isOut);
  let yaw = 0;
  let isOut = false;
  let walkedPast = 0;
  let swaying = 0;
  for (let frame = 0; frame * STEP * metresPerSecond < WALK.runUp + WALK.metres + metresPerSecond; frame++) {
    previous = camera.pose();
    const before = position;
    const paced = walkedPast < stops ? metresPerSecond * STEP : 0;
    position = scale(normalize(add(position, scale(heading, paced))), PLANET.radius);
    travel.beingMoved(before, position);
    isOut ||= travel.lag() !== null;
    walkedPast += isOut ? paced : 0;
    swaying += isOut ? STEP : 0;
    yaw = sways.wide * Math.sin(sways.pace * swaying);
    const walker = { position, forward: heading, speed: metresPerSecond, grounded: true, fallSpeed: 0, phase: 0 } as unknown as WalkerState;
    const followed = travel.followed(walker, heading);
    camera.update(followed.walker, { heading: followed.heading, yaw, pitch, zoom, resting: false }, STEP);
    camera.look(pointOfView.view(camera.pose(), followed.walker.position, followed.walker.forward, STEP));
    camera.aim(travel.squeezedEye(camera.pose(), STEP));
    travel.cameraMoved(camera.pose().eye, followed.walker.position);
    if (frame * STEP < 1) continue;
    for (const blend of WALK.blends) {
      const shown = between({ body: STILL, hands: EASY_HANDS, camera: previous }, { body: STILL, hands: EASY_HANDS, camera: camera.pose() }, blend).camera;
      const plain = { ...lensOf(shown, 1.6), portals: [near, far], walker: position, centre: position } as unknown as FrameView;
      const view = withPortals(plain, { camera: shown, body: STILL, aspect: 1.6, blend, span: 1 / 60, detail: 1, lag: travel.lag(), emergingFrom: travel.emergingFrom(), ownBodyShown: 1 }, { pair, arches: [near, far], sight: openAir, isLand: () => false });
      shots.push({ camera: shown, side, view, hasPassed: side === far });
    }
  }
  return shots;
}

const inOneSpace = ({ camera, side }: Shown): CameraPose => (side === far ? carriedCamera(camera, passageThrough(far, near)) : camera);
const WALKS: readonly Walk[] = [
  { metresPerSecond: 1.6, zoom: 1, pitch: 0, isFirstPerson: false, aside: 0 },
  { metresPerSecond: 5, zoom: 1, pitch: 0.4, isFirstPerson: false, aside: 0.6 },
  { metresPerSecond: 11, zoom: 1.8, pitch: 0.3, isFirstPerson: false, aside: -0.5 },
  { metresPerSecond: 1.6, zoom: 1, pitch: 0, isFirstPerson: true, aside: 0.2 },
  { metresPerSecond: 7, zoom: 1, pitch: 0, isFirstPerson: true, aside: 0 },
];
const nameOf = (walk: Walk): string => `${walk.metresPerSecond} m/s, zoom ${walk.zoom}${walk.isFirstPerson ? ', first person' : ''}`;

test('the picture never jumps, tilts or skews while the camera passes a portal', () => {
  for (const walk of WALKS) {
    const shots = filmed(walk).map(inOneSpace);
    const allowed = walk.metresPerSecond * STEP * 2 + 0.05;
    shots.slice(1).forEach((shot, index) => {
      const last = shots[index]!;
      assert.ok(dot(shot.up, last.up) > 0.9999, `${nameOf(walk)}: up turned ${(Math.acos(Math.min(1, dot(shot.up, last.up))) * 57.3).toFixed(1)} degrees at picture ${index}`);
      assert.ok(distanceBetween(shot.eye, last.eye) < allowed, `${nameOf(walk)}: the eye jumped ${distanceBetween(shot.eye, last.eye).toFixed(2)} m at picture ${index}`);
      const [looking, looked] = [shot, last].map(({ eye, target }) => normalize(sub(target, eye))) as [Vec3, Vec3];
      assert.ok(dot(looking, looked) > 0.999, `${nameOf(walk)}: the view swung ${(Math.acos(Math.min(1, dot(looking, looked))) * 57.3).toFixed(1)} degrees at picture ${index}`);
    });
  }
});

test('the camera is on the far side in the end, and passes only once', () => {
  for (const walk of WALKS) {
    const shots = filmed(walk);
    assert.ok(shots.at(-1)!.hasPassed, nameOf(walk));
    assert.equal(shots.slice(1).filter(({ side }, index) => side !== shots[index]!.side).length, 1, nameOf(walk));
  }
});

test('in the doorway the world straight ahead is always the far one', () => {
  for (const walk of WALKS) {
    for (const shot of filmed(walk)) {
      const ahead = inPortal(near, inOneSpace(shot).eye)[2];
      if (Math.abs(ahead) > 2) continue;
      const isFarAhead = shot.hasPassed ? shot.view.window === undefined || ahead < 0 : shot.view.window?.portal === 0 && ahead > PORTAL.thickness / 3;
      assert.ok(isFarAhead, `${nameOf(walk)}: the near world showed with the eye ${ahead.toFixed(2)} m before the surface`);
    }
  }
});

test('while the camera follows through, only what stands on its own side of the arch blocks its view of him', () => {
  const stoneAt = (portal: Portal, ahead: number): Sight => {
    const stone = add(portal.origin, scale(portal.normal, ahead));
    const clearShare = (from: Vec3, to: Vec3): number => {
      const span = sub(to, from);
      const share = Math.max(0, Math.min(1, dot(sub(stone, from), span) / dot(span, span)));
      return distanceBetween(add(from, scale(span, share)), stone) < 0.5 ? share : 1;
    };
    return { clearShare, clear: (from, to) => clearShare(from, to) === 1 };
  };
  const target = sub(near.origin, scale(near.normal, 5));
  const eye = add(near.origin, scale(near.normal, 3));
  const seenPast = (portal: Portal, ahead: number): number => sightThrough(stoneAt(portal, ahead), () => ({ entry: near, exit: far })).clearShare(target, eye);
  assert.equal(seenPast(near, -2), 1, 'a stone behind the near arch is not in the way');
  assert.ok(Math.abs(seenPast(near, 2) - 7 / 8) < 0.02, 'a stone before the near arch is');
  assert.ok(Math.abs(seenPast(far, 2) - 3 / 8) < 0.02, 'a stone before the far arch is');
  assert.equal(seenPast(far, -2), 1, 'a stone behind the far arch is not');
});

test('the past picture is carried through with the camera', () => {
  const through: Crossing = { entry: near, exit: far };
  const passage = passageThrough(through.entry, through.exit);
  const camera: CameraPose = { eye: add(near.origin, scale(near.normal, 0.3)), target: sub(near.origin, near.normal), up: near.up, fieldOfView: 1 };
  const spot = add(near.origin, add(scale(near.normal, -8), near.right));
  const { viewProjection } = lensOf(camera, 1.6);
  const carried = carriedPast({ viewProjection, camera: camera.eye, seconds: 0 }, passage);
  const [was, is] = [projected(viewProjection, spot), projected(carried.viewProjection, passage.point(spot))];
  assert.ok(distanceBetween(was, is) < 1e-2, `moved ${distanceBetween(was, is)}`);
  assert.ok(distanceBetween(carried.camera, passage.point(camera.eye)) < 1e-9);
});

const SWAYS = [-1.6, -0.8, 0.8, 1.6].flatMap((wide) => [2, 3.5, 5].flatMap((pace) => [0.4, 0.8, 1.6, 2.6].map((stops) => ({ metresPerSecond: 1.6, zoom: 1, pitch: 0, isFirstPerson: false, aside: 0, sways: { wide, pace }, stops }))));
const swayOf = ({ sways, stops }: Walk): string => `swaying ${sways?.wide} rad at ${sways?.pace}, ${stops} m past the door`;

test('a camera that sways round him while he stands before the door he came out of goes back only through the opening', () => {
  for (const walk of SWAYS) {
    const shots = filmed(walk);
    shots.slice(1).forEach((shot, index) => {
      if (shot.side === shots[index]!.side || shot.hasPassed) return;
      const [across, above] = inPortal(near, inOneSpace(shot).eye);
      assert.ok(Math.abs(across) <= near.width / 2 && Math.abs(above) <= near.height / 2, `${swayOf(walk)}: it went back ${across.toFixed(2)} m aside, ${above.toFixed(2)} m above`);
    });
  }
});

test('through a door without return the camera goes once, however it sways', () => {
  for (const walk of SWAYS) {
    const shots = filmed({ ...walk, hasNoReturn: true });
    const changes = shots.slice(1).filter(({ side }, index) => side !== shots[index]!.side).length;
    assert.ok(changes <= 1, `${swayOf(walk)}: it changed worlds ${changes} times`);
  }
});
