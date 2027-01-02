/** @central Holds the lantern rooms of the caves to what they promise: every piece of a description finds its place clear of the rock, a room fits the uniform it is lit from, the lattice lets through the share of light that its laths say, every round seat can be reached and sat on, and a room costs no more than it may at any distance. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { steerIntent, STILL } from '../src/app/steering.ts';
import { ROOM_HOLDS } from '../src/engine/gpu/shaders/lantern-room-light.wgsl.ts';
import { opennessOf, fitsThrough } from '../src/engine/mappings/geometry/index.ts';
import { add, cross, hurried, length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { ROOM_LEVELS, roomMesh } from '../src/engine/mesh/cave/lantern-room-mesh.ts';
import { loadCavePatiently } from '../src/engine/mesh/index.ts';
import { createCaverns } from '../src/engine/physics/caverns.ts';
import { createSeating } from '../src/engine/physics/seating.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { LANTERN_ROOMS } from '../src/engine/world/cave/lantern-room.ts';
import { SCREEN_LATTICE } from '../src/engine/world/cave/lantern-things.ts';
import { caveSpace, planCave, planGallery, shapeCave } from '../src/engine/world/index.ts';

const SEATS_IN_A_RING = 5;
const STEP = 1 / 60;
const MOST_TRIANGLES = { near: 36000, middle: 18500, far: 4600 } as const;
const load = hurried(loadCavePatiently());
const shape = shapeCave(planCave());
const space = caveSpace({ foot: [0, 500, 0], inward: [0, 0, 1] }, shape.bounds);
const land = { under: () => ({ radius: 500 }) } as unknown as Ground;

test('every piece of a room and all that it holds finds its place', () => {
  assert.equal(load.rooms.length, LANTERN_ROOMS.length);
  load.rooms.forEach(({ things }, nth) => assert.equal(things.length, LANTERN_ROOMS[nth]!.pieces.reduce((sum, { holds = [] }) => sum + 1 + holds.length, 0)));
});

test('a room fits the light it is lit from, and every number of it is a number', () => {
  for (const { lamps, screens, lasers, smokes, rug, things, lit } of load.rooms) {
    assert.ok(lamps.length <= ROOM_HOLDS.lamps && screens.length <= ROOM_HOLDS.screens && lasers.length <= ROOM_HOLDS.lasers && smokes.length <= ROOM_HOLDS.smokes && rug.rings.length <= ROOM_HOLDS.rings);
    const numbers = JSON.stringify([lamps, screens, lasers, smokes, rug.rings, [...rug.heights], things, lit]);
    assert.ok(!numbers.includes('null'), 'a number of the room is lost');
  }
});

test('the lattice is open as far as its laths leave it open', () => {
  const steps = 200;
  const across = 20 * SCREEN_LATTICE.pitch;
  const open = Array.from({ length: steps * steps }, (_, nth) => fitsThrough(SCREEN_LATTICE, [((nth % steps) / steps) * across, (Math.floor(nth / steps) / steps) * across])).filter(Boolean).length / steps ** 2;
  assert.ok(Math.abs(open - opennessOf(SCREEN_LATTICE)) < 0.04, `${open.toFixed(3)} of it is open`);
});

test('every round seat of every rest can be reached and sat on', () => {
  const caverns = createCaverns(space, shape, planGallery());
  caverns.open(load.floor, load);
  const seating = createSeating(caverns.rests);
  const rests = shape.plan.places.filter(({ nook }) => nook !== undefined).length;
  assert.equal(caverns.rests().length, rests * SEATS_IN_A_RING);
  for (const { at, faces } of caverns.rests()) {
    caverns.attend(at);
    const ground = caverns.withCaves(land);
    const up: Vec3 = normalize(add(at, scale(faces, 1.1)));
    const stands = scale(up, ground.under(up).radius);
    assert.equal(seating.inReach({ position: stands, forward: scale(faces, -1) }, ground)?.does, 'sit', `no way to the seat at ${space.localOf(at).map((metres) => metres.toFixed(1)).join(', ')}, ${(length(stands) - length(at)).toFixed(2)} m over it`);
  }
});

test('the being goes round the things of the room, sits down in its ring and gets up again', () => {
  const caverns = createCaverns(space, shape, planGallery());
  caverns.open(load.floor, load);
  const { heart } = load.rooms[0]!;
  const ring = caverns.rests().filter(({ at }) => length(add(at, scale(space.worldOf(heart), -1))) < 4);
  assert.equal(ring.length, SEATS_IN_A_RING);
  for (const { at, faces } of ring) {
    const start = add(at, add(scale(faces, 1), scale(cross(normalize(at), faces), 0.5)));
    const simulation = createSimulation(land, start, scale(faces, -1), undefined, undefined, undefined, undefined, caverns, createSeating(caverns.rests));
    const pass = (until: () => boolean, ahead = 0): void => {
      for (let seconds = 0; seconds < 14 && !until(); seconds += STEP) simulation.step(steerIntent({ ...STILL, ahead }, faces, simulation.walker()), STEP);
    };
    pass(() => simulation.walker().grounded);
    assert.ok(simulation.tendAtHand(), 'nothing to sit on at hand');
    pass(() => simulation.seating.share() === 1);
    assert.equal(simulation.seating.share(), 1, 'not seated');
    pass(() => simulation.seating.share() === 0, 1);
    assert.equal(simulation.seating.share(), 0, 'not up again');
  }
});

test('a room costs no more triangles than it may, near, across the cave and far', () => {
  const mesh = roomMesh(load.rooms);
  load.rooms.forEach(({ things }, room) => ROOM_LEVELS.forEach((level, nth) => {
    const triangles = (mesh.rugOf(room, nth).count + things.reduce((sum, { kind }) => sum + mesh.runOf(kind, nth).count, 0)) / 3;
    assert.ok(triangles <= MOST_TRIANGLES[level], `${triangles} triangles ${level}`);
  }));
});
