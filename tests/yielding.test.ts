/** @central The body gives way to walls, and the camera has a calm place to look at. Between walls too close for his shoulders he turns until they fit and comes through, beside a wall the line he walks on keeps the radius at which the lens would touch the stone, and along rough or narrowing walls the eye never leaps. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keepingOff } from '../src/engine/camera/occluder.ts';
import { CAMERA_PROFILES } from '../src/engine/camera/profiles.ts';
import { createCameraRig, type Occluder } from '../src/engine/camera/rig.ts';
import { length, mix, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { solidIn, type Solid } from '../src/engine/physics/surface.ts';
import { PACES } from '../src/engine/physics/walker.ts';
import { asideFor, CLEAR_WAY, yieldedTo } from '../src/engine/physics/yielding.ts';
import { EAST, type Local, localOf, ORIGIN, shapedTerrain } from './support/terrains.ts';

const TICK = 1 / 60;
const SETTLED = 60;
const LENS_KEEPS = 0.25;
const LEAST_JERK = { calm: 0.03 } as const;

const seenBy = (isSolid: Solid): Occluder => (from, to) => {
  const steps = Math.max(1, Math.ceil(length(sub(to, from)) / 0.1));
  for (let step = 1; step <= steps; step++) {
    if (!isSolid(mix(from, to, step / steps))) continue;
    let [open, shut] = [(step - 1) / steps, step / steps];
    for (let halving = 0; halving < 10; halving++) {
      const middle = (open + shut) / 2;
      if (isSolid(mix(from, to, middle))) shut = middle;
      else open = middle;
    }
    return open;
  }
  return 1;
};

function walked(wall: (at: Local) => number, ticks: number) {
  const ground = shapedTerrain(wall);
  const simulation = createSimulation(ground, ORIGIN, EAST);
  const rig = createCameraRig();
  const occluder = keepingOff(seenBy(solidIn(ground)), LENS_KEEPS);
  return Array.from({ length: ticks }, () => {
    simulation.step({ forward: PACES.walk, turn: 0 }, TICK);
    const { position, forward } = simulation.walker();
    const { eye } = rig.update({ anchor: position, forward, yaw: 0, pitchOffset: 0, zoom: 1, profile: CAMERA_PROFILES.walk }, occluder, TICK);
    return { place: localOf(position), eye: sub(eye, position), body: simulation.body() };
  });
}

const jerk = (first: Vec3, second: Vec3, third: Vec3): number => length(sub(sub(third, second), sub(second, first)));

const ALONG = {
  'a rough wall': ({ north, east }: Local) => (north > 0.45 + 0.08 * Math.sin(east * 2.1) + 0.02 * Math.sin(east * 9) ? 3 : 0),
  'walls that close in': ({ north, east }: Local) => (Math.abs(north) > 0.8 - 0.05 * Math.min(12, east) ? 3 : 0),
  'a slim passage': ({ north }: Local) => (Math.abs(north) > 0.3 ? 3 : 0),
};

for (const [name, wall] of Object.entries(ALONG)) {
  test(`along ${name} the camera never leaps`, () => {
    const eyes = walked(wall, 480).slice(SETTLED).map(({ eye }) => eye);
    const worst = Math.max(...eyes.slice(2).map((eye, index) => jerk(eyes[index]!, eyes[index + 1]!, eye)));
    assert.ok(worst < LEAST_JERK.calm, `the eye jerked by ${(worst * 1000).toFixed(0)} mm in one frame`);
  });
}

test('beside a wall the line he walks on drifts out to the radius of the lens', () => {
  const film = walked(({ north }) => (north > 0.3 ? 3 : 0), 480);
  assert.ok(Math.abs(0.3 - film.at(-1)!.place.north - CLEAR_WAY.radius) < 0.05, `it lies ${(0.3 - film.at(-1)!.place.north).toFixed(2)} m from the wall`);
});

test('where there is no wall near he is not moved', () => {
  const film = walked(() => 0, 240);
  assert.ok(Math.abs(film.at(-1)!.place.north) < 1e-3);
});

test('he keeps to the middle where there is no room for the radius on both sides', () => {
  assert.equal(asideFor({ L: 0.3, R: 0.3 }), 0);
  assert.ok(Math.abs(asideFor({ L: 0.2, R: 0.4 }) - 0.1) < 1e-9);
  assert.equal(asideFor({ L: 0.6, R: 0.7 }), 0);
});

test('he turns his shoulders only where they do not fit, and the more the slimmer it is', () => {
  const twist = (half: number): number => Math.abs(yieldedTo({ L: half, R: half }, 'L').twist);
  assert.equal(twist(0.6), 0);
  assert.ok(twist(0.24) > 0.1 && twist(0.18) > twist(0.24));
  assert.equal(yieldedTo({ L: 0.2, R: 0.2 }, 'L').twist, -yieldedTo({ L: 0.2, R: 0.2 }, 'R').twist);
});

test('he comes through a passage slimmer than his shoulders with both of them out of the stone', () => {
  const half = 0.22;
  const film = walked(({ north }) => (Math.abs(north) > half ? 3 : 0), 360);
  assert.ok(film.at(-1)!.place.east > 5, 'he got stuck');
  const widest = Math.max(...film.slice(120).flatMap(({ body }) => [body.shoulderL, body.shoulderR].map((shoulder) => Math.abs(localOf(shoulder).north))));
  assert.ok(widest < half - 0.03, `a shoulder reached ${widest.toFixed(2)} m from the middle`);
});
