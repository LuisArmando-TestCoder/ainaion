/** @central How everything begins, step by step: where the Wendigo rises, how the being is led to its door and through it, where the door lets out from either side, and that the camera follows through, the door closes and the player is free at that moment and is told how to walk and look. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, cross, distanceBetween, dot, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { createMonster, type Monster, risingAt, stepMonster } from '../src/engine/life/index.ts';
import { doorPair, PACES, throughDoor, WALK_SPEED, type WalkerState } from '../src/engine/physics/index.ts';
import { comingOut, crossingOf, FIRST_HOME, inPortal, passageThrough, PLANET, PORTAL, sunDirection } from '../src/engine/world/index.ts';
import { createFirstHints, FIRST_HINTS } from '../src/app/first-hints.ts';
import { createArrival, type Destination, gateBefore, type Passing, MEETING, meetingSong, paceBefore, risesBefore, walksToHost } from '../src/app/first-meeting.ts';
import type { Controls } from '../src/app/input.ts';
import { STILL } from '../src/app/steering.ts';

const STEP = 1 / 60;
const TAU = 2 * Math.PI;
const ground = { under: () => ({ radius: PLANET.radius }), sea: 0 };
const being: Vec3 = scale(FIRST_HOME, PLANET.radius);
const ahead = normalize(tangentPart(sunDirection(0), FIRST_HOME));
const turned = (angle: number): Vec3 => rotateAround(ahead, FIRST_HOME, angle);
const out = normalize(tangentPart(sunDirection(0), FIRST_HOME));
const destination: Destination = { direction: FIRST_HOME, toward: sunDirection(0), look: { aside: 0.22, up: 0.1 }, whalesAt: 100 };

test('the being stands and waits until the Wendigo is there', () => {
  const walker = { position: being, forward: ahead, speed: 0 } as WalkerState;
  assert.deepEqual(walksToHost(walker, { ...createMonster(being, { ...ground, waterRadius: 0 }, 3), errand: 'sink' }), { forward: 0, turn: 0 });
});

test('a new player is told how to walk and how to look, each until it is done, and the rest goes a while later', () => {
  const still = { move: STILL, orbit: 0.4, pitch: 0 };
  const walking = { ...still, move: { ...STILL, ahead: 1 } };
  const hints = createFirstHints();
  for (let second = 0; second < 120; second++) assert.deepEqual(hints.step(still, 1), ['walk', 'look'], 'it left before anything was done');
  assert.deepEqual(hints.step(walking, 1), ['look']);
  assert.deepEqual(hints.step({ ...still, orbit: 0.45 }, 1), ['look'], 'a click counted as looking around');
  assert.deepEqual(hints.step(still, FIRST_HINTS.lingersFor), []);
  const other = createFirstHints();
  other.step(still, 1);
  assert.deepEqual(other.step({ ...still, orbit: 0.7 }, 1), ['walk']);
  assert.deepEqual(other.step({ ...walking, orbit: 0.7 }, 1), []);
});

test('wherever the camera looks and wherever the being faces, it is led to the door from its own side and through its middle, without any key', () => {
  const terrain = { ...ground, waterRadius: 0 };
  const there = gateBefore(destination, ground);
  for (let bearing = 0; bearing < TAU; bearing += TAU / 12) {
    const toward = turned(bearing);
    let walker = { position: being, forward: ahead, speed: 0 } as WalkerState;
    let host = risingAt(createMonster(being, terrain, 3), risesBefore(being, toward, ground), being);
    let crossing: ReturnType<typeof crossingOf> = null;
    let seconds = 0;
    for (; !crossing && seconds < 40; seconds += STEP) {
      host = stepMonster(host, { stranger: walker.position, terrain, through: throughDoor, guest: { gate: there, isThrough: false } }, STEP);
      const { forward, turn } = walksToHost(walker, host);
      const up = normalize(walker.position);
      const heading = normalize(tangentPart(rotateAround(walker.forward, up, -turn * STEP), up));
      const position = scale(normalize(add(walker.position, scale(heading, forward * WALK_SPEED * STEP))), PLANET.radius);
      const pair = host.door && doorPair(host.door);
      if (pair) assert.ok(distanceBetween(walker.position, host.at) > distanceBetween(pair.near.origin, host.at) - 1 || crossing, 'it went round the door');
      crossing = pair && crossingOf(comingOut('back', pair, walker.position), walker.position, position);
      if (crossing) assert.ok(Math.abs(inPortal(crossing.entry, position)[0]) < 0.3, 'it went through beside the middle');
      walker = { ...walker, position, forward: heading };
    }
    assert.ok(crossing && seconds < 25, `from ${bearing.toFixed(1)} after ${seconds.toFixed(1)} s`);
    assert.ok(dot(crossing.exit.normal, out) > 0.99);
  }
});

test('it rises in front of the being, clear of its back', () => {
  const place = risesBefore(being, ahead, ground);
  const toward = normalize(tangentPart(sub(place, being), FIRST_HOME));
  assert.ok(Math.abs(distanceBetween(place, being) - MEETING.risesAt) < 0.1);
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

test('from the door on the keys wait until it is gone, while the camera turns to the whales only until the player looks around', () => {
  const seen = { heading: turned(0.5), orbit: 0.9, pitch: 0.3 };
  const aim = ({ heading, orbit }: { readonly heading: Vec3; readonly orbit: number }): Vec3 => rotateAround(heading, FIRST_HOME, orbit);
  const arrival = createArrival(destination, out, seen);
  assert.ok(distanceBetween(aim({ heading: arrival.heading, orbit: arrival.looks.orbit }), aim(seen)) < 0.01);
  let shown = arrival.controls({ ...own, ...arrival.looks });
  assert.equal(shown.move, STILL);
  for (let step = 0; step < 60 * MEETING.turnsIn + 1; step++) {
    arrival.step(passing(3, false), STEP);
    const next = arrival.controls({ ...own, orbit: shown.orbit, pitch: shown.pitch });
    assert.ok(Math.abs(next.orbit - shown.orbit) < 0.03);
    shown = next;
  }
  assert.ok(Math.abs(shown.orbit - destination.look.aside) < 1e-9 && Math.abs(shown.pitch + destination.look.up) < 1e-9);
  const looked = createArrival(destination, out, seen);
  looked.controls({ ...own, ...looked.looks });
  const looking = { ...own, orbit: looked.looks.orbit + 0.2, pitch: 0.1 };
  looked.step(passing(3, false), 1);
  const { move, orbit, pitch } = looked.controls(looking);
  assert.deepEqual([move, orbit, pitch], [STILL, looking.orbit, looking.pitch], 'the camera was taken back');
  looked.step(passing(3, true), STEP);
  assert.equal(looked.controls(looking), looking);
});

test('the being walks on out of the door on its own, stops before the whales, and obeys the keys the moment the door is gone', () => {
  const arrival = createArrival(destination, out, { heading: out, orbit: 0, pitch: 0 });
  const back = { forward: 1, turn: 0.3 };
  const walker = { position: being, forward: out } as WalkerState;
  arrival.step(passing(0.1, false), STEP);
  assert.equal(arrival.intent(back, walker).forward, MEETING.walksAt);
  arrival.step(passing(MEETING.stopsAt + 0.01, false), STEP);
  assert.equal(arrival.intent(back, walker).forward, 0);
  arrival.step(passing(MEETING.stopsAt + 0.01, true), STEP);
  assert.equal(arrival.intent(back, walker), back);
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

test('the room keeps its own quiet song until the Wendigo rises, whose song grows darker as it comes close and never loud', () => {
  const host = createMonster(being, { ...ground, waterRadius: 0 }, 3);
  assert.equal(meetingSong({ ...host, errand: 'sink' }, being).song, 'white-room');
  const songs = [MEETING.risesAt, 12, 9].map((metres) => meetingSong({ ...host, errand: 'approach', at: scale(normalize(sub(being, scale(ahead, -metres))), PLANET.radius) }, being));
  assert.ok(songs.every(({ song, power }) => song === 'wendigo' && power > 0 && power <= MEETING.brass));
  assert.ok(songs[0]!.dread < 0.01 && songs[1]!.dread > songs[0]!.dread && songs[2]!.dread > 0.99);
});
