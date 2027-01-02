import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dopplerShift } from '../src/app/audio/placing.ts';
import { scale, type Vec3 } from '../src/engine/math/index.ts';
import { turnToBasis } from '../src/engine/math/quaternion.ts';
import { BOARD_NOZZLE, createSimulation, createThrown, createThrust, type Ground, jetsOnWater, NO_RIDER_ASK, packThrownWater, type Strike, wakesOf } from '../src/engine/physics/index.ts';
import { NEAR } from '../src/app/portal-views.ts';
import { PLUME_LOOK } from '../src/engine/gpu/shaders/plume.wgsl.ts';
import { THROWN_LOOK } from '../src/engine/gpu/shaders/thrown-water.wgsl.ts';
import { asMatter, PLANET, THROWN_FLOATS, THRUST_WAKE } from '../src/engine/world/index.ts';

const PACE = 20;
const BEAT = 0.1;
const struck = (number: number, over: Partial<Strike> = {}): Strike => ({
  source: 'board', since: number * BEAT, from: [0.5, 1000.3, number * PACE * BEAT], at: [0, 1000, number * PACE * BEAT], normal: [0, 1, 0], pull: 9.8, along: [0, 0, -1], velocity: [0, 0, PACE],
  force: 1, steer: 0, gap: 0.3, spread: 0.2, matter: { water: 1 }, wings: { left: 1, right: 1 }, share: 1, flow: [0, 0, 0], joined: number > 0, number, ...over,
} as Strike);
const ridden = (count: number, over: Partial<Strike> = {}): Strike[] => Array.from({ length: count }, (_, number) => struck(number, over));

test('the wake and the jet begin under the vessel at this very moment, and not where the last beat struck', () => {
  const now = 9 * BEAT + 0.06;
  const [head] = wakesOf(ridden(10), now);
  assert.ok(Math.abs(head!.position[2] - now * PACE) < 1e-9);
  const thrown = packThrownWater(ridden(10), now, new Float32Array(THROWN_FLOATS));
  assert.ok(Math.abs(thrown[6]! - now * PACE) < 1e-4);
});

test('a wake is one path as long as it is joined, and a leap through the air begins a new one', () => {
  const strikes = ridden(20).map((strike) => (strike.number === 11 ? { ...strike, joined: false } : strike));
  const path = wakesOf(strikes, 19 * BEAT + 0.5);
  assert.equal(path.filter(({ size }) => size === 0).length, 2);
  assert.ok(wakesOf(ridden(80), 79 * BEAT).length <= THRUST_WAKE.capacity);
});

const STRIDE = 24;
const MATTER = 4 + 20;

test('the way that reaches the card is the way the vessel goes, so the right wing stands on the right', () => {
  const thrown = packThrownWater(ridden(4), 3 * BEAT, new Float32Array(THROWN_FLOATS));
  assert.deepEqual([...thrown.slice(12, 15)].map((part) => part + 0), [0, 0, 1]);
});

test('ground wears the same sheets as water, in its own colour and grain, and wears no water', () => {
  const sand = packThrownWater(ridden(10, asMatter({ sand: 1 })), BEAT * 9, new Float32Array(THROWN_FLOATS));
  const water = packThrownWater(ridden(10), BEAT * 9, new Float32Array(THROWN_FLOATS));
  assert.equal(sand[0], water[0]);
  assert.ok(sand.slice(MATTER, MATTER + 4).every((part) => part > 0) && water.slice(MATTER, MATTER + 4).every((part) => part === 0));
  assert.ok(sand[4 + STRIDE + 7]! > 0.5 * water[4 + STRIDE + 7]!);
});

test('over dry ground a thrust leaves no wake and no sound of water', () => {
  const dry = ridden(10, { matter: { sand: 1 } } as Partial<Strike>);
  assert.equal(wakesOf(dry, BEAT * 9).length, 0);
  assert.equal(jetsOnWater(dry, BEAT * 9).length, 0);
});

test('a jet sounds higher as it comes and lower as it goes, the more so the faster it is, and alike when the ears ride along', () => {
  const heard = (z: number, speed: number, ears: Vec3 = [0, 0, 0], before: Vec3 | null = null): number => dopplerShift({ at: [0, 0, z], velocity: [0, 0, speed] }, { at: ears, before, seconds: 1 });
  assert.ok(heard(-50, 10) > 1 && heard(50, 10) < 1);
  assert.ok(heard(-50, 20) > heard(-50, 10));
  assert.ok(Math.abs(heard(-50, 20) - 343 / 323) < 1e-9);
  assert.ok(Math.abs(heard(5, 20, [0, 0, 0], [0, 0, -20]) - 1) < 1e-9);
});

