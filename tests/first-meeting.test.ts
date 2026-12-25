/** @central How everything begins, step by step: what wakes the Wendigo, where it rises, where its door lets the being out, and how the being and the camera are led to the whales without a jump. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cross, distanceBetween, dot, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { createMonster } from '../src/engine/life/index.ts';
import { createSimulation, throughDoor } from '../src/engine/physics/index.ts';
import { FIRST_HOME, PLANET, sunDirection } from '../src/engine/world/index.ts';
import { askedOf, createArrival, createGaze, type Destination, gateBefore, MEETING, meetingSong, paceBefore, risesBefore } from '../src/app/first-meeting.ts';
import type { Controls } from '../src/app/input.ts';

const STEP = 1 / 60;
const ground = { under: () => ({ radius: PLANET.radius }), sea: 0 };
const being: Vec3 = scale(FIRST_HOME, PLANET.radius);
const ahead = normalize(tangentPart(sunDirection(0), FIRST_HOME));
const turned = (angle: number): Vec3 => rotateAround(ahead, FIRST_HOME, angle);
const destination: Destination = { direction: FIRST_HOME, toward: sunDirection(0), look: { aside: 0.22, up: 0.1 }, whalesAt: 100 };

test('nothing wakes the Wendigo until the player has looked around and then rested for half a second', () => {
  const gaze = createGaze();
  const look = (angleAt: (step: number) => number, seconds: number): void => {
    for (let step = 0; step < seconds * 60; step++) gaze.step(turned(angleAt(step)), being, STEP);
  };
  look(() => 0, 5);
  assert.equal(gaze.hasBegun(), false);
  assert.equal(gaze.restsOn(), null);
  look((step) => step * 0.02, 1);
  assert.equal(gaze.hasBegun(), true);
  assert.equal(gaze.restsOn(), null);
  look(() => 1.2, MEETING.restsFor - 0.1);
  assert.equal(gaze.restsOn(), null);
  look(() => 1.2, 0.2);
  assert.ok(distanceBetween(gaze.restsOn()!, turned(1.2)) < MEETING.staysWithin);
});

test('a player who only walks wakes it too', () => {
  const gaze = createGaze();
  for (let step = 0; step < 240; step++) gaze.step(ahead, sub(being, scale(ahead, -step * STEP)), STEP);
  assert.ok(gaze.restsOn());
});

test('it rises twenty metres in front of the being, clear of its back', () => {
  const place = risesBefore(being, ahead, ground);
  const toward = normalize(tangentPart(sub(place, being), FIRST_HOME));
  assert.ok(Math.abs(distanceBetween(place, being) - 20) < 0.1);
  assert.ok(Math.abs(Math.acos(dot(toward, ahead)) - MEETING.risesAside) < 0.01);
});

test('whoever walks through the door from the side of the player comes out facing the whales, before the mark', () => {
  const there = gateBefore(destination, ground);
  const hereGround: Vec3 = scale(FIRST_HOME, -PLANET.radius);
  const walks = normalize(cross(FIRST_HOME, [0, 1, 0]));
  const passage = throughDoor({ here: { ground: hereGround, facing: walks }, there, openness: 1 });
  assert.ok(dot(passage.direction(walks), ahead) > 0.99);
  const cameOut = passage.point(hereGround);
  assert.ok(Math.abs(distanceBetween(cameOut, being) - MEETING.beyondDoor) < 0.1);
  assert.ok(dot(sub(being, cameOut), ahead) > 0);
});

test('the world runs until just before the whales and then waits for the being', () => {
  let now = 0;
  for (let step = 0; step < 60 * 90; step++) now += STEP * paceBefore(20, now);
  assert.ok(now > 19.5 && now < 21.5, `${now.toFixed(1)} s`);
  assert.equal(paceBefore(null, 1e6), 1);
});

test('the being is led to its mark and the camera to the whales without a jump, and no key does anything until they have passed', () => {
  const start = sub(being, scale(ahead, MEETING.beyondDoor));
  const walker = createSimulation(ground, normalize(start), turned(0.3));
  const seen = { heading: turned(0.5), orbit: 0.9, pitch: 0.3 };
  const arrival = createArrival(destination, ground, seen);
  const own = { move: { ahead: -1, aside: 1, sprinting: true, jumping: true }, boards: true, isUsing: true, fires: true, portal: true, orbit: 3, pitch: 1 } as unknown as Controls;
  const aim = ({ heading, orbit }: { readonly heading: Vec3; readonly orbit: number }): Vec3 => rotateAround(heading, FIRST_HOME, orbit);
  const first = arrival.controls(own);
  assert.ok(distanceBetween(aim({ heading: arrival.heading, orbit: first.orbit }), aim(seen)) < 0.01);
  assert.ok(Math.abs(first.pitch - seen.pitch) < 1e-9);
  let before = first;
  let overAt = 0;
  for (let now = 88; now < 120 && overAt === 0; now += STEP) {
    walker.step(arrival.intent(walker.walker()), STEP);
    arrival.step(walker.walker(), STEP);
    const controls = arrival.controls(own);
    assert.ok(Math.abs(controls.orbit - before.orbit) < 0.03);
    assert.ok(controls.move.ahead === 0 && !controls.boards && !controls.isUsing && !controls.fires && !controls.portal);
    before = controls;
    if (arrival.isOver(now)) overAt = now;
  }
  assert.ok(Math.abs(overAt - 100 - MEETING.staysAfterWhales) < 0.1, `over at ${overAt.toFixed(1)} s`);
  assert.ok(distanceBetween(walker.walker().position, being) < 0.6);
  assert.ok(Math.abs(before.orbit - destination.look.aside) < 1e-9 && Math.abs(before.pitch + destination.look.up) < 1e-9);
});

test('the player is asked to look around, and to go through the door only when nothing happens at it', () => {
  const [fresh, begun] = [{ hasBegun: () => false }, { hasBegun: () => true }];
  assert.equal(askedOf(false, fresh, { errand: 'sink', spent: 0 }), 'nothing');
  assert.equal(askedOf(true, fresh, { errand: 'sink', spent: 0 }), 'look');
  assert.equal(askedOf(true, begun, { errand: 'rise', spent: 1 }), 'nothing');
  assert.equal(askedOf(true, begun, { errand: 'host', spent: 1 }), 'nothing');
  assert.equal(askedOf(true, begun, { errand: 'host', spent: MEETING.remindsAfter + 1 }), 'enter');
});

test('the room keeps its own quiet song until the Wendigo rises, whose song grows darker as it comes close and never loud', () => {
  const host = createMonster(being, { ...ground, waterRadius: 0 }, 3);
  assert.equal(meetingSong({ ...host, errand: 'sink' }, being).song, 'white-room');
  const songs = [20, 15, 9].map((metres) => meetingSong({ ...host, errand: 'approach', at: scale(normalize(sub(being, scale(ahead, -metres))), PLANET.radius) }, being));
  assert.ok(songs.every(({ song, power }) => song === 'wendigo' && power > 0 && power <= MEETING.brass));
  assert.ok(songs[0]!.dread < 0.01 && songs[1]!.dread > songs[0]!.dread && songs[2]!.dread > 0.99);
});
