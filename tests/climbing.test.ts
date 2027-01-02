/** @central The being climbs the white giant, the space whales, and stone of every slope up to a flat roof: nothing wakes from afar, a jump that meets a leg, a wall or a roof takes hold and nothing else does, the body rises with a skin that moves, no joint bends too far or leaps, a tired grip gives way, letting go is a fall that ends on the feet, and a giant waits for whoever comes to climb it, though not for ever. */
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
import { CLIMBING, createSimulation, giantsToClimb, type Ground, NO_CLIMB_ASK, type Simulation, type WalkerIntent, whalesToClimb } from '../src/engine/physics/index.ts';
import { bodiesBetween } from '../src/engine/camera/index.ts';
import { giantCoatAt } from '../src/engine/world/giant-coat.ts';
import { rollOf } from '../src/engine/math/throe.ts';
import { gripAfter, loadOnHands, strainOn } from '../src/engine/physics/climbing/grip.ts';
import { NATURES } from '../src/engine/physics/climbing/plan.ts';
import { NO_SWING, stepSwing } from '../src/engine/physics/climbing/swinging.ts';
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

interface Keys extends Partial<typeof NO_CLIMB_ASK> {
  readonly forward?: number;
  readonly jump?: boolean;
}

const intentOf = ({ forward = 0, jump = false, ...ask }: Keys, view: Vec3): WalkerIntent => ({ forward, turn: 0, jump, climber: { ...NO_CLIMB_ASK, leaps: jump, view, ...ask } });
const LEAP: Keys = { forward: 1.7, jump: true };

interface Meeting {
  readonly simulation: Simulation;
  readonly height: () => number;
  readonly legs: () => readonly Vec3[];
  readonly pass: (seconds: number, keys?: Keys, each?: () => void) => void;
}

function meet(isWaiting = true): Meeting {
  const pair = createGiantPair(giantAsset, terrain, planRoute(terrain, [], PLANET.radius, 1));
  const throes: (Throe | null)[] = WHALES.map(() => null);
  const herd = { whales: WHALES.map((whale, index) => ({ ...whale, throe: () => throes[index]! })), stir: (index: number, temper: Omit<Throe, 'begins'>, begins: number): void => void (throes[index] = { ...temper, begins }) };
  const giant = pair.giants[0]!;
  const simulation = createSimulation(land, normalize(giant.middle()));
  simulation.climbing.meet([...giantsToClimb(giantAsset, pair.giants), ...whalesToClimb(whaleAsset, herd)]);
  const pass: Meeting['pass'] = (seconds, keys = {}, each = () => undefined) => {
    for (let step = 0; step < Math.round(seconds / STEP); step++) {
      pair.attend(isWaiting ? simulation.walker().position : null);
      pair.step(STEP, () => [0, 0, 0], [scale(giant.middle(), 1.05)]);
      simulation.step(intentOf(keys, simulation.walker().forward), STEP);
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
    pass(CLIMBING.reach.catchesAfter + 0.1);
  }
  assert.ok(simulation.nearHold(), 'no hold is in reach beside the leg');
}

function jumpsOn({ simulation, pass }: Pick<Meeting, 'simulation' | 'pass'>, keys: Keys = LEAP): void {
  for (let waited = 0; waited < 1.5 && !simulation.climbing.isClimbing(); waited += STEP) pass(STEP, keys);
  assert.ok(simulation.climbing.isClimbing(), 'the jump met nothing to hold');
}

function climbsAbove(metres: number, { simulation, pass, height }: Meeting, each: () => void = () => undefined): void {
  for (let waited = 0; waited < 40 && height() < metres && simulation.climbing.isClimbing(); waited += STEP) pass(STEP, { ahead: 1 }, each);
  assert.ok(simulation.climbing.isClimbing() && height() >= metres, `only ${height().toFixed(1)} m up`);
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
  simulation.climbing.meet([{ name: 'far', metres: 10, nature: { reach: 1, moods: null, footing: 1, isGround: false, perch: { across: 0, along: 0 } }, hide: { grow: wakes }, perch: wakes, isAwake: () => true, middle: () => ((asked += 1), [0, FLOOR + CLIMBING.wakesWithin + 20, 0]), bones: wakes, zoneOf: wakes, stir: wakes, notices: wakes, limbs: wakes, coatAt: wakes }]);
  for (let step = 0; step < 60; step++) simulation.step({ forward: 0, turn: 0 }, STEP);
  assert.equal(asked, 60);
  assert.ok(!simulation.nearHold());
});

