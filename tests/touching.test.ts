/** @central Hands on walls. Beside a wall the near hand strokes it, against a wall that stops him both hands go out before he strikes, at a slant only one does, and a hand that bears on the wall stays exactly where it was put. The palm and every finger lie at the stone and not in it, no arm turns beyond what a shoulder and an elbow can, no upper joint shakes, though a blow may make an arm recoil, and hands that hold something are never taken. Add new walls to WALKS: all of them are held to the same limits. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BodyPose, Side } from '../src/engine/body/anatomy.ts';
import { SIDES } from '../src/engine/body/anatomy.ts';
import { armExcess, armTurns } from '../src/engine/body/arm-joints.ts';
import { DRAWN_BONES, FINGER_FLESH, FINGERS, HAND_REST, type Finger } from '../src/engine/body/hand-rig.ts';
import { type HandsPose, movedBy } from '../src/engine/body/hands.ts';
import { flickeringJoints } from '../src/engine/body/joint-speeds.ts';
import { boneTransforms } from '../src/engine/body/skinning.ts';
import { distanceBetween, dot, length, type Vec3 } from '../src/engine/math/vec3.ts';
import { createBrushing } from '../src/engine/physics/brushing.ts';
import { createFending } from '../src/engine/physics/fending.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { metresOver } from '../src/engine/physics/surface.ts';
import { createTouching, type HeldTouch, type Purpose, type Touching } from '../src/engine/physics/touching.ts';
import { PACES, type WalkerIntent } from '../src/engine/physics/walker.ts';
import { armTurnsBetween, tremblingArms } from './support/arm-turns.ts';
import { EAST, type Local, ORIGIN, shapedTerrain } from './support/terrains.ts';

const TICK = 1 / 60;
const TICKS = 480;
const FROM_THE_START = 3;
const MOST = { sinks: 0.06, meanMiss: 0.045, armTurn: 2000, creeps: 0.002 } as const;
const TRUNK = /^(shoulder|neck|belly)/;

interface Frame {
  readonly body: BodyPose;
  readonly hands: HandsPose;
  readonly held: Readonly<Record<Side, HeldTouch | null>>;
}

interface Walk {
  readonly wall: (at: Local) => number;
  readonly intent: (tick: number) => WalkerIntent;
}

const onward = (forward: number, until = Infinity) => (tick: number): WalkerIntent => ({ forward: tick < until ? forward : 0, turn: 0 });

const WALKS = {
  'beside a wall': { wall: ({ north }) => (north > 0.45 ? 3 : 0), intent: onward(PACES.walk) },
  'beside a wall on the other side': { wall: ({ north }) => (north < -0.45 ? 3 : 0), intent: onward(PACES.walk) },
  'beside a rough wall': { wall: ({ east, north }) => (north > 0.45 + 0.08 * Math.sin(east * 2.1) + 0.02 * Math.sin(east * 9) ? 3 : 0), intent: onward(PACES.walk) },
  'beside a wall, stopping now and then': { wall: ({ north }) => (north > 0.45 ? 3 : 0), intent: (tick) => ({ forward: tick % 240 < 140 ? PACES.walk : 0, turn: 0 }) },
  'square into a wall': { wall: ({ east }) => (east > 3 ? 5 : 0), intent: onward(PACES.walk, 380) },
  'at a sprint into a wall': { wall: ({ east }) => (east > 8 ? 5 : 0), intent: onward(PACES.sprint, 380) },
  'at a slant into a wall': { wall: ({ east, north }) => (east * 0.8 + north * 0.6 > 3 ? 5 : 0), intent: onward(PACES.walk) },
  'through a passage slimmer than his shoulders': { wall: ({ north }) => (Math.abs(north) > 0.22 ? 3 : 0), intent: onward(PACES.walk) },
  'into a passage that closes in': { wall: ({ east, north }) => (Math.abs(north) > 0.8 - 0.05 * Math.min(12, east) ? 3 : 0), intent: onward(PACES.walk) },
} as const satisfies Record<string, Walk>;

type WalkName = keyof typeof WALKS;

const walkingWith = (touching: Touching, wall: Walk['wall']) => createSimulation(shapedTerrain(wall), ORIGIN, EAST, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, touching);

function filmed({ wall, intent }: Walk): readonly Frame[] {
  const touching = createTouching([createFending(), createBrushing()]);
  const simulation = walkingWith(touching, wall);
  return Array.from({ length: TICKS }, (_, tick) => {
    simulation.step(intent(tick), TICK);
    return { body: simulation.body(), hands: simulation.hands(), held: { L: touching.held('handL'), R: touching.held('handR') } };
  });
}

const FILMS = new Map<WalkName, readonly Frame[]>();

function filmOf(name: WalkName): readonly Frame[] {
  const film = FILMS.get(name) ?? filmed(WALKS[name]);
  FILMS.set(name, film);
  return film;
}

const lying = ({ held }: Frame): readonly (readonly [Side, HeldTouch])[] => SIDES.flatMap((side) => (held[side] !== null && held[side].share >= 1 ? [[side, held[side]] as const] : []));

function depthUnderSkin({ body, hands }: Frame, side: Side, touch: HeldTouch, finger: Finger): number {
  const bones = boneTransforms(body, 0, 0, hands);
  const heights = [0, 1, 2].map((phalanx) => {
    const [across, over, along] = HAND_REST[finger][phalanx + 1]!;
    const tip: Vec3 = [side === 'R' ? across : -across, over, along];
    return metresOver(movedBy(bones[DRAWN_BONES.indexOf(`${finger}${phalanx}${side}` as (typeof DRAWN_BONES)[number])]!, tip), touch) - FINGER_FLESH[finger][phalanx]!;
  });
  return -Math.min(...heights);
}

for (const name of Object.keys(WALKS) as WalkName[]) {
  test(`${name}: nothing above the hips shakes, and no arm is whipped around`, () => {
    const film = filmOf(name).slice(FROM_THE_START);
    const turns = film.slice(1).map((frame, index) => armTurnsBetween(film[index]!, frame, TICK));
    const fastest = Math.max(...turns.flatMap((each) => [...each.values()].map(length)));
    assert.ok(fastest < MOST.armTurn, `an arm turned ${fastest.toFixed(0)} degrees a second`);
    assert.deepEqual(tremblingArms(film.slice(1).map(({ held }, index) => ({ turns: turns[index]!, isTouching: (side) => held[side] !== null }))), []);
    const nods = film.slice(2).flatMap((frame, index) => flickeringJoints(film[index]!.body, film[index + 1]!.body, frame.body, TICK).filter((joint) => TRUNK.test(joint)));
    assert.deepEqual(nods, []);
  });

  test(`${name}: the palm and every finger lie at the stone, and the arm is a person's`, () => {
    const film = filmOf(name);
    const touches = film.flatMap((frame) => lying(frame).map(([side, touch]) => ({ frame, side, touch })));
    assert.ok(touches.length > 60, 'hardly a hand touched the wall');
    const missed = touches.reduce((sum, { touch }) => sum + touch.miss, 0) / touches.length;
    assert.ok(missed < MOST.meanMiss, `hands lay ${(missed * 100).toFixed(1)} cm from where they belong`);
    for (const { frame, side } of touches) {
      const excess = armExcess(armTurns(frame.body, side, frame.hands[side].palm));
      assert.ok(excess.degrees < 0.5, `the ${side} arm turned ${excess.degrees.toFixed(1)} degrees too far`);
    }
    const looked = touches.filter((_, index) => index % 5 === 0);
    const deepest = Math.max(...looked.flatMap(({ frame, side, touch }) => FINGERS.map((finger) => depthUnderSkin(frame, side, touch, finger))));
    assert.ok(deepest < MOST.sinks, `a finger sank ${(deepest * 100).toFixed(1)} cm into the wall`);
  });
}

const purposesOf = (name: WalkName, side: Side): ReadonlySet<Purpose> => new Set(filmOf(name).flatMap(({ held }) => held[side]?.purpose ?? []));

test('beside a wall only the hand next to it goes out, and it only strokes', () => {
  const [near, far] = [purposesOf('beside a wall', 'L'), purposesOf('beside a wall', 'R')].sort((one, other) => other.size - one.size);
  assert.deepEqual([[...near!], [...far!]], [['brush'], []]);
  assert.equal(purposesOf('beside a wall', 'L').size, purposesOf('beside a wall on the other side', 'R').size);
});

test('a stroking hand trails along the wall with him, dragged a little', () => {
  const places = filmOf('beside a wall').flatMap(({ held }) => held.L ?? held.R ?? []).map(({ at }) => at);
  assert.ok(distanceBetween(places.at(-1)!, places[0]!) > 3);
});

test('both hands meet a wall he walks square into, one hand a wall he meets at a slant', () => {
  const fends = (name: WalkName): number => SIDES.filter((side) => purposesOf(name, side).has('fend')).length;
  assert.equal(fends('square into a wall'), 2);
  assert.equal(fends('at a sprint into a wall'), 2);
  assert.equal(fends('at a slant into a wall'), 1);
});

test('hands that fend him off stay where they were put, and come home when he stops pushing', () => {
  const film = filmOf('square into a wall');
  const pushing = film.slice(300, 380).flatMap(({ held }) => (held.L?.purpose === 'fend' ? [held.L.at] : []));
  assert.equal(pushing.length, 80);
  assert.ok(pushing.every((at) => distanceBetween(at, pushing[0]!) < MOST.creeps));
  assert.deepEqual(film.at(-1)!.held, { L: null, R: null });
});

test('the hands are already out when he strikes the wall at a sprint', () => {
  const film = filmOf('at a sprint into a wall');
  const first = film.findIndex(({ held }) => held.L?.purpose === 'fend');
  const met = film.findIndex((_, index) => index > first && first >= 0 && distanceBetween(film[index]!.body.pelvis, film[index - 1]!.body.pelvis) < 0.02);
  assert.ok(first >= 0 && (film[met]!.held.L?.share ?? 0) > 0.8, `the hand was ${((film[met]?.held.L?.share ?? 0) * 100).toFixed(0)}% there`);
});

test('a hand that holds something is left alone', () => {
  const touching = createTouching([createFending(), createBrushing()]);
  const ground = shapedTerrain(WALKS['square into a wall'].wall);
  const simulation = createSimulation(ground, ORIGIN, EAST);
  for (let tick = 0; tick < 300; tick++) simulation.step({ forward: PACES.walk, turn: 0 }, TICK);
  const hands = simulation.hands();
  const busy = { ...hands, L: { ...hands.L, held: 1 }, R: { ...hands.R, held: 0 } };
  for (let tick = 0; tick < 60; tick++) touching.hold({ pose: simulation.body(), hands: busy }, simulation.walker(), { ground, isAble: true }, TICK);
  assert.equal(touching.held('handL'), null);
  assert.notEqual(touching.held('handR'), null);
});

test('keeping and restoring brings back the same hands', () => {
  const touching = createTouching([createFending(), createBrushing()]);
  const simulation = walkingWith(touching, WALKS['beside a wall'].wall);
  const run = (ticks: number): void => {
    for (let tick = 0; tick < ticks; tick++) simulation.step({ forward: PACES.walk, turn: 0 }, TICK);
  };
  run(200);
  const [before, restore] = [[touching.held('handL'), touching.held('handR')], touching.keep()];
  run(60);
  restore();
  assert.deepEqual([touching.held('handL'), touching.held('handR')], before);
  touching.letGo();
  assert.deepEqual([touching.held('handL'), touching.held('handR')], [null, null]);
});

test('a stroking hand looks at the wall', () => {
  const touch = filmOf('beside a wall').flatMap(({ held }) => held.L ?? held.R ?? []).at(-1)!;
  assert.ok(Math.abs(dot(touch.normal, EAST)) < 0.1);
});
