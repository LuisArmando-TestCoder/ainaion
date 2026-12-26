/** @central Red bats fly at him and never touch him: his body bends out of the way of every figure, standing, walking, jogging, sprinting and turning, within what joints can do, and stands straight again afterwards. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { batDoorsOf, batsLiveAt, createBatPlay } from '../src/app/caves/bat-play.ts';
import { AT_EASE, chosenPosture, clearanceOf, dodgedPose, type FlightPath, type Posture, standingFrame } from '../src/engine/anim/index.ts';
import { BONES, REST_POSE, worstExcess } from '../src/engine/body/index.ts';
import { BAT, type BatAim, BAT_FIGURES, BAT_ROW_FLOATS, createBats, placeOf } from '../src/engine/life/index.ts';
import { add, distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createDodging, createSimulation, type Ground, type WalkerIntent } from '../src/engine/physics/index.ts';
import { CAVE_SPACE, CHAMBERS, chamberNamed, planCave, shapeCave, spotIn } from '../src/engine/world/index.ts';

const SECONDS = 75;
const TICK = 1 / 60;
const { radius } = CAVE_SPACE;
const HIGH: Vec3 = [0, radius, 0];
const space = {
  worldOf: ([x, y, z]: Vec3): Vec3 => scale(normalize([x, radius, z]), radius + y),
  localOf: (world: Vec3): Vec3 => [(world[0] * radius) / world[1], Math.hypot(...world) - radius, (world[2] * radius) / world[1]],
};
const flat: Ground = { under: () => ({ radius }), sea: 0 };
const openAir = { clearShare: () => 1 };

interface Pass {
  readonly aim: BatAim;
  readonly gap: number;
}

function live(intentAt: (seconds: number) => WalkerIntent, seconds: number, isBlind = false) {
  const dodging = createDodging();
  const play = createBatPlay(space, openAir, () => true, [], isBlind ? createDodging() : dodging);
  const simulation = createSimulation(flat, HIGH, [0, 0, 1], undefined, undefined, undefined, undefined, undefined, undefined, undefined, dodging);
  const nearest = new Map<string, Pass>();
  let [bentMost, worstJoint, together] = [0, 0, 0];
  for (let tick = 0; tick < seconds / TICK; tick++) {
    play.step(simulation.walker(), simulation.isOnFoot(), TICK);
    simulation.step(intentAt(tick * TICK), TICK);
    const body = simulation.body();
    worstJoint = Math.max(worstJoint, worstExcess(body).degrees);
    together = Math.max(together, play.each().length);
    for (const bat of play.each()) {
      const [at, next] = [space.worldOf(placeOf(bat)), space.worldOf(add(placeOf(bat), scale(bat.way, 0.02)))];
      if (distanceBetween(at, body.chest) > 2.5) continue;
      const [id, gap] = [`${bat.slot}:${bat.own}`, clearanceOf(body, { from: at, to: next, reach: 0 })];
      if (gap < (nearest.get(id)?.gap ?? Infinity)) nearest.set(id, { aim: bat.aim, gap });
    }
    bentMost = Math.max(bentMost, ...Object.values(dodging.posture()).map(Math.abs));
  }
  return { nearest, bentMost, worstJoint, together };
}

const WAYS: Readonly<Record<string, (seconds: number) => WalkerIntent>> = {
  standing: () => ({ forward: 0, turn: 0 }),
  walking: () => ({ forward: 1, turn: 0 }),
  jogging: () => ({ forward: 1.7, turn: 0 }),
  sprinting: () => ({ forward: 3.3, turn: 0 }),
  'walking in curves': (seconds) => ({ forward: 1, turn: 0.7 * Math.sin(seconds * 0.8) }),
  'turning on the spot': (seconds) => ({ forward: 0, turn: 1.2 * Math.sin(seconds * 0.9) }),
  'jogging in sharp curves': (seconds) => ({ forward: 1.7, turn: 0.9 * Math.sin(seconds * 0.7) }),
  'starting and stopping': (seconds) => ({ forward: Math.sin(seconds * 0.9) > 0 ? 1 : 0, turn: 0 }),
};

for (const [way, intentAt] of Object.entries(WAYS)) {
  test(`${way}, he bends out of the way of every bat and none touches him`, () => {
    const { nearest, bentMost, worstJoint, together } = live(intentAt, SECONDS);
    const flown = [...nearest.values()].filter(({ aim }) => aim !== 'over');
    assert.ok(flown.length > 8, `only ${flown.length} bats came at him`);
    assert.deepEqual(flown.filter(({ gap }) => gap < BAT.reach).map(({ aim, gap }) => `${aim} at ${(gap * 100).toFixed(0)} cm`), []);
    assert.ok(flown.filter(({ gap }) => gap < 0.6).length > 0.8 * flown.length, 'the bats give him a wide berth');
    assert.ok(bentMost > 0.25, 'he hardly moved');
    assert.ok(worstJoint < 2, `a joint bent ${worstJoint.toFixed(1)} degrees too far`);
    assert.ok(together < BAT.most, 'the bats came all at once');
  });
}

test('the same bats strike a being who does not look', () => {
  const { nearest } = live(WAYS.walking!, SECONDS, true);
  assert.ok([...nearest.values()].filter(({ gap }) => gap < BAT.reach / 2).length > 8);
});

const frame = standingFrame([0, 1, 0], [0, 0, 1]);
const pathAt = (right: number, above: number): FlightPath => ({ from: [right, above, 2], to: [right, above, -2], reach: BAT.reach });
const dodgeOf = (...paths: readonly FlightPath[]): Posture => chosenPosture(REST_POSE, frame, paths);

test('he leans away from the side a bat comes on and lowers his head under one at his brow', () => {
  assert.ok(dodgeOf(pathAt(-0.24, 1.3)).bend + dodgeOf(pathAt(-0.24, 1.3)).shift > 0.05);
  assert.ok(dodgeOf(pathAt(0.24, 1.3)).bend + dodgeOf(pathAt(0.24, 1.3)).shift < -0.05);
  const ducked = dodgeOf(pathAt(0, 1.66));
  assert.ok(ducked.sink > 0.1 || Math.abs(ducked.bow) > 0.2);
  assert.deepEqual(dodgeOf(pathAt(0, 2.4)), AT_EASE);
});

test('a dodge keeps his feet where they stand and his bones as long as they are', () => {
  for (const posture of [dodgeOf(pathAt(0, 1.5)), dodgeOf(pathAt(0.2, 1.2)), dodgeOf(pathAt(-0.15, 1.45), pathAt(0.4, 1.5))]) {
    const dodged = dodgedPose(REST_POSE, frame, posture);
    for (const joint of ['toeL', 'toeR'] as const) assert.deepEqual(dodged[joint], REST_POSE[joint]);
    for (const joint of ['ankleL', 'ankleR'] as const) assert.ok(dodged[joint][1] >= REST_POSE[joint][1] - 1e-6 && dodged[joint][1] < REST_POSE[joint][1] + 0.12, 'a heel sinks into the ground or leaves it too far');
    for (const [a, b] of BONES.filter(([, end]) => !end.startsWith('hip') && !end.startsWith('toe'))) {
      if (a === 'belly' && b.startsWith('hip')) continue;
      const [before, after] = [distanceBetween(REST_POSE[a], REST_POSE[b]), distanceBetween(dodged[a], dodged[b])];
      assert.ok(Math.abs(before - after) < 0.012, `${a} to ${b} went from ${before.toFixed(3)} to ${after.toFixed(3)} m`);
    }
  }
});

test('every figure has its own rhythm and ends, and bats live only where the caves are blue', () => {
  const rhythms = Object.values(BAT_FIGURES).map((turns) => turns.map(({ after }) => after).join());
  assert.equal(new Set(rhythms).size, rhythms.length);
  assert.ok(Object.values(BAT_FIGURES).every((turns) => turns.length <= BAT.most / 2));
  const homes = CHAMBERS.filter((_, depth) => batsLiveAt(depth));
  assert.ok(homes.length > 0 && homes.length < CHAMBERS.length);
  assert.ok(homes.every(({ inks: [, middle] }) => Number.parseInt(middle.slice(5), 16) > 1.5 * Number.parseInt(middle.slice(1, 3), 16)), 'bats live in a cave that is not blue');
});

test('bats fly through a cave without entering its rock, and time played back brings them back', () => {
  const [wide, high] = [3, 4];
  const isAir = ([x, y]: Vec3): boolean => Math.abs(x) < wide && y > 0 && y < high;
  const bats = createBats({
    clearMetres: (from, way, most) => {
      let metres = 0;
      while (metres < most && isAir(add(from, scale(way, metres + 0.1)))) metres += 0.1;
      return metres;
    },
  });
  const quarry = { feet: [0, 0, 0], ahead: [0, 0, 1], speed: 0 } as const;
  const run = (seconds: number): void => {
    for (let tick = 0; tick < seconds / TICK; tick++) {
      bats.step(quarry, TICK);
      bats.each().forEach((bat) => assert.ok(isAir(placeOf(bat)), `a bat is in the rock at ${placeOf(bat).map((metres) => metres.toFixed(1))}`));
    }
  };
  run(30);
  while (bats.each().length === 0) run(TICK);
  const [before, restore] = [[...bats.rows()], bats.keep()];
  run(5);
  assert.notDeepEqual([...bats.rows()], before);
  restore();
  const alive = [...bats.rows()].filter((_, at) => before[Math.floor(at / BAT_ROW_FLOATS) * BAT_ROW_FLOATS + 3]! > 0);
  assert.deepEqual(alive, before.filter((_, at) => before[Math.floor(at / BAT_ROW_FLOATS) * BAT_ROW_FLOATS + 3]! > 0));
});

test('in the blue gorge every bat comes out of a dark cleft in the rock and none flies into the wall', () => {
  const plan = planCave();
  const shape = shapeCave(plan);
  const gorge = plan.places.find(({ chamber }) => chamber === chamberNamed('lagoon'))!;
  const isAir = ([x, y, z]: Vec3): boolean => {
    const column = shape.column(x, z);
    return column !== undefined && shape.rock(column, y) <= 0;
  };
  const clearMetres = (from: Vec3, way: Vec3, most: number): number => {
    let metres = 0;
    while (metres < most && isAir(add(from, scale(way, Math.min(most, metres + 0.2))))) metres += 0.2;
    return Math.min(most, metres);
  };
  const doors = batDoorsOf(plan.clefts);
  for (const [forth, way] of [[-14, 1], [-5, 1], [5, -1], [14, -1]] as const) {
    const bats = createBats({ clearMetres }, doors);
    const quarry = { feet: spotIn(gorge, forth, 0), ahead: [gorge.along[0] * way, 0, gorge.along[1] * way] as Vec3, speed: 0 };
    const flown = new Map<string, Vec3>();
    for (let tick = 0; tick < 30 / TICK; tick++) {
      bats.step(quarry, TICK);
      for (const bat of bats.each()) {
        const id = `${bat.slot}:${bat.own}`;
        if (!flown.has(id)) flown.set(id, bat.at);
        assert.ok(isAir(placeOf(bat)), `a bat is in the rock at ${placeOf(bat).map((metres) => metres.toFixed(1))}, ${bat.age.toFixed(1)} s after it came`);
      }
    }
    assert.ok(flown.size >= 4, `only ${flown.size} bats came to him at ${forth} m`);
    for (const at of flown.values()) assert.ok(doors.some(([dark]) => distanceBetween(dark!, at) < 0.5), `a bat came from ${at.map((metres) => metres.toFixed(1))}`);
  }
});