test('the being jumps onto a leg, climbs it, and falls onto its feet when it lets go', () => {
  const met = meet();
  const { simulation, pass, height } = met;
  atTheLeg(met);
  jumpsOn(met);
  const watch = watched(met);
  climbsAbove(6, met, watch);
  assert.ok(simulation.climbing.grip() < 1, 'hanging on a wall costs nothing');
  assert.ok(simulation.climbing.letGo());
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
  jumpsOn(met);
  climbsAbove(8, met);
  let highest = 0;
  for (let waited = 0; waited < SPENT_AFTER; waited += 2) pass(2, { aside: waited % 4 === 0 ? 1 : -1 }, () => {
    if (simulation.climbing.isClimbing() && simulation.climbing.grip() < 0.02) highest = height();
  });
  assert.ok(highest > 6 && height() < 3, `still holds on with ${simulation.climbing.grip().toFixed(2)}`);
  pass(CLIMBING.grip.recovers + 1);
  assert.equal(simulation.climbing.grip(), 1);
});

const ROOM = { wall: 4, roof: 5, top: 8, lip: -3 } as const;

function inRoom(from: number = ROOM.wall - 0.6): { readonly simulation: Simulation; readonly pelvis: () => Vec3; readonly pass: Meeting['pass'] } {
  const placeOf = (point: Vec3): Vec3 => [point[0], length(point) - PLANET.radius, point[2]];
  const isSolid = (point: Vec3): boolean => {
    const [east, high] = placeOf(point);
    return high < 0 || (east > ROOM.wall && high < ROOM.top) || (east > ROOM.lip && high > ROOM.roof && high < ROOM.top);
  };
  const being: { simulation?: Simulation } = {};
  const isOnTop = (): boolean => being.simulation !== undefined && length(being.simulation.walker().position) - PLANET.radius > ROOM.top - 0.8;
  const simulation = createSimulation({ under: ([east]) => ({ radius: PLANET.radius + (east * PLANET.radius > (isOnTop() ? ROOM.lip : ROOM.wall) ? ROOM.top : 0) }), isSolid }, normalize([from, PLANET.radius, 0]), [1, 0, 0]);
  being.simulation = simulation;
  const pass: Meeting['pass'] = (seconds, keys = {}, each = () => undefined) => {
    for (let step = 0; step < Math.round(seconds / STEP); step++) {
      simulation.step(intentOf(keys, [1, 0, 0]), STEP);
      each();
    }
  };
  pass(1);
  return { simulation, pass, pelvis: () => placeOf(simulation.body().pelvis) };
}

