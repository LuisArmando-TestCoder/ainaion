/** @central How everything begins, step by step: what wakes the Wendigo, where it rises, where its door lets the being out from either side, and that the player is free at once while the camera follows through and the door closes. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, cross, distanceBetween, dot, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { createMonster, type Monster, stepMonster } from '../src/engine/life/index.ts';
import { doorPair, PACES, throughDoor, WALK_SPEED, type WalkerState } from '../src/engine/physics/index.ts';
import { comingOut, crossingOf, FIRST_HOME, passageThrough, PLANET, PORTAL, sunDirection } from '../src/engine/world/index.ts';
import { askedOf, createArrival, createGaze, type Destination, gateBefore, type Passing, MEETING, meetingSong, paceBefore, risesBefore } from '../src/app/first-meeting.ts';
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

const own = { move: { ahead: 1, aside: 0 }, boards: false, orbit: 0, pitch: 0 } as unknown as Controls;
const passing = (metresOut: number, isDoorGone: boolean): Passing => ({ metresOut, isDoorGone, isFollowing: !isDoorGone });
const out = normalize(tangentPart(sunDirection(0), FIRST_HOME));

test('from both sides of the door, straight, slanted or running, the being comes out before it on the side of the whales and never goes back', () => {
  const there = gateBefore(destination, ground);
  const hereGround: Vec3 = scale(FIRST_HOME, -PLANET.radius);
  const up = normalize(hereGround);
  const facing = normalize(cross(FIRST_HOME, [0, 1, 0]));
  const door = doorPair({ here: { ground: hereGround, facing }, there, openness: 1 });
  for (const side of [1, -1]) {
    for (const slant of [-1.1, -0.5, 0, 0.5, 1.1]) {
      for (const pace of [PACES.walk, PACES.sprint]) {
        const onward = rotateAround(scale(facing, -side), up, slant);
        const [before, after] = [-0.5, 0.5].map((share) => add(hereGround, scale(onward, share * pace * WALK_SPEED * 0.1))) as [Vec3, Vec3];
        const crossing = crossingOf(comingOut('back', door, before), before, after);
        assert.ok(crossing, `side ${side} slant ${slant} did not cross`);
        const passage = passageThrough(crossing.entry, crossing.exit);
        assert.ok(dot(passage.direction(onward), out) > 0.4, `side ${side} slant ${slant} came out with its back to the whales`);
        assert.ok(distanceBetween(passage.point(after), being) < MEETING.beyondDoor + 0.5);
        assert.ok(dot(crossing.exit.normal, out) > 0.99);
      }
    }
  }
});

test('the player is free from the first step: every key works, and the camera turns to the whales only until the player looks around', () => {
  const seen = { heading: turned(0.5), orbit: 0.9, pitch: 0.3 };
  const aim = ({ heading, orbit }: { readonly heading: Vec3; readonly orbit: number }): Vec3 => rotateAround(heading, FIRST_HOME, orbit);
  const arrival = createArrival(destination, out, seen);
  assert.ok(distanceBetween(aim({ heading: arrival.heading, orbit: arrival.looks.orbit }), aim(seen)) < 0.01);
  let shown = arrival.controls({ ...own, ...arrival.looks });
  assert.equal(shown.move, own.move);
  for (let step = 0; step < 60 * MEETING.turnsIn + 1; step++) {
    arrival.step(passing(3, false), STEP);
    const next = arrival.controls({ ...own, orbit: shown.orbit, pitch: shown.pitch });
    assert.ok(Math.abs(next.orbit - shown.orbit) < 0.03);
    shown = next;
  }
  assert.ok(Math.abs(shown.orbit - destination.look.aside) < 1e-9 && Math.abs(shown.pitch + destination.look.up) < 1e-9);
  const free = createArrival(destination, out, seen);
  free.controls({ ...own, ...free.looks });
  const looking = { ...own, orbit: free.looks.orbit + 0.2, pitch: 0.1 };
  assert.equal(free.controls(looking), looking);
  free.step(passing(3, false), 1);
  assert.equal(free.controls(looking), looking, 'the camera was taken back');
});

test('whoever lets go of the keys in the doorway ends the step that was begun, and no more than that', () => {
  const arrival = createArrival(destination, out, { heading: out, orbit: 0, pitch: 0 });
  const [resting, walker] = [{ forward: 0, turn: 0 }, { forward: out } as WalkerState];
  arrival.step(passing(0.1, false), STEP);
  assert.ok(arrival.intent(resting, walker).forward > 0);
  arrival.step(passing(MEETING.clearBeyond + 0.01, false), STEP);
  assert.equal(arrival.intent(resting, walker), resting);
});

test('nobody walks back into the door while it closes, and anybody may walk there once it is gone', () => {
  const arrival = createArrival(destination, out, { heading: out, orbit: 0, pitch: 0 });
  const walking = { forward: 1, turn: 0.3 };
  const facing = (toward: Vec3): WalkerState => ({ forward: toward }) as WalkerState;
  arrival.step(passing(0.7, false), STEP);
  assert.equal(arrival.intent(walking, facing(out)), walking);
  assert.deepEqual([arrival.intent(walking, facing(scale(out, -1))).forward, arrival.intent(walking, facing(scale(out, -1))).turn], [0, 0.3]);
  arrival.step(passing(0.7, true), STEP);
  assert.equal(arrival.intent(walking, facing(scale(out, -1))), walking);
});

test('the camera follows through the door as soon as the body is clear, even of a being that stands still, and the door is gone within two seconds more', () => {
  const arrival = createArrival(destination, out, { heading: out, orbit: 0, pitch: 0 });
  const past = (point: Vec3): number => dot(point, out);
  const head = scale(FIRST_HOME, 1.6);
  const [target, eye] = [add(head, scale(out, 0.7)), add(head, scale(out, -3.5))];
  arrival.step(passing(0.3, false), STEP);
  assert.equal(arrival.isClear(), false);
  assert.ok(distanceBetween(arrival.eyeBefore(target, eye, past), eye) < 1e-9);
  let before = eye;
  for (let step = 0; step <= 60 * MEETING.followsIn; step++) {
    arrival.step(passing(0.7, false), STEP);
    const now = arrival.eyeBefore(target, eye, past);
    assert.ok(distanceBetween(now, before) < 0.2, 'the camera jumped');
    before = now;
  }
  assert.ok(past(before) > PORTAL.thickness);
  let host: Monster = { ...createMonster(being, { ...ground, waterRadius: 0 }, 3), errand: 'close', spent: 0, door: { here: { ground: being, facing: out }, there: { ground: being, facing: out }, openness: 1 } };
  let closing = 0;
  for (; host.door; closing += STEP) host = stepMonster(host, { stranger: being, terrain: { ...ground, waterRadius: 0 }, through: throughDoor, guest: { gate: null, isThrough: true } }, STEP);
  assert.ok(closing > 0.8 && closing < 2, `${closing.toFixed(1)} s`);
  assert.equal(host.errand, 'sink');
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
