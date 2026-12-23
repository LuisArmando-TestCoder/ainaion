/** @central How the flock flies: never stiff, fast when low, its engines' light along the path it flew, off the sun while a whale crosses it, and never beginning a stunt that would bring it near anything. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beginStunt, createShipFlock, createShipTrails, dashing, FLOCK, flyStunt, FORMATION, isOver, nextThrottle, openThrottle, orbitSpeedAt, packShips, placesOf, posesOf, SHAPE_NAMES, SHIP_FLOATS, shipAxes, shipPlaces, shipRings, type Shown, type ShipFlock, staysClear, stepShipFlock, type Stunt, type StuntName, STUNT_NAMES, STUNTS, THROTTLE, throttleAhead, TRAIL_FLOATS, TRAIL_LIGHT, trailSeconds, velocityOf } from '../src/engine/life/index.ts';
import { type Capsule, gapTo } from '../src/engine/math/capsule.ts';
import { add, distanceBetween, dot, length, normalize, rotateAround, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { DAY_SECONDS, sunDirection } from '../src/engine/world/sky.ts';
import { type Whale, whaleAt, WHALES } from '../src/engine/world/space-whale.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';
import { crossesSun, roomOf, WHALE_ROOM } from '../src/engine/world/whale-room.ts';

import { around, fly, HOME, HULL, MOST_PULL, pairs, STEP } from './support/ship-sky.ts';

test('no ship flies straight or at one speed for long: it bends, rolls, surges and drops back, and dashes now and then', () => {
  const bends: number[] = [];
  const speeds: number[] = [];
  const longest = FLOCK.orbitSpeed * 2.5;
  const steadyFor = Array.from({ length: FLOCK.ships }, () => 0);
  let stiffest = 0;
  let dashes = 0;
  fly({ start: 0, seconds: 240 }, ({ flock, before }) => {
    dashes += Number(flock.throttle.isDash && !before.throttle.isDash);
    flock.ships.forEach((ship, index) => {
      const [now, then] = [shipAxes(ship), shipAxes(before.ships[index]!)];
      const angle = (Math.acos(Math.min(1, dot(now.nose, then.nose))) + Math.acos(Math.min(1, dot(now.top, then.top)))) / STEP;
      bends.push(angle);
      speeds.push(length(ship.velocity));
      steadyFor[index] = angle < 0.12 ? steadyFor[index]! + STEP : 0;
      stiffest = Math.max(stiffest, steadyFor[index]!);
    });
  });
  const middle = (values: number[], share: number): number => values.sort((a, b) => a - b)[Math.floor(values.length * share)]!;
  assert.ok(middle(bends, 0.5) > 0.6, `${middle(bends, 0.5).toFixed(2)} radians a second at the median`);
  assert.ok(stiffest < 1.2, `one ship held its angle for ${stiffest.toFixed(1)} s`);
  assert.ok(middle(speeds, 0.9) > 1.8 * middle(speeds, 0.1), `${middle(speeds, 0.1).toFixed(0)} to ${middle(speeds, 0.9).toFixed(0)} m/s`);
  assert.ok(dashes >= 3 && speeds.at(-1)! > longest, `${dashes} dashes, ${speeds.at(-1)!.toFixed(0)} m/s at most`);
});

test('the light of the engines starts at the ship, follows the path it flew and grows with speed', () => {
  const trails = createShipTrails();
  const packed = new Float32Array(FLOCK.ships * TRAIL_FLOATS);
  const paths = Array.from({ length: FLOCK.ships }, (): Vec3[] => []);
  let last: ShipFlock | undefined;
  fly({ start: 0, seconds: 20 }, ({ flock, now }) => {
    trails.record(flock.ships, now.seconds);
    flock.ships.forEach(({ at }, index) => paths[index]!.push(at));
    last = flock;
  });
  trails.pack(last!.ships, packed);
  last!.ships.forEach(({ at }, index) => {
    const sampleAt = (sample: number): Vec3 => [...packed.slice(index * TRAIL_FLOATS + sample * 12, index * TRAIL_FLOATS + sample * 12 + 3)] as unknown as Vec3;
    assert.ok(distanceBetween(sampleAt(0), at) < 1e-3);
    for (let sample = 0; sample < TRAIL_LIGHT.samples; sample++) assert.ok(Math.min(...paths[index]!.map((passed) => distanceBetween(passed, sampleAt(sample)))) < 1.5, 'the trail leaves the path');
  });
  const speeds = [15, 30, 45, 90, 130];
  const seconds = speeds.map(trailSeconds);
  seconds.slice(1).forEach((each, index) => assert.ok(each >= seconds[index]!, 'a faster ship keeps its light for less time'));
  assert.ok(speeds.at(-1)! * seconds.at(-1)! > 10 * speeds[1]! * seconds[1]!, `${speeds.map((speed, index) => (speed * seconds[index]!).toFixed(0)).join(', ')} m`);
});

test('the coming seconds of the throttle are known, the end of a dash included', () => {
  const start = dashing(openThrottle(0), 0);
  let flown = start;
  for (let step = 0; step < 4 / STEP; step++) {
    const now = step * STEP;
    if (now >= flown.until && flown.isDash) flown = nextThrottle(flown, now, () => 0.5);
    flown = { ...flown, speed: throttleAhead(flown, now, STEP) };
  }
  assert.ok(Math.abs(flown.speed.value - throttleAhead(start, 0, 4).value) < 0.05);
  assert.ok(throttleAhead(start, 0, THROTTLE.dashSeconds).value > 2.5);
});

test('low is fast and high is slow, as in an orbit', () => {
  const heights = [FLOCK.lowest, ...FLOCK.overheadHeights, ...FLOCK.awayHeights, FLOCK.highest];
  heights.slice(1).forEach((height, index) => assert.ok(orbitSpeedAt(height) < orbitSpeedAt(heights[index]!)));
  assert.ok(orbitSpeedAt(FLOCK.lowest) > 1.3 * orbitSpeedAt(FLOCK.highest));
});

test('every formation keeps its ships apart for any size of flock', () => {
  for (const shape of SHAPE_NAMES) {
    for (let count = 2; count <= 9; count++) {
      const rings = shipRings(count, { shape, shift: 0, until: 0 });
      const spots = placesOf(shape, count).map((place, ship) => add(place, [rings[ship]!.radius * Math.cos(rings[ship]!.bearing), rings[ship]!.radius * Math.sin(rings[ship]!.bearing), 0]));
      const least = Math.min(...pairs(spots).map(([a, b]) => distanceBetween(a, b)));
      assert.ok(least > FLOCK.neverNearer + 4, `${shape} of ${count}: ${least.toFixed(1)} m`);
    }
  }
});

const UNSWUNG = Array.from({ length: FLOCK.ships }, (): Shown => ({ at }) => at);
const levelFlock = (): ShipFlock => createShipFlock({ seconds: 0, viewer: HOME, closed: [], shunned: [], closingSoon: [] });

function begun(name: StuntName): Stunt {
  const { performers, formation, guide } = levelFlock();
  return beginStunt(name, performers, shipPlaces(performers.length, formation), guide);
}

test('every stunt starts and ends level at the same height, with all ships in step', () => {
  const flights = levelFlock().performers;
  for (const name of STUNT_NAMES) {
    let stunt = begun(name);
    while (!isOver(stunt)) stunt = flyStunt(stunt, STEP);
    posesOf(stunt).forEach((pose, index) => {
      const { at, nose } = pose;
      assert.ok(Math.abs(length(at) - length(flights[index]!.at)) < 0.2, `${name} ends ${(length(at) - length(flights[index]!.at)).toFixed(2)} m off its height`);
      assert.ok(Math.abs(dot(normalize(velocityOf(pose)), normalize(at))) < 0.01 && dot(pose.top, normalize(at)) > 0.999 && dot(nose, nose) > 0.99);
    });
    assert.ok(stunt.flown < STUNTS[name].seconds + 2 * STEP);
  }
});

function flownTo(stunt: Stunt, share: number): Stunt {
  let ahead = stunt;
  while (ahead.flown < STUNTS[stunt.name].seconds * share) ahead = flyStunt(ahead, STEP);
  return ahead;
}

function blockTheWay(stunt: Stunt, share: number): Capsule {
  const { at } = posesOf(flownTo(stunt, share))[0]!;
  return { from: at, to: at, radius: 20 };
}

test('a stunt is not begun when any part of it would come near a room', () => {
  for (const name of STUNT_NAMES) {
    const stunt = begun(name);
    assert.ok(staysClear(stunt, [], FLOCK.neverNearer, UNSWUNG), `${name} in an empty sky`);
    for (const share of [0.3, 0.5, 0.8]) assert.ok(!staysClear(stunt, [blockTheWay(stunt, share)], FLOCK.neverNearer, UNSWUNG), `${name} blocked at ${share}`);
  }
});

test('when a whale moves into the way during a stunt, the flock leaves it smoothly and stays out', () => {
  for (const name of STUNT_NAMES) {
    const start = levelFlock();
    const stunt = begun(name);
    const shown = posesOf(flownTo(stunt, 0.25));
    const wall = [0.9, 0.8, 0.7, 0.6, 0.5].map((share) => blockTheWay(stunt, share)).find((room) => shown.every(({ at }) => gapTo(room, at) > 25))!;
    assert.ok(wall, `${name} has somewhere to be blocked`);
    let flock: ShipFlock = { ...start, stunt };
    let left = Infinity;
    for (let step = 1; step * STEP < 25; step++) {
      const seconds = step * STEP;
      const before = flock;
      flock = stepShipFlock(flock, { seconds, viewer: HOME, closed: seconds > STUNTS[name].seconds * 0.25 ? [wall] : [], shunned: [], closingSoon: [] }, STEP);
      if (!flock.stunt) left = Math.min(left, seconds);
      flock.ships.forEach((ship, index) => {
        assert.ok(gapTo(wall, ship.at) > 0.5 || seconds < STUNTS[name].seconds * 0.25, `${name}: ship ${index} against the whale at ${seconds.toFixed(1)} s`);
        const pull = distanceBetween(ship.velocity, before.ships[index]!.velocity) / STEP;
        assert.ok(pull < MOST_PULL, `${name}: ${pull.toFixed(0)} m/s² at ${seconds.toFixed(2)} s`);
      });
    }
    assert.ok(left < STUNTS[name].seconds * 0.3, `${name} left at ${left}`);
  }
});

const nearSun = (whale: Whale, seconds: number): number => dot(sunDirection(seconds), normalize(whaleAt(whale, seconds).at));

function underTheShadow(whale: Whale, seconds: number): Vec3 {
  const { at } = whaleAt(whale, seconds);
  const sun = sunDirection(seconds);
  const above = dot(at, sun);
  return sub(at, scale(sun, above - Math.sqrt((PLANET.radius + 5) ** 2 - dot(at, at) + above ** 2)));
}

test('the ships leave the sun alone while a whale crosses it', () => {
  const crossings = Array.from({ length: (DAY_SECONDS * 6) / 200 }, (_, index) => index * 200).flatMap((seconds) => WHALES.filter((whale) => nearSun(whale, seconds) > 0.85).map((whale) => ({ whale, seconds })));
  assert.ok(crossings.length >= 4);
  let watched = 0;
  for (const { whale, seconds } of crossings.slice(0, 6)) {
    const viewer = underTheShadow(whale, seconds);
    fly({ start: seconds - 45, seconds: 70, viewer }, ({ flock, now }) => {
      if (!WHALES.some((each) => crossesSun(each, viewer, now.seconds))) return;
      watched += STEP;
      const [line] = now.shunned;
      flock.ships.forEach((ship) => assert.ok(gapTo(line!, ship.at) > HULL - WHALE_ROOM.sunLineMetres, `a ship covers the sun ${(now.seconds - seconds).toFixed(1)} s from the crossing at ${seconds} s`));
    });
  }
  assert.ok(watched > 60, `${watched.toFixed(0)} s of crossing watched`);
});

test('the flock keeps coming back over the viewer, wherever the viewer is, and flies stunts far more rarely than it changes formation', () => {
  let stunts = 0;
  let shifts = 0;
  const [seconds, turns] = [400, [0, 1.3, 2.9]];
  for (const turn of turns) {
    const viewer = rotateAround(HOME, [0, 1, 0], turn);
    let passes = 0;
    let wasNear = false;
    fly({ start: 0, seconds, viewer }, ({ flock, before }) => {
      const isNear = flock.ships.some(({ at }) => dot(normalize(at), normalize(viewer)) > 0.955);
      passes += Number(isNear && !wasNear);
      wasNear = isNear;
      stunts += Number(flock.stunt !== null && before.stunt === null);
      shifts += Number(flock.formation !== before.formation);
    });
    assert.ok(passes >= 3, `${passes} passes in ${seconds} s`);
  }
  assert.ok(stunts >= 1 && shifts >= 4 * stunts, `${stunts} stunts, ${shifts} changes of formation`);
  assert.ok(shifts <= (turns.length * seconds) / FORMATION.heldSeconds[0]);
});

test('when the hour is changed the flock starts again in the clear', () => {
  let flock = createShipFlock(around(0, HOME, WHALES));
  for (let hour = 1; hour <= 48; hour++) {
    const now = around((hour * DAY_SECONDS) / 24, HOME, WHALES);
    flock = stepShipFlock(flock, now, STEP);
    flock.ships.forEach(({ at }) => assert.ok(now.closed.every((room) => gapTo(room, at) > 0), `hour ${hour}`));
  }
});

test('the room around a whale holds its whole body', () => WHALES.forEach((whale) => assert.ok(roomOf(whale) > whale.lengthMetres / 2 + HULL)));

test('a packed ship keeps its shape: nose along its flight, square axes, true size', () => {
  const { ships } = levelFlock();
  const packed = new Float32Array(FLOCK.ships * SHIP_FLOATS);
  assert.equal(packShips(ships, packed), FLOCK.ships);
  ships.forEach((ship, index) => {
    const axis = (column: number): Vec3 => [...packed.slice(index * SHIP_FLOATS + column * 4, index * SHIP_FLOATS + column * 4 + 3)] as unknown as Vec3;
    [0, 1, 2].forEach((column) => assert.ok(Math.abs(length(axis(column)) - FLOCK.scale) < 1e-5));
    assert.ok(Math.abs(dot(axis(0), axis(1))) < 1e-5 && Math.abs(dot(axis(1), axis(2))) < 1e-5);
    assert.ok(dot(normalize(axis(2)), normalize(ship.velocity)) > 0.99999);
  });
});