test('one key leads up a wall, along the roof above it, round the lip and onto the top', () => {
  const { simulation, pass, pelvis } = inRoom();
  jumpsOn({ simulation, pass });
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

test('walking into a wall, standing under a roof and letting go hold on to nothing, and only a jump that meets them does', () => {
  const { simulation, pass } = inRoom(ROOM.wall - 3);
  const never = (): void => assert.ok(!simulation.climbing.isClimbing(), 'it took hold without a jump');
  pass(4, { forward: 1 }, never);
  jumpsOn({ simulation, pass });
  pass(2, { ahead: 1 });
  assert.ok(simulation.climbing.letGo());
  pass(STEP);
  pass(3, {}, never);
  assert.ok(simulation.walker().grounded);
});

test('a jump straight up holds on to a low roof, and not to one too high', () => {
  const underRoof = (high: number): Simulation => createSimulation({ under: () => ({ radius: PLANET.radius }), isSolid: (point) => length(point) < PLANET.radius || length(point) > PLANET.radius + high }, [0, 1, 0], [1, 0, 0]);
  const holds = (high: number): boolean => {
    const simulation = underRoof(high);
    let hasHeld = false;
    for (let step = 0; step < 2 / STEP; step++) {
      simulation.step(intentOf({ jump: step > 30 && step < 40 }, [1, 0, 0]), STEP);
      hasHeld ||= simulation.climbing.isClimbing();
    }
    return hasHeld;
  };
  assert.ok(holds(2.6));
  assert.ok(!holds(6));
});

test('a jump at an edge in reach pulls up onto it, and at a cliff it climbs', () => {
  const jumpsAt = (high: number): { readonly hasClimbed: boolean; readonly ends: number } => {
    const simulation = createSimulation({ under: ([east]) => ({ radius: PLANET.radius + (east * PLANET.radius > 2 ? high : 0) }) }, [0, 1, 0], [1, 0, 0]);
    let hasClimbed = false;
    for (let step = 0; step < 6 / STEP; step++) {
      simulation.step(intentOf({ forward: step < 180 ? 1 : 0, jump: step > 60 && step < 180 }, [1, 0, 0]), STEP);
      hasClimbed ||= simulation.climbing.isClimbing();
    }
    return { hasClimbed, ends: length(simulation.walker().position) - PLANET.radius };
  };
  for (const high of [0.8, 1.2, 1.7, 2.1, 2.6]) assert.deepEqual([high, jumpsAt(high).hasClimbed, Math.round(jumpsAt(high).ends * 10) / 10], [high, false, high]);
  assert.ok(jumpsAt(9).hasClimbed);
});

test('a roof tires the hands, an upright wall lets them rest', () => {
  const { simulation, pass } = inRoom();
  jumpsOn({ simulation, pass });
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

const HANGING = { normal: [1, 0, 0], ahead: [0, 1, 0], up: [0, 1, 0], gravity: 9.8, upright: 0, flies: false } as const;

test('a body thrown about swings from its hands with its legs behind, less when it braces, and comes to rest', () => {
  const thrown = (braces: boolean): { readonly trunk: number; readonly legs: number; readonly rests: number } => {
    let swing = NO_SWING;
    const farthest = { trunk: 0, legs: 0 };
    for (let step = 0; step < 10 / STEP; step++) {
      const seconds = step * STEP;
      swing = stepSwing(swing, { ...HANGING, braces, quickening: [0, 0, seconds < 4 ? 13 * Math.sin(3 * seconds) : 0] }, STEP);
      farthest.trunk = Math.max(farthest.trunk, Math.abs(swing.trunk[0]));
      farthest.legs = Math.max(farthest.legs, Math.abs(swing.legs[0]));
    }
    return { ...farthest, rests: Math.abs(swing.trunk[0]) + Math.abs(swing.legs[0]) + swing.loose };
  };
  const [loose, braced] = [thrown(false), thrown(true)];
  assert.ok(loose.trunk > 0.3 && loose.legs > loose.trunk, JSON.stringify(loose));
  assert.ok(braced.trunk < loose.trunk * 0.8, JSON.stringify(braced));
  assert.ok(loose.rests < 0.02 && braced.rests < 0.02);
});

test('Space held longer leaps farther to a hold where the keys point, and Space alone jumps off', () => {
  const leapt = (held: number, keys: Keys): { readonly metres: number; readonly holds: boolean } => {
    const { simulation, pass, pelvis } = inRoom();
    jumpsOn({ simulation, pass });
    pass(0.5);
    const from = pelvis();
    const watch = watched({ simulation });
    pass(held, { leaps: true }, watch);
    pass(STEP, keys, watch);
    pass(1.2, {}, watch);
    return { metres: distanceBetween(pelvis(), from), holds: simulation.climbing.isClimbing() };
  };
  const [short, long, away] = [leapt(0.1, { aside: 1 }), leapt(1, { aside: 1 }), leapt(0.4, {})];
  assert.ok(short.holds && long.holds && short.metres > 0.8 && long.metres > short.metres + 1.5, `${short.metres.toFixed(1)} m and ${long.metres.toFixed(1)} m`);
  assert.ok(!away.holds);
});

test('a beast leans slowly away before it shakes, and holding still through it saves the grip', () => {
  for (const { moods } of [NATURES.giant, NATURES.whale]) for (const { temper } of Object.values(moods)) {
    const throe = { ...temper, begins: 0 };
    const fastestWithin = (from: number, to: number): number => Math.max(...Array.from({ length: 400 }, (_, look) => from + ((to - from) * look) / 400).map((at) => Math.abs(rollOf(throe, at + STEP) - rollOf(throe, at)) / STEP));
    assert.ok(temper.tenses >= 1 && fastestWithin(0, temper.tenses) < fastestWithin(temper.tenses, temper.tenses + temper.lasts) / 3);
  }
  const shaken = (isMoving: boolean): number => gripAfter(1, 0.2, { isMoving, isFast: false, isShaking: true, shakesOut: false }, 1);
  assert.ok(1 - shaken(false) < 0.6 * (1 - shaken(true)));
});

test('a leg that is climbed is lifted with whoever holds on to it and is put down again', () => {
  const met = meet();
  const { simulation, pass, height, legs } = met;
  atTheLeg(met);
  jumpsOn(met);
  pass(3, { ahead: 1 });
  assert.equal(simulation.climbing.now()!.zone, 'limb');
  const [from, highest, lifted] = [height(), { climber: 0 }, new Set<number>()];
  const stood = legs().map(length);
  const watch = watched(met);
  pass(26, {}, () => {
    watch();
    highest.climber = Math.max(highest.climber, height() - from);
    legs().forEach((foot, leg) => length(foot) - stood[leg]! > 3 && lifted.add(leg));
  });
  assert.ok(simulation.climbing.isClimbing() && highest.climber > 5, `${highest.climber.toFixed(1)} m`);
  assert.equal(lifted.size, 1);
});

test('the camera stops before a limb that stands in the way, but not for the limb that is held', () => {
  const [held, other] = [{ from: [0, -9, 0], to: [0, 9, 0], radius: 2 }, { from: [10, -9, 0], to: [10, 9, 0], radius: 2 }] as const;
  assert.equal(bodiesBetween([held], [2.3, 0, 0], [14, 0, 0]), 1);
  const share = bodiesBetween([held, other], [2.3, 0, 0], [14, 0, 0]);
  assert.ok(Math.abs(share - 5.7 / 11.7) < 0.03, share.toFixed(2));
});

test('down is held with less strength than bare hide, and it covers the legs in changing length', () => {
  assert.ok(strainOn(1) < strainOn(null) && strainOn(null) < strainOn(0));
  const shins = giantAsset.bones.filter(({ name }) => /(lower|middle)$/.test(name));
  for (const { at, name } of shins) {
    const around = Array.from({ length: 200 }, (_, look) => giantCoatAt([at[0] + 0.06 * Math.sin(look * 2.4), at[1] + 0.06 * Math.cos(look * 1.7), at[2] + 0.03 * Math.sin(look)]));
    assert.ok(around.some((coat) => coat > 0.9) && around.some((coat) => coat < 0.8), name);
    assert.ok(around.filter((coat) => coat < 0.1).length < around.length / 20, name);
  }
});

test('whoever rests a hand hangs from the other one: the hips go under it, its shoulder comes up, and the free arm swings slowly', () => {
  const { simulation, pass } = inRoom();
  jumpsOn({ simulation, pass });
  pass(5, { ahead: 1, isFast: true });
  pass(9, { aside: 1, isFast: true });
  for (let waited = 0; waited < 8 && length(simulation.body().pelvis) - PLANET.radius > 3.2; waited += 0.1) pass(0.1, { ahead: -1 });
  pass(1.2);
  const before = simulation.body();
  const watch = watched({ simulation });
  let was = before;
  let fastest = 0;
  const turnsBack = { way: 0, times: 0 };
  pass(3, {}, () => {
    watch();
    const body = simulation.body();
    fastest = Math.max(fastest, distanceBetween(body.wristR, was.wristR) / STEP);
    const moved = body.wristR[0] - was.wristR[0];
    if (Math.abs(moved) > 0.001 && Math.sign(moved) !== turnsBack.way) [turnsBack.way, turnsBack.times] = [Math.sign(moved), turnsBack.times + 1];
    was = body;
  });
  const after = simulation.body();
  const highOf = (point: Vec3): number => length(point);
  const towardHold = Math.sign(after.wristL[2] - after.wristR[2]);
  assert.ok(highOf(after.wristR) < highOf(after.pelvis) + 0.05, 'no hand let go to rest');
  assert.ok((after.pelvis[2] - before.pelvis[2]) * towardHold > 0.07, `the hips went ${((after.pelvis[2] - before.pelvis[2]) * towardHold).toFixed(2)} m under the hand that holds`);
  assert.ok(highOf(after.shoulderL) - highOf(after.shoulderR) > 0.04, 'the shoulder of the hand that holds stays down');
  assert.ok(fastest < 6.5, `the free hand flies at ${fastest.toFixed(1)} m/s`);
  assert.ok(turnsBack.times < 9, `the free hand turns back ${turnsBack.times} times in three seconds`);
});
