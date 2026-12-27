import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import type { BodyPose } from '../src/engine/body/anatomy.ts';
import type { FrameView } from '../src/engine/gpu/view.ts';
import { lensOf, withPortals } from '../src/app/portal-views.ts';
import { gardenSites } from '../src/engine/world/garden-sites.ts';
import { sanctuariesOf } from '../src/engine/world/sanctuary-site.ts';
import { archesNear, GARDEN_PORTALS, gardenDoors, gardenPairNear } from '../src/engine/world/garden-portals.ts';
import { surfaceHeight } from '../src/engine/world/ground.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { crossingOf } from '../src/engine/world/portal-crossing.ts';
import {
  clipPlaneOf,
  eyeHasPassed,
  eyeThroughOpening,
  inDoorway,
  doorwaysOf,
  facesViewer,
  inPortal,
  passageThrough,
  PORTAL,
  portalOn,
  inFrustum,
  placeIn,
  portalSeen,
  screenRegionOf,
  WHOLE_SCREEN,
  steppedThrough,
  type Portal,
} from '../src/engine/world/portal.ts';
import { PORTAL_SLOTS } from '../src/engine/gpu/shaders/portal.wgsl.ts';
import { createSight, type Sight } from '../src/engine/world/voxel-sight.ts';
import { createVolume, type Solid } from '../src/engine/world/voxel-volume.ts';
import { meadowHomeNear, pastureOf } from '../src/engine/world/home.ts';
import { createSimulation, planetGround } from '../src/engine/physics/simulation.ts';
import { arrivalBeyond } from '../src/engine/physics/gateway.ts';
import { FIRST_HOME } from '../src/engine/world/sky.ts';
import { PLANET, WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const R = PLANET.radius;
const solidBall: Solid = (point) => length(point) < R;
const sightThrough = (solid: Solid): Sight => createSight(createVolume(solid));
const ball = sightThrough(solidBall);
const near = portalOn([0, R, 0], [0, R, 10]);
const far = portalOn([R, 0, 0], [R, 10, 0]);
const eyeFrom = (portal: Portal, right: number, up: number, ahead: number): Vec3 => add(portal.origin, add(scale(portal.right, right), add(scale(portal.up, up), scale(portal.normal, ahead))));

function looking(eye: Vec3, target: Vec3): Float32Array {
  return multiply(perspectiveReversedInfinite(1, 16 / 9, 0.05), lookAt(eye, target, normalize(eye)));
}

test('a portal stands upright on the ground and faces where it was told to', () => {
  assert.ok(Math.abs(dot(near.up, near.normal)) < 1e-9 && Math.abs(dot(near.right, near.normal)) < 1e-9);
  assert.ok(dot(near.normal, [0, 0, 1]) > 0.999);
  assert.ok(Math.abs(length(near.origin) - (R + PORTAL.height / 2 - PORTAL.sunk)) < 1e-9);
  assert.ok(dot(cross(near.right, near.up), near.normal) > 0.999);
});

test('walking into the front of one portal brings you out of the front of the other', () => {
  const passage = passageThrough(near, far);
  const entering = eyeFrom(near, 0.4, -0.5, 0.2);
  const out = inPortal(far, passage.point(entering));
  assert.ok(Math.abs(out[0] + 0.4) < 1e-9 && Math.abs(out[1] + 0.5) < 1e-9 && Math.abs(out[2] + 0.2) < 1e-9);
  assert.ok(dot(passage.direction(scale(near.normal, -1)), far.normal) > 0.999, 'heading in becomes heading out');
  assert.ok(dot(passage.direction(near.up), far.up) > 0.999, 'up stays up');
  const back = passageThrough(far, near).point(passage.point(entering));
  assert.ok(distanceBetween(back, entering) < 1e-9, 'the pair leads to one another');
});

test('only a step from front to back inside the opening counts as passing through', () => {
  assert.ok(steppedThrough(near, eyeFrom(near, 0, 0, 0.1), eyeFrom(near, 0, 0, -0.1)));
  assert.ok(!steppedThrough(near, eyeFrom(near, 0, 0, -0.1), eyeFrom(near, 0, 0, 0.1)), 'not from behind');
  assert.ok(!steppedThrough(near, eyeFrom(near, PORTAL.width, 0, 0.1), eyeFrom(near, PORTAL.width, 0, -0.1)), 'not beside it');
  assert.ok(!steppedThrough(near, eyeFrom(near, 0, 0, 0.3), eyeFrom(near, 0, 0, 0.1)), 'not before reaching it');
});

test('a walker crossing either portal is sent to the other one', () => {
  const pair = { near, far };
  const feet = (portal: Portal, ahead: number): Vec3 => scale(normalize(eyeFrom(portal, 0, 0, ahead)), R);
  assert.equal(crossingOf(pair, feet(near, 0.05), feet(near, -0.05))?.exit, far);
  assert.equal(crossingOf(pair, feet(far, 0.05), feet(far, -0.05))?.exit, near);
  assert.equal(crossingOf(pair, feet(near, 2), feet(near, 1.9)), null);
});

test('the far side is cut at the exit portal so nothing behind it hides the view', () => {
  const plane = clipPlaneOf(far);
  const side = (point: Vec3): number => dot(point, [plane[0], plane[1], plane[2]]) + plane[3];
  assert.ok(side(eyeFrom(far, 0, 0, 3)) > 0 && side(eyeFrom(far, 0, 0, -3)) < 0);
});

test('a portal is seen only from its front, inside the view, and within reach', () => {
  const eye = eyeFrom(near, 0, 0.2, 8);
  assert.ok(portalSeen(near, { viewProjection: looking(eye, near.origin), camera: eye }));
  assert.ok(!portalSeen(near, { viewProjection: looking(eye, add(eye, scale(near.normal, 5))), camera: eye }), 'looking away');
  const behind = eyeFrom(near, 0, 0.2, -8);
  assert.ok(!facesViewer(near, behind) && !portalSeen(near, { viewProjection: looking(behind, near.origin), camera: behind }));
  const tooFar = eyeFrom(near, 0, 80, PORTAL.farthestSeen + 50);
  assert.ok(!portalSeen(near, { viewProjection: looking(tooFar, near.origin), camera: tooFar }));
});

test('the curve of the planet hides a portal that is inside the view but beyond the horizon', () => {
  const angle = 0.7;
  const eye: Vec3 = [0, (R + 1.7) * Math.cos(angle), (R + 1.7) * Math.sin(angle)];
  const view = looking(eye, near.origin);
  assert.ok(distanceBetween(eye, near.origin) < PORTAL.farthestSeen);
  assert.ok(!ball.clear(eye, near.origin));
  assert.ok(!portalSeen(near, { viewProjection: view, camera: eye }), 'the planet is in the way');
  const high: Vec3 = scale(normalize(eye), R + 60);
  assert.ok(portalSeen(near, { viewProjection: looking(high, near.origin), camera: high }), 'from high enough it clears the horizon');
});

test('a portal of which only the rim reaches into the picture is still seen', () => {
  const eye = eyeFrom(near, 0, 0.2, 8);
  const across = placeIn(near, [near.width / 2 + PORTAL.rim / 2, 0, 0]);
  const turned = (share: number): Float32Array => looking(eye, add(eye, add(scale(near.normal, -1), scale(near.right, share))));
  const shares = Array.from({ length: 400 }, (_, step) => step / 100);
  const isRimIn = (share: number): boolean => inFrustum(turned(share), [across]);
  const last = shares.filter(isRimIn).at(-1)!;
  assert.ok(last > 0.5 && !inFrustum(turned(last), [near.origin]), 'the middle has left the picture');
  assert.ok(portalSeen(near, { viewProjection: turned(last), camera: eye }));
});

test('every garden on dry land holds a portal standing on its centre and facing its north gate', () => {
  const doors = gardenDoors(WORLD_SEED);
  assert.equal(doors.length + sanctuariesOf(WORLD_SEED).length, gardenSites(WORLD_SEED).length, 'a garden under the sea has a sanctuary instead');
  for (const door of doors) {
    const up = normalize(door.site.centre);
    assert.ok(dot(normalize(door.portal.origin), up) > 1 - 1e-9, 'the portal stands on the centre of its garden');
    const foot = length(door.portal.origin) - (door.portal.height / 2 - PORTAL.sunk);
    assert.ok(Math.abs(foot - (R + surfaceHeight(up[0] * R, up[1] * R, up[2] * R, WORLD_SEED))) < 1e-6, 'its foot is on the ground');
    assert.ok(dot(door.portal.normal, door.site.north) > 0.99, 'it faces the north gate');
  }
});

test('a garden portal leads to another garden, and all but at most one lead straight back', () => {
  const doors = gardenDoors(WORLD_SEED);
  const oneWay = doors.filter((door, index) => doors[door.leadsTo]!.leadsTo !== index);
  doors.forEach((door, index) => assert.notEqual(door.leadsTo, index, 'a portal never leads to its own garden'));
  assert.ok(oneWay.length <= 1, `${oneWay.length} portals do not lead back`);
});

test('the arches drawn are the pair in play first, then the gardens nearest the being, each once', () => {
  const doors = gardenDoors(WORLD_SEED);
  const here = doors[0]!.site.centre;
  const pair = gardenPairNear(doors, here)!;
  const arches = archesNear(doors, here, pair);
  assert.deepEqual(arches.slice(0, 2), [pair.near, pair.far]);
  assert.equal(arches.length, Math.min(doors.length, 2 + GARDEN_PORTALS.archesDrawn));
  assert.equal(new Set(arches).size, arches.length);
  assert.ok(arches.length <= PORTAL_SLOTS, 'more arches than the portal pass can draw');
  const drawn = new Set(arches);
  const nearestLeftOut = Math.max(...doors.filter((door) => !drawn.has(door.portal)).map((door) => dot(door.site.centre, here)));
  const farthestDrawn = Math.min(...doors.filter((door) => drawn.has(door.portal) && door.portal !== pair.far).map((door) => dot(door.site.centre, here)));
  assert.ok(farthestDrawn >= nearestLeftOut);
});

test('the portal in play is the one in the garden nearest the being, paired with its partner garden', () => {
  const doors = gardenDoors(WORLD_SEED);
  doors.forEach((door) => {
    const pair = gardenPairNear(doors, door.site.centre)!;
    assert.equal(pair.near, door.portal);
    assert.equal(pair.far, doors[door.leadsTo]!.portal);
  });
});

test('the being walks into a garden portal and steps out of its partner garden, still walking the same way', () => {
  const planet = buildPlanet(WORLD_SEED);
  const home = meadowHomeNear(FIRST_HOME, pastureOf(planet));
  const pair = gardenPairNear(gardenDoors(WORLD_SEED), home)!;
  const simulation = createSimulation(planetGround(planet), home);
  simulation.teleport(normalize(add(pair.near.origin, scale(pair.near.normal, 3))), scale(pair.near.normal, -1));
  let passes = 0;
  for (let step = 0; step < 360; step++) {
    const before = simulation.walker().position;
    simulation.step({ forward: 1, turn: 0 }, 1 / 60);
    const arrival = arrivalBeyond(pair, before, simulation.walker());
    if (!arrival) continue;
    passes += 1;
    const stride = simulation.walker();
    const body = simulation.body();
    simulation.carry(arrival.passage);
    assert.equal(simulation.walker().phase, stride.phase, 'the stride is not restarted');
    assert.equal(simulation.walker().speed, stride.speed, 'the pace is kept');
    assert.ok(Math.abs(distanceBetween(simulation.body().head, simulation.body().toeL) - distanceBetween(body.head, body.toeL)) < 1e-6, 'the body passes rigidly');
    assert.ok(dot(simulation.walker().forward, pair.far.normal) > 0.9, 'steps out along the far portal\'s front');
  }
  assert.equal(passes, 1);
  const local = inPortal(pair.far, simulation.walker().position);
  assert.ok(local[2] > 1 && Math.abs(local[0]) < 2, `ended ${local} from the far portal`);
});

test('the view beyond is drawn only where the arch covers the screen', () => {
  const eye = eyeFrom(near, 0, 0.2, 24);
  const region = screenRegionOf(near, looking(eye, near.origin));
  const width = region.right - region.left;
  const height = region.bottom - region.top;
  assert.ok(width > 0.05 && width < 0.2, `width ${width}`);
  assert.ok(height > 0.1 && height < 0.4, `height ${height}`);
  assert.ok(region.left < 0.5 && region.right > 0.5 && region.top < 0.5 && region.bottom > 0.5, 'centred on the portal');
  const close = eyeFrom(near, 0, 0.2, 0.5);
  assert.deepEqual(screenRegionOf(near, looking(close, add(close, near.right))), WHOLE_SCREEN, 'a corner behind the eye falls back to the whole screen');
});

test('the doorway is the space just in front of and behind the opening', () => {
  assert.ok(inDoorway(near, eyeFrom(near, 0, 0, 1)));
  assert.ok(inDoorway(near, eyeFrom(near, 0, 0, -1)));
  assert.ok(!inDoorway(near, eyeFrom(near, 0, 0, 3)), 'too far ahead');
  assert.ok(!inDoorway(near, eyeFrom(near, 3, 0, 0.5)), 'beside the arch');
});

test('a camera following the being is squeezed through the opening, not over the arch', () => {
  const target = eyeFrom(near, 0, 0, -2);
  const high = eyeFrom(near, 0.4, 3.5, 4);
  const eye = eyeThroughOpening(near, target, high);
  const [, aboveTarget, aheadTarget] = inPortal(near, target);
  const [, aboveEye, aheadEye] = inPortal(near, eye);
  const share = aheadTarget / (aheadTarget - aheadEye);
  const crossingHeight = aboveTarget + (aboveEye - aboveTarget) * share;
  assert.ok(crossingHeight <= PORTAL.height / 2 - PORTAL.width / 2 + PORTAL.eyeArchRise + 1e-6, `crosses at ${crossingHeight}`);
  assert.ok(Math.abs(distanceBetween(eye, target) - distanceBetween(high, target)) < 1e-6, 'keeps its distance');
  const through = eyeFrom(near, 0, 0.2, 4);
  assert.deepEqual(eyeThroughOpening(near, target, through), through, 'an eye already lined up is left alone');
  const notYet = eyeFrom(near, 0, 0, 0.5);
  assert.deepEqual(eyeThroughOpening(near, notYet, high), high, 'nothing happens before the being has crossed');
});

test('the squeeze grows smoothly from nothing as the being moves past the portal', () => {
  const high = eyeFrom(near, 0, 4, 3);
  const justPast = eyeThroughOpening(near, eyeFrom(near, 1.1, 1.6, -0.01), high);
  assert.ok(distanceBetween(justPast, high) < 0.1, `moved ${distanceBetween(justPast, high)}`);
});

test('the portal has thickness: the camera changes side before its near plane reaches the surface', () => {
  assert.ok(!eyeHasPassed(near, eyeFrom(near, 0, 0, PORTAL.thickness + 0.1)));
  assert.ok(eyeHasPassed(near, eyeFrom(near, 0, 0, PORTAL.thickness - 0.01)));
  assert.ok(eyeHasPassed(near, eyeFrom(near, 0, 0, -2)), 'a camera already behind follows at once');
  assert.ok(PORTAL.thickness > 0.05 * 3, 'thicker than the near plane');
});

test('a portal is a doorway from both sides: walking into its back brings you out of the back of the other', () => {
  const pair = { near, far };
  const behind = eyeFrom(near, 0.2, -PORTAL.height / 2, -0.4);
  const through = eyeFrom(near, 0.2, -PORTAL.height / 2, 0.4);
  const crossing = crossingOf(pair, behind, through);
  assert.ok(crossing, 'a step through the back of the portal was not a crossing');
  const arrived = passageThrough(crossing.entry, crossing.exit).point(through);
  const [across, , ahead] = inPortal(far, arrived);
  assert.ok(ahead < 0, `came out ${ahead.toFixed(2)} m in front of the far portal instead of behind it`);
  assert.ok(Math.abs(Math.abs(ahead) - 0.4) < 1e-6 && Math.abs(Math.abs(across) - 0.2) < 1e-6);
  const front = crossingOf(pair, eyeFrom(near, 0, -PORTAL.height / 2, 0.4), eyeFrom(near, 0, -PORTAL.height / 2, -0.4));
  assert.ok(front && front.entry === near && front.exit === far);
});

test('all four faces of the pair are doorways, each paired with the same face of the other portal', () => {
  const doorways = doorwaysOf({ near, far }, [0, 0, 0]);
  assert.equal(doorways.length, 4);
  doorways.forEach((doorway) => assert.ok(dot(doorway.entry.normal, doorway.entry.normal) > 0.999 && doorway.entry.origin !== doorway.exit.origin));
  assert.ok(dot(doorways[2]!.entry.normal, near.normal) < -0.999 && dot(doorways[2]!.exit.normal, far.normal) < -0.999);
});

test('a portal shows its window from behind as well as from the front', () => {
  const pair = { near, far };
  for (const ahead of [6, -6]) {
    const eye = eyeFrom(near, 0, 0.2, ahead);
    const camera = { eye, target: near.origin, up: near.up, fieldOfView: 1 };
    const view = { ...lensOf(camera, 1.6), portals: [near, far], walker: eyeFrom(near, 0, 0, ahead) } as unknown as FrameView;
    const shown = withPortals(view, { camera, body: {} as BodyPose, aspect: 1.6, blend: 1, span: 1 / 60, detail: 1, lag: null, emergingFrom: null, ownBodyShown: 1 }, { pair, arches: [near, far], sight: { clear: () => true }, isLand: () => false });
    assert.equal(shown.window?.portal, 0, `no window seen from ${ahead} m`);
  }
});
