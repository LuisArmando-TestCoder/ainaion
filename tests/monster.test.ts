/** @central The Wendigo keeps its errands in order and unhurried: it rises from brea, walks, leaves through a door to the other side of the planet, sinks and rises again. Coming close makes it open a door in front of itself. Its clips melt together without a jump, its planted feet stay put, it passes through whole, and its brea dries up. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { add, cross, distanceBetween, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/vec3.ts';
import { MOST_BLOTS } from '../src/engine/gpu/brea-pass.ts';
import { WENDIGO_BONES } from '../src/engine/gpu/shaders/wendigo.wgsl.ts';
import { type Blot, BREA } from '../src/engine/life/brea.ts';
import { createMonster, MONSTER, risingAt, riseShare, stepMonster, turnedToward, type DoorSpot, type Errand, type Monster } from '../src/engine/life/monster.ts';
import { createWendigoBody } from '../src/engine/life/wendigo-body.ts';
import { parseWendigo, placedBones, poseAt } from '../src/engine/life/wendigo-rig.ts';
import { createWendigo } from '../src/engine/physics/wendigo.ts';
import { bodiesShown, doorAt, doorPair, throughDoor } from '../src/engine/physics/monster-door.ts';
import { planetGround } from '../src/engine/physics/simulation.ts';
import { PACES, WALK_SPEED } from '../src/engine/physics/walker.ts';
import { archesNear, gardenDoors, gardenPairNear, nearestPair } from '../src/engine/world/garden-portals.ts';
import { buildPlanet, groundUnder } from '../src/engine/world/planet.ts';
import { crossingOf } from '../src/engine/world/portal-crossing.ts';
import { PORTAL, standsBetween } from '../src/engine/world/portal.ts';
import { FIRST_HOME } from '../src/engine/world/sky.ts';
import { PLANET, TERRAIN, WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const planet = buildPlanet(WORLD_SEED);
const terrain = { under: planetGround(planet).under, waterRadius: PLANET.radius + TERRAIN.seaLevel };
const stranger: Vec3 = scale(FIRST_HOME, groundUnder(planet, FIRST_HOME).radius);
const world = { stranger, terrain, through: throughDoor };

const asset = parseWendigo(new Uint8Array(readFileSync('assets/wendigo.bin')));
const life: Monster[] = [createMonster(stranger, terrain, 3)];
for (let step = 0; step < 60 * 420; step++) life.push(stepMonster(life[life.length - 1]!, world, STEP));
const orderOf = (moments: readonly Monster[]): Errand[] => moments.map(({ errand }) => errand).filter((errand, index, all) => errand !== all[index - 1]);

test('it wakes, rises, roams, regards the character, opens a door, enters, leaves, closes it, walks on and sinks, over and over', () => {
  const order = orderOf(life);
  const round: Errand[] = ['rise', 'roam', 'regard', 'summon', 'enter', 'leave', 'close', 'roam', 'sink'];
  assert.deepEqual(order.slice(0, 1 + round.length), ['sink', ...round]);
  assert.ok(order.lastIndexOf('close') > order.indexOf('close'), `it only crossed once: ${order.join(' ')}`);
});

test('it takes its time: every errand lasts seconds and nothing about it jumps outside a door', () => {
  life.forEach((after, index) => {
    const before = life[index - 1];
    if (!before) return;
    const isMovedUnseen = (before.errand === 'enter' && after.errand === 'leave') || (before.errand === 'sink' && after.errand === 'rise');
    if (!isMovedUnseen) assert.ok(distanceBetween(before.at, after.at) < 0.05 && dot(before.heading, after.heading) > 0.999, `jumped in ${after.errand}`);
    if (before.door && after.door) assert.ok(Math.abs(before.door.openness - after.door.openness) < 0.01);
    if (before.errand !== after.errand) assert.ok(before.spent > 2, `${before.errand} lasted ${before.spent.toFixed(1)} s`);
    if (before.errand === 'sink' && after.errand === 'rise') assert.equal(riseShare(before), 0, 'it vanished before it had sunk');
  });
});

test('coming close makes it open a door in front of itself and leave', () => {
  const roaming = life.find(({ errand, spent }) => errand === 'roam' && spent > 3)!;
  const close = add(roaming.at, scale(roaming.heading, -(MONSTER.startlesWithin - 1)));
  const moments: Monster[] = [roaming];
  for (let step = 0; step < 60 * 30; step++) moments.push(stepMonster(moments[moments.length - 1]!, { ...world, stranger: close }, STEP));
  assert.deepEqual(orderOf(moments).slice(0, 4), ['roam', 'summon', 'enter', 'leave']);
  const { door } = moments.find(({ errand }) => errand === 'summon')!;
  assert.ok(dot(normalize(add(door!.here.ground, scale(roaming.at, -1))), roaming.heading) > 0, 'the door opened behind it');
});

test('the door leads to the other side of the planet, on dry ground, and is shut before it vanishes', () => {
  const opened = life.filter((after, index) => after.door && !life[index - 1]?.door);
  assert.ok(opened.length >= 2);
  opened.forEach(({ door }) => assert.ok(dot(normalize(door!.here.ground), normalize(door!.there.ground)) < -0.5));
  life.forEach((after, index) => {
    const before = life[index - 1];
    if (before?.door && !after.door) assert.ok(before.door.openness < 0.01);
    if (after.errand !== 'sink') assert.ok(length(after.at) > terrain.waterRadius - 0.2, 'it walked into the sea');
  });
});

test('its walks close on themselves: the last moment of a cycle runs into the first', () => {
  assert.equal(asset.skeleton.names.length, WENDIGO_BONES);
  for (const motion of [asset.motions.sad, asset.motions.sneaky]) {
    const places = Array.from({ length: 200 }, (_, index) => placedBones(asset.skeleton, poseAt(motion, index / 200)).places);
    const moves = places.map((now, index) => Math.max(...now.map((place, bone) => distanceBetween(place, places[(index + 199) % 200]![bone]!))));
    const typical = [...moves].sort((a, b) => a - b)[180]!;
    assert.ok(Math.max(...moves) < typical * 3, `a jump of ${Math.max(...moves).toFixed(3)} m against ${typical.toFixed(3)}`);
  }
});

test('its body never jumps, a planted foot stays where it landed, and it fits its door', () => {
  const body = createWendigoBody(asset, life[0]!);
  let toes = body.toes();
  let head = body.head();
  let soles = body.soles();
  const held = [...soles];
  life.slice(1).forEach((now, index) => {
    const before = life[index]!;
    body.step(before, now, terrain, throughDoor, STEP);
    const [toesBefore, headBefore] = [toes, head];
    [toes, head] = [body.toes(), body.head()];
    const solesBefore = soles;
    soles = body.soles();
    soles.forEach((sole, side) => {
      if (!sole.isPlanted || !solesBefore[side]!.isPlanted || riseShare(now) < 1 || before.errand !== now.errand) held[side] = sole;
      const slid = length(tangentPart(sub(held[side]!.toe, sole.toe), normalize(sole.toe)));
      assert.ok(slid < 0.045, `a planted foot slid ${slid.toFixed(3)} m in ${now.errand}`);
    });
    if (riseShare(now) < 1 || before.errand !== now.errand) return;
    const moves = toes.map((toe, side) => distanceBetween(toe, toesBefore[side]!));
    assert.ok(distanceBetween(head, headBefore) < 0.06, `its head jumped ${distanceBetween(head, headBefore).toFixed(3)} m in ${now.errand}`);
    assert.ok(Math.max(...moves) < 0.11, `a foot jumped ${Math.max(...moves).toFixed(3)} m in ${now.errand}`);
    assert.ok(Math.min(...moves) < 0.035, `both feet slid ${Math.min(...moves).toFixed(3)} m in ${now.errand}`);
    if (now.door && distanceBetween(now.at, now.door.here.ground) < 0.6 && index % 10 === 0) {
      const capsules = body.capsules();
      const tallest = Math.max(...capsules.flatMap(({ from, to }) => [length(from), length(to)])) - length(now.at);
      assert.ok(tallest < PORTAL.height - PORTAL.sunk, `${tallest.toFixed(2)} m tall`);
      assert.equal(bodiesShown(now, body.seat(), capsules).length, 2, `${now.errand} shows one body`);
    }
  });
});

test('its brea spreads and dries: a trail follows it, nothing outlives its time, and the drawing has room for all of it', () => {
  const wendigo = createWendigo(asset, life[0]!, planetGround(planet));
  let most = 0;
  let last: readonly Blot[] = [];
  const pools: number[] = [];
  life.slice(1, 60 * 150).forEach((now) => {
    wendigo.step(now, STEP);
    last = wendigo.blots();
    most = Math.max(most, last.length);
    last.forEach(({ wet, smoke }) => assert.ok(wet >= 0 && wet <= 1 && smoke >= 0 && smoke <= 1));
    if (now.errand === 'rise') pools.push(last[0]?.fromRadius ?? 0);
  });
  assert.ok(most > 20 && most <= MOST_BLOTS, `${most} blots`);
  assert.ok(pools.every((radius, index) => index === 0 || radius >= pools[index - 1]!) && pools[pools.length - 1]! > BREA.wellRadius * 0.95);
});

test('its door is the portal in play when it is the nearest one, and lets nobody through until it is open', () => {
  const monster = life.find(({ door }) => door && door.openness > 0.3 && door.openness < 0.9)!;
  const pair = doorPair(monster.door!);
  const doors = gardenDoors(WORLD_SEED);
  const here = pair.near.origin;
  assert.equal(nearestPair(here, [gardenPairNear(doors, here), pair]), pair);
  assert.equal(archesNear(doors, here, pair)[0], pair.near);
  const { ground, facing } = monster.door!.here;
  const beside = (metres: number): Vec3 => [ground[0] + facing[0] * metres, ground[1] + facing[1] * metres, ground[2] + facing[2] * metres];
  assert.equal(crossingOf(pair, beside(0.2), beside(-0.2)), null);
  assert.ok(crossingOf(doorPair({ ...monster.door!, openness: 1 }), beside(0.2), beside(-0.2)));
});

test('it turns by stepping: planted feet neither slide nor swivel, the hips wait for the feet, and the head leads them', () => {
  const rest = life.find(({ errand, spent, speed }) => errand === 'regard' && spent > 0 && speed === 0)!;
  const up = normalize(rest.at);
  const yawBetween = (from: Vec3, to: Vec3): number => Math.atan2(dot(cross(from, to), up), dot(from, to));
  const flat = (from: Vec3, to: Vec3): Vec3 => normalize(tangentPart(sub(to, from), up));
  for (const degrees of [80, -80, 170]) {
    const goal = rotateAround(rest.heading, up, (degrees * Math.PI) / 180);
    const body = createWendigoBody(asset, rest);
    for (let step = 0; step < 240; step++) body.step(rest, rest, terrain, throughDoor, STEP);
    let now = rest;
    let landings = 0;
    let soles = body.soles();
    const landed = soles.map((sole) => sole);
    const started = body.seat().ahead;
    let hipsAtFirstLanding = Infinity;
    for (let step = 0; step < 60 * 14; step++) {
      const next = { ...now, heading: turnedToward(now.heading, goal, up, MONSTER.turnRate * STEP), gaze: add(rest.at, scale(goal, 6)) };
      const fallen = body.step(now, next, terrain, throughDoor, STEP);
      now = next;
      landings += fallen.length;
      if (fallen.length > 0) hipsAtFirstLanding = Math.min(hipsAtFirstLanding, Math.abs(yawBetween(started, body.seat().ahead)));
      const before = soles;
      soles = body.soles();
      soles.forEach((sole, side) => {
        if (!before[side]!.isPlanted || !sole.isPlanted) landed[side] = sole;
        const [held, swivelled] = [landed[side]!, yawBetween(flat(landed[side]!.ankle, landed[side]!.toe), flat(sole.ankle, sole.toe))];
        const slid = length(tangentPart(sub(held.toe, sole.toe), up));
        assert.ok(slid < 0.015, `a planted toe slid ${slid.toFixed(3)} m`);
        assert.ok(Math.abs(swivelled) < 0.14, `a planted foot swivelled ${((swivelled * 180) / Math.PI).toFixed(1)} degrees`);
        assert.ok(Math.abs(yawBetween(flat(sole.ankle, sole.toe), body.seat().ahead)) < 1.35, 'its legs wound up');
      });
    }
    assert.ok(landings >= 2 * Math.round(Math.abs(degrees) / 60) && landings <= 14, `${landings} steps for ${degrees} degrees`);
    assert.ok(hipsAtFirstLanding < 0.3, 'its hips turned before its feet');
    assert.ok(dot(body.seat().ahead, goal) > 0.99, `it stopped ${((Math.acos(dot(body.seat().ahead, goal)) * 180) / Math.PI).toFixed(0)} degrees short`);
  }
});

const GATE = { ground: scale(FIRST_HOME, -PLANET.radius), facing: normalize(cross(FIRST_HOME, [0, 1, 0])) };
const plain = { under: () => ({ radius: PLANET.radius }), waterRadius: 0 };
const guestAt: Vec3 = scale(FIRST_HOME, PLANET.radius);

function hosting(gateFrom: number, isThroughFrom: number, seconds: number): Monster[] {
  const at = scale(normalize(add(guestAt, scale(GATE.facing, 20))), PLANET.radius);
  const moments = [risingAt(createMonster(guestAt, plain, 3), at, guestAt)];
  for (let step = 0; step < 60 * seconds; step++) {
    const guest = { gate: step * STEP >= gateFrom ? GATE : null, isThrough: step * STEP >= isThroughFrom };
    moments.push(stepMonster(moments[moments.length - 1]!, { stranger: guestAt, terrain: plain, through: throughDoor, guest }, STEP));
  }
  return moments;
}

test('as a host it rises, comes close, opens the door it was given, stays on its own side, and closes it for good', () => {
  const moments = hosting(0, 60, 150);
  assert.deepEqual(orderOf(moments), ['rise', 'approach', 'summon', 'host', 'close', 'sink']);
  const opened = moments.find(({ door }) => door)!;
  const away = distanceBetween(opened.at, guestAt);
  assert.ok(away > MONSTER.startlesWithin - 0.1 && away <= MONSTER.startlesWithin, `${away.toFixed(2)} m away`);
  assert.deepEqual(opened.door!.there, GATE);
  moments.filter(({ door }) => door).forEach(({ at, door }) => {
    assert.ok(dot(add(at, scale(door!.here.ground, -1)), door!.here.facing) > 1, 'it went into its own door');
    assert.ok(distanceBetween(door!.here.ground, guestAt) > 2, 'the door opened on the guest');
  });
  const shutAt = moments.findIndex(({ errand }) => errand === 'sink');
  assert.ok(moments[shutAt - 1]!.door!.openness < 0.02);
  assert.ok(moments.slice(shutAt).every(({ door }) => door === null), 'the door came back');
});

test('as a host it waits beside its guest until there is a world to open', () => {
  const moments = hosting(45, Infinity, 60);
  const waiting = moments[60 * 44]!;
  assert.equal(waiting.errand, 'approach');
  assert.ok(waiting.speed === 0 && waiting.door === null);
  assert.equal(moments[60 * 46]!.errand, 'summon');
});

function ledOut(seed: number, crossesAt = 45): { readonly stranger: Vec3; readonly moments: readonly Monster[] } {
  const leadsBy = scale(normalize(add(guestAt, scale(GATE.facing, 13))), PLANET.radius);
  const between = scale(normalize(add(guestAt, scale(GATE.facing, 8))), PLANET.radius);
  const stranger = scale(normalize(add(GATE.ground, scale(GATE.facing, 3))), PLANET.radius);
  const moments = [risingAt(createMonster(guestAt, plain, seed), between, guestAt)];
  let isLeading = true;
  for (let step = 0; step < 60 * 140; step++) {
    const isThrough = step * STEP >= crossesAt;
    const now = moments[moments.length - 1]!;
    isLeading &&= now.errand !== 'roam';
    moments.push(stepMonster(now, { stranger: isThrough ? stranger : guestAt, terrain: plain, through: throughDoor, guest: isLeading ? { gate: GATE, isThrough, leadsBy } : undefined }, STEP));
  }
  return { stranger, moments };
}

test('as a guide it opens the door beyond itself, goes through first, keeps it open until its guest has crossed, and then walks on', () => {
  const floor = { under: () => ({ radius: PLANET.radius * 3 }), waterRadius: 0, holds: (point: Vec3) => length(point) > PLANET.radius * 2 };
  const visitor: Vec3 = scale(FIRST_HOME, PLANET.radius * 3);
  const between = scale(normalize(add(visitor, scale(GATE.facing, 8))), PLANET.radius * 3);
  const leadsBy = scale(normalize(add(visitor, scale(GATE.facing, 13))), PLANET.radius * 3);
  const crossesAt = 60;
  const moments = [risingAt(createMonster(guestAt, plain, 3), between, visitor)];
  for (let step = 0; step < 60 * 90; step++) {
    const isThrough = step * STEP >= crossesAt;
    moments.push(stepMonster(moments[moments.length - 1]!, { stranger: isThrough ? GATE.ground : visitor, terrain: plain, halls: floor, through: throughDoor, guest: { gate: GATE, isThrough, leadsBy } }, STEP));
  }
  assert.deepEqual(orderOf(moments).slice(0, 6), ['rise', 'summon', 'enter', 'leave', 'close', 'roam']);
  const { door } = moments.find((moment) => moment.errand === 'summon')!;
  assert.ok(distanceBetween(door!.here.ground, leadsBy) < 0.05, 'the door opened off the way');
  assert.ok(dot(door!.here.facing, sub(visitor, door!.here.ground)) > 0, 'the door turned its back on the guest');
  const crossedAt = moments.findIndex(({ errand }) => errand === 'leave');
  moments.forEach(({ at, errand }, index) => assert.ok(Math.abs(length(at) - PLANET.radius * (index < crossedAt ? 3 : 1)) < 1e-6, `${errand} at ${length(at).toFixed(1)} m`));
  assert.equal(moments[60 * (crossesAt - 1)]!.door!.openness, 1);
  assert.equal(moments[60 * (crossesAt + 2)]!.door!.openness, 1, 'it closed on whoever follows the guest');
  const shutAt = moments.findIndex(({ door }, index) => index > 60 * crossesAt && door === null) / 60 - crossesAt;
  assert.ok(shutAt > 5 && shutAt < 11, `it closed after ${shutAt.toFixed(1)} s`);
});

test('once it has led its guest out it stands aside, walks away before it opens another door, and never opens one between the camera and the being', () => {
  const { stranger, moments } = ledOut(3);
  const waits = moments.find(({ errand }) => errand === 'close')!;
  const ahead = add(GATE.ground, scale(GATE.facing, MONSTER.leavesMetres));
  assert.ok(distanceBetween(waits.at, ahead) > 3.5, 'it stands in the way of the view');
  const walked = moments.findIndex(({ errand }) => errand === 'roam');
  moments.slice(walked, walked + 60 * 30).forEach(({ door }) => assert.equal(door, null, 'it opened a door right beside its guest'));
  assert.ok(Math.max(...moments.slice(walked).map(({ at }) => distanceBetween(at, stranger))) > MONSTER.keepsAway, 'it never walked away');
});

test('a guest who goes through the opening door first is followed by its guide, and the door closes behind both', () => {
  const { moments } = ledOut(3, 17);
  const crossedFirst = moments[17 * 60]!;
  assert.ok(crossedFirst.door && crossedFirst.door.openness > 0.5 && crossedFirst.door.openness < 1, `${crossedFirst.errand} ${crossedFirst.door?.openness}`);
  assert.deepEqual(orderOf(moments).slice(0, 6), ['rise', 'summon', 'enter', 'leave', 'close', 'roam']);
});

test('whoever walks or jogs at its door from the moment the light shows gets through in one go, and nobody who stands and waits hurries it', () => {
  const door = { here: GATE, there: { ground: scale(GATE.ground, -1), facing: GATE.facing }, openness: 0 };
  const opening = (stranger: Vec3): Monster => {
    let now: Monster = { ...createMonster(guestAt, plain, 3), at: scale(normalize(add(GATE.ground, scale(GATE.facing, 5))), PLANET.radius), errand: 'summon', spent: 0, door };
    while (now.door!.openness === 0) now = stepMonster(now, { stranger, terrain: plain, through: throughDoor }, STEP);
    return now;
  };
  const standsAt = (metres: number): Vec3 => add(GATE.ground, scale(GATE.facing, metres));
  for (const pace of [PACES.walk, PACES.jog]) {
    for (const from of [MONSTER.doorBeforeGuest, 5, 9]) {
      let metres = from;
      let now = opening(standsAt(metres));
      let crossed = false;
      while (metres > -0.5 && !crossed) {
        const next = metres - pace * WALK_SPEED * STEP;
        now = stepMonster(now, { stranger: standsAt(next), terrain: plain, through: throughDoor }, STEP);
        crossed = crossingOf(doorPair(now.door!), standsAt(metres), standsAt(next)) !== null;
        metres = next;
      }
      assert.ok(crossed, `it was walked past from ${from} m at pace ${pace}`);
    }
  }
  const waited = Array.from({ length: 60 }).reduce<Monster>((now) => stepMonster(now, { stranger: standsAt(MONSTER.doorBeforeGuest), terrain: plain, through: throughDoor }, STEP), opening(standsAt(MONSTER.doorBeforeGuest)));
  assert.ok(waited.door!.openness < 0.2);
});

test('a host whose guest leaves while its door still opens closes it without a pause', () => {
  let host: Monster = { ...risingAt(createMonster(guestAt, plain, 3), scale(normalize(add(guestAt, scale(GATE.facing, 6))), PLANET.radius), guestAt), errand: 'summon', spent: 0, door: { here: GATE, there: GATE, openness: 0 } };
  const errands: string[] = [];
  for (let step = 0; step < 60 * 20; step++) {
    const isThrough = (host.door?.openness ?? 1) > 0.7;
    host = stepMonster(host, { stranger: guestAt, terrain: plain, through: throughDoor, guest: { gate: GATE, isThrough } }, STEP);
    if (errands[errands.length - 1] !== host.errand) errands.push(host.errand);
  }
  assert.deepEqual(errands, ['summon', 'host', 'close', 'sink']);
});

test('wherever the camera is, no door of its own rises between it and the being, nor right beside the being', () => {
  let opened = 0;
  for (let bearing = 0; bearing < 12; bearing++) {
    const eye = add(add(guestAt, scale(normalize(guestAt), 2.5)), scale(rotateAround(GATE.facing, normalize(guestAt), (bearing * Math.PI) / 6), 9));
    const hides = (spot: DoorSpot): boolean => standsBetween(doorAt(spot), eye, guestAt);
    for (const metres of [0.8, 3, 6]) {
      const start = { ...createMonster(guestAt, plain, bearing), errand: 'regard' as const, spent: 0, at: scale(normalize(add(guestAt, scale(GATE.facing, metres))), PLANET.radius) };
      const { door } = stepMonster(start, { stranger: guestAt, terrain: plain, hides, through: throughDoor }, STEP);
      if (!door) continue;
      opened++;
      assert.ok(!hides(door.here), `a door ${metres} m away hid the being from bearing ${bearing}`);
      assert.ok(distanceBetween(door.here.ground, guestAt) > MONSTER.doorFromStranger);
    }
  }
  assert.ok(opened > 12, `only ${opened} doors opened`);
});

test('as a guide it never opens the door on its guest: it waits until there is room', () => {
  const at = scale(normalize(add(guestAt, scale(GATE.facing, 5))), PLANET.radius);
  let host = risingAt(createMonster(guestAt, plain, 3), at, guestAt);
  const live = (stranger: Vec3, seconds: number): void => {
    for (let step = 0; step < 60 * seconds; step++) host = stepMonster(host, { stranger, terrain: plain, through: throughDoor, guest: { gate: GATE, isThrough: false, leadsBy: guestAt } }, STEP);
  };
  live(guestAt, 20);
  assert.deepEqual([host.errand, host.door], ['rise', null]);
  live(scale(normalize(add(guestAt, scale(GATE.facing, 12))), PLANET.radius), 2);
  assert.equal(host.errand, 'summon');
});