test('the boards of several people never join into one path, and the own one comes first', () => {
  const mixed = ridden(6).flatMap((strike) => [{ ...strike, source: 'other', share: 0.4, at: [500, 1000, strike.at[2]] as Vec3 }, strike]);
  const path = wakesOf(mixed, 5 * BEAT);
  const firstOfOther = path.findIndex(({ position }) => position[0] === 500);
  assert.ok(firstOfOther > 0 && path.slice(0, firstOfOther).every(({ position }) => position[0] === 0));
  assert.equal(path[firstOfOther - 1]!.size, 0);
});

test('the higher wing of a turn reaches the card on its own side', () => {
  const thrown = packThrownWater(ridden(4, { wings: { left: 2, right: 0.5 } }), 3 * BEAT, new Float32Array(THROWN_FLOATS));
  assert.deepEqual([...thrown.slice(16, 18)], [2, 0.5]);
});

test('water throws water and never what lies under it, be it a river, a sea or a film of three centimetres, and no dust rises from it', () => {
  const floor = PLANET.radius;
  const deep = [0.005, 0.03, 0.1, 2];
  const waters: readonly ((metres: number) => Partial<Ground>)[] = [(metres) => ({ sea: floor + metres }), (metres) => ({ flowAt: () => ({ radius: floor + metres, runs: [1, 0, 0] }) }), (metres) => ({ sea: floor + metres, isOpenAir: () => false })];
  for (const wet of waters) {
    for (const metres of deep) {
      const ground: Ground = { under: () => ({ radius: floor }), mixAt: () => ({ rock: 1 }), ...wet(metres) };
      const thrust = createThrust(() => ({ ...asMatter({ rock: 1 }) }));
      for (let now = 0; now < 1; now += 1 / 60) {
        const up = [Math.sin((now * PACE) / floor), Math.cos((now * PACE) / floor), 0] as const;
        thrust.step({ source: 'board', pose: { at: scale(up, floor + metres + 0.4), turn: turnToBasis([0, 0, -1], up, [up[1], -up[0], 0]) }, nozzle: BOARD_NOZZLE, thrust: 1, steer: 0, fastest: PACE }, ground, now, 1 / 60);
      }
      const strikes = thrust.strikes(1);
      assert.ok(strikes.length > 5 && strikes.every(({ matter }) => matter.water === 1 && Object.keys(matter).length === 1), `${metres} m of water let the ground through`);
      assert.deepEqual(createThrown()(strikes, 1), []);
    }
  }
});

test('whoever rides from the shore out over water throws a jet there, the stronger the faster, and begins its wake where the water begins', () => {
  const shore = 12;
  const lake: Ground = { sea: PLANET.radius, under: ({ 2: z }) => ({ radius: PLANET.radius + (z * PLANET.radius < shore ? 1 : -6) }) };
  const simulation = createSimulation(lake, [0, 1, 0], [0, 0, 1]);
  simulation.boarding.give();
  simulation.turnRide();
  const ride = (seconds: number): void => {
    for (let spent = 0; spent < seconds; spent += 1 / 60) simulation.step({ forward: 0, turn: 0, rider: { ...NO_RIDER_ASK, throttle: 1 } }, 1 / 60);
  };
  ride(6);
  const wet = (): readonly Strike[] => simulation.strikes().filter(({ matter }) => matter.water === 1);
  const early = wet();
  ride(3);
  const late = wet();
  assert.ok(early.length > 0 && late.at(-1)!.force >= early[0]!.force && late.at(-1)!.force > 0.1);
  assert.ok(wakesOf(late, simulation.seconds()).every(({ position }) => position[2] > shore - 2));
  assert.equal(jetsOnWater(late, simulation.seconds()).length, 1);
});

test('nothing that is drawn joins a vessel to the water or the ground under it: the card is never told where the jet leaves it', () => {
  const over = (from: Vec3): Float32Array => packThrownWater(ridden(6, { from }), 5 * BEAT, new Float32Array(THROWN_FLOATS));
  assert.deepEqual(over([0, 1000.3, 0]), over([5, 1009, 7]));
});

test('what a thrust throws has dissolved before the near side of the picture could cut it, and a wing opens before it begins to dissolve', () => {
  [THROWN_LOOK.byLens, PLUME_LOOK.byLens].forEach(({ gone, clear }) => assert.ok(gone > 2 * NEAR && clear > gone));
  const [wide, begins] = THROWN_LOOK.opens.within;
  assert.ok(begins > THROWN_LOOK.byLens.clear && wide < THROWN_LOOK.byLens.clear);
});
