/** @central The being climbs the white giant, the space whales, and stone of every slope up to a flat roof: nothing wakes from afar, the hands take hold from the ground, the body rises with a skin that moves, no joint bends too far or leaps, a tired grip gives way, letting go is a fall that ends on the feet, and a giant waits for whoever comes to climb it, though not for ever. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CLIMB_PLAY, createHeeding } from '../src/app/climb-play.ts';
import { JOINTS } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { parseGiant } from '../src/engine/life/giant/rig.ts';
import { createGiantPair } from '../src/engine/life/giant/pair.ts';
import { planRoute } from '../src/engine/life/giant/route.ts';
import { add, distanceBetween, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { CLIMBING, createSimulation, giantsToClimb, type Ground, NO_CLIMB_ASK, type Simulation, whalesToClimb } from '../src/engine/physics/index.ts';
import { loadOnHands } from '../src/engine/physics/climbing/grip.ts';
import type { Throe } from '../src/engine/math/throe.ts';
import { parseWhale, PLANET, WHALES } from '../src/engine/world/index.ts';

const STEP = 1 / 60;
const SPENT_AFTER = 150;
const FLOOR = PLANET.radius + 5;
const land: Ground = { under: () => ({ radius: FLOOR }) };
const terrain = { under: () => ({ radius: FLOOR }), waterRadius: FLOOR - 25 };
const giantAsset = parseGiant(readFileSync('assets/giant.bin'));
const whaleAsset = parseWhale(readFileSync('assets/whale.bin'));
const isFoot = (bone: number): boolean => / foot$/.test(giantAsset.bones[bone]!.name);

interface Meeting {
  readonly simulation: Simulation;
  readonly height: () => number;
  readonly legs: () => readonly Vec3[];
  readonly pass: (seconds: number, ask?: Partial<typeof NO_CLIMB_ASK>, each?: () => void) => void;
}

function meet(isWaiting = true): Meeting {
  const pair = createGiantPair(giantAsset, terrain, planRoute(terrain, [], PLANET.radius, 1));
  const throes: (Throe | null)[] = WHALES.map(() => null);
  const herd = { whales: WHALES.map((whale, index) => ({ ...whale, throe: () => throes[index]! })), stir: (index: number, temper: Omit<Throe, 'begins'>, begins: number): void => void (throes[index] = { ...temper, begins }) };
  const giant = pair.giants[0]!;
  const simulation = createSimulation(land, normalize(giant.middle()));
  simulation.climbing.meet([...giantsToClimb(giantAsset, pair.giants), ...whalesToClimb(whaleAsset, herd)]);
  const pass: Meeting['pass'] = (seconds, ask = {}, each = () => undefined) => {
    for (let step = 0; step < Math.round(seconds / STEP); step++) {
      pair.attend(isWaiting ? simulation.walker().position : null);
      pair.step(STEP, () => [0, 0, 0], [scale(giant.middle(), 1.05)]);
      simulation.step({ forward: 0, turn: 0, climber: { ...NO_CLIMB_ASK, view: simulation.walker().forward, ...ask } }, STEP);
      each();
    }
  };
  pass(6);
  return { simulation, pass, height: () => length(simulation.walker().position) - FLOOR, legs: () => giant.placed()!.places.filter((_, bone) => isFoot(bone)) };
}

function atTheLeg(met: Meeting): void {
  const { simulation, pass, legs } = met;
  const [leg] = legs();
  for (let away = 6; away > 0 && !simulation.nearHold(); away -= 0.25) {
    simulation.teleport(normalize(add(leg!, scale(simulation.walker().forward, -away))), simulation.walker().forward);
    pass(0.5);
  }
  assert.ok(simulation.nearHold(), 'no hold is in reach beside the leg');
}

function watched({ simulation }: Pick<Meeting, 'simulation'>): () => void {
  let before = simulation.body();
  return () => {
    const body = simulation.body();
    const carried = simulation.climbing.now()?.carriedBy ?? [0, 0, 0];
    for (const joint of JOINTS) {
      assert.ok(body[joint].every(Number.isFinite), `${joint} is nowhere`);
      assert.ok(distanceBetween(sub(body[joint], carried), before[joint]) < 0.8, `${joint} leaps ${distanceBetween(sub(body[joint], carried), before[joint]).toFixed(2)} m`);
    }
    const { degrees, limit } = worstExcess(body);
    assert.ok(degrees < 25, `${limit.pivot} bends ${degrees.toFixed(0)} degrees too far`);
    before = body;
  };
}

test('from afar nothing of a great being is worked out', () => {
  const simulation = createSimulation(land, [0, 1, 0]);
  let asked = 0;
  const wakes = (): never => {
    throw new Error('woken from afar');
  };
  simulation.climbing.meet([{ name: 'far', metres: 10, nature: { reach: 1, temper: { lasts: 1, turns: 0, every: 1 }, calm: [1, 2], footing: 1, isGround: false, perch: { across: 0, along: 0 } }, hide: { grow: wakes }, perch: wakes, isAwake: () => true, middle: () => ((asked += 1), [0, FLOOR + CLIMBING.wakesWithin + 20, 0]), bones: wakes, stir: wakes }]);
  for (let step = 0; step < 60; step++) simulation.step({ forward: 0, turn: 0 }, STEP);
  assert.equal(asked, 60);
  assert.ok(!simulation.nearHold() && !simulation.turnHold());
});

test('the being takes hold of a leg from the ground, climbs it, and falls onto its feet when it lets go', () => {
  const met = meet();
  const { simulation, pass, height } = met;
  atTheLeg(met);
  assert.ok(simulation.turnHold());
  const watch = watched(met);
  pass(12, { ahead: 1 }, watch);
  assert.ok(simulation.climbing.isClimbing() && height() > 6, `only ${height().toFixed(1)} m up`);
  assert.ok(simulation.climbing.grip() < 1, 'hanging on a wall costs nothing');
  assert.ok(simulation.turnHold());
  pass(0.1, {}, watch);
  assert.ok(!simulation.climbing.isClimbing());
  pass(8);
  assert.ok(simulation.walker().grounded && height() < 3, `ends ${height().toFixed(1)} m up, neither on the ground nor on the foot of the giant`);
});

for (const being of ['giant 0', 'whale 0', 'whale 1']) {
  test(`the being stands and walks on the back of ${being} and is carried along`, () => {
    const met = meet(false);
    const { simulation, pass, height } = met;
    assert.ok(simulation.mount(being));
    const from = simulation.walker().position;
    const high = height();
    pass(6, {}, watched(met));
    assert.ok(simulation.climbing.isClimbing(), 'it fell off while standing still');
    assert.ok(distanceBetween(simulation.walker().position, from) > 12, 'the beast went on without it');
    pass(6, { ahead: 1 }, watched(met));
    assert.ok(Math.abs(height() - high) < 40);
  });
}

test('a grip that is spent gives way, and it comes back on the ground', () => {
  const met = meet();
  const { simulation, pass, height } = met;
  atTheLeg(met);
  assert.ok(simulation.turnHold());
  pass(14, { ahead: 1 });
  let highest = 0;
  pass(SPENT_AFTER, {}, () => {
    if (simulation.climbing.isClimbing() && simulation.climbing.grip() < 0.02) highest = height();
  });
  assert.ok(highest > 6 && height() < 3, `still holds on with ${simulation.climbing.grip().toFixed(2)}`);
  pass(CLIMBING.grip.recovers + 1);
  assert.equal(simulation.climbing.grip(), 1);
});

const ROOM = { wall: 4, roof: 5, top: 8, lip: -3 } as const;

function inRoom(): { readonly simulation: Simulation; readonly pelvis: () => Vec3; readonly pass: Meeting['pass'] } {
  const placeOf = (point: Vec3): Vec3 => [point[0], length(point) - PLANET.radius, point[2]];
  const isSolid = (point: Vec3): boolean => {
    const [east, high] = placeOf(point);
    return high < 0 || (east > ROOM.wall && high < ROOM.top) || (east > ROOM.lip && high > ROOM.roof && high < ROOM.top);
  };
  const being: { simulation?: Simulation } = {};
  const isOnTop = (): boolean => being.simulation !== undefined && length(being.simulation.walker().position) - PLANET.radius > ROOM.top - 0.8;
  const simulation = createSimulation({ under: ([east]) => ({ radius: PLANET.radius + (isOnTop() && east * PLANET.radius > ROOM.lip ? ROOM.top : 0) }), isSolid }, normalize([ROOM.wall - 0.6, PLANET.radius, 0]), [1, 0, 0]);
  being.simulation = simulation;
  const pass: Meeting['pass'] = (seconds, ask = {}, each = () => undefined) => {
    for (let step = 0; step < Math.round(seconds / STEP); step++) {
      simulation.step({ forward: 0, turn: 0, climber: { ...NO_CLIMB_ASK, view: [1, 0, 0], ...ask } }, STEP);
      each();
    }
  };
  pass(1);
  return { simulation, pass, pelvis: () => placeOf(simulation.body().pelvis) };
}

test('one key leads up a wall, along the roof above it, round the lip and onto the top', () => {
  const { simulation, pass, pelvis } = inRoom();
  assert.equal(simulation.nearHold(), 'stone');
  assert.ok(simulation.turnHold());
  const watch = watched({ simulation });
  const been = { underRoof: false, outside: false };
  pass(32, { ahead: 1 }, () => {
    watch();
    const [east, high] = pelvis();
    const trunk = sub(simulation.body().chest, simulation.body().pelvis);
    if (east < 1 && east > -1 && high < ROOM.roof) been.underRoof ||= Math.abs(trunk[1]) < 0.3 * length(trunk);
    if (east < ROOM.lip && high > ROOM.roof + 1) been.outside = true;
  });
  assert.deepEqual(been, { underRoof: true, outside: true });
  assert.ok(!simulation.climbing.isClimbing() && simulation.walker().grounded, 'it never stood up on the top');
  assert.ok(pelvis()[1] > ROOM.top + 0.8, `it stands ${pelvis()[1].toFixed(1)} m high`);
});

test('a roof tires the hands, an upright wall lets them rest', () => {
  const { simulation, pass } = inRoom();
  assert.ok(simulation.turnHold());
  pass(3, { ahead: 1 });
  const onWall = simulation.climbing.grip();
  pass(5);
  assert.ok(simulation.climbing.grip() > onWall && !simulation.climbing.now()!.isTiring);
  pass(8, { ahead: 1 });
  const underRoof = simulation.climbing.grip();
  pass(5);
  assert.ok(simulation.climbing.grip() < underRoof && simulation.climbing.now()!.isTiring);
});

test('the hands bear nothing on a slope to walk on, more with every degree of overhang, and half the weight under a roof', () => {
  const loadAt = (degrees: number): number => {
    const lean = (degrees * Math.PI) / 180;
    return loadOnHands({ up: [0, 1, 0], normal: [Math.cos(lean), -Math.sin(lean), 0], gravity: 9.8, quickening: [0, 0, 0], footing: 1 });
  };
  assert.equal(loadAt(-60), 0);
  const [upright, ten, thirty, roof] = [0, 10, 30, 90].map(loadAt) as [number, number, number, number];
  assert.ok(upright < ten && ten < thirty && upright > 0.15 && upright < 0.35);
  assert.ok(roof > 0.4 && roof < 0.6, roof.toFixed(2));
});

test('a giant halts for whoever comes on foot, waits only so long, and walks on once climbed', () => {
  const { heeds } = CLIMB_PLAY;
  const heeding = createHeeding();
  const near = { being: [0, FLOOR, 0] as Vec3, feet: [[10, FLOOR, 0] as Vec3], isOnFoot: true, isClimbing: false };
  const heedsFor = (scene: typeof near, seconds: number): boolean => {
    let heeded = null as Vec3 | null;
    for (let passed = 0; passed < seconds; passed++) heeded = heeding.step(scene, 1);
    return heeded !== null;
  };
  assert.ok(!heedsFor({ ...near, feet: [[heeds.within + 1, FLOOR, 0]] }, 1));
  assert.ok(heedsFor(near, 10));
  assert.ok(!heedsFor(near, heeds.waits));
  assert.ok(heedsFor({ ...near, isClimbing: true }, 1));
  assert.ok(!heedsFor({ ...near, isClimbing: true }, heeds.holdsStillFor));
  assert.ok(heedsFor(near, 1));
});
