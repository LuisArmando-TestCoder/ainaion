/** @central Any body, not only the two that can be worn. A child, a giant and one with long arms walk the same strides and put their hands against the same walls, each with the lengths of its own limbs. BUILDS makes them by stretching the skeleton, so a new kind of body is one line. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { standingFrame } from '../src/engine/anim/dodging.ts';
import { targetPose } from '../src/engine/anim/gait.ts';
import { type BodyPose, type Build, buildOf, FIGURE, type Joint, PARENT, SIDES } from '../src/engine/body/anatomy.ts';
import { BODIES } from '../src/engine/body/bodies.ts';
import { createFitting } from '../src/engine/body/fitted-body.ts';
import { toWorld } from '../src/engine/body/frames.ts';
import { HAND_SHAPES } from '../src/engine/body/hands.ts';
import { add, distanceBetween, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { BRUSHING, createBrushing } from '../src/engine/physics/brushing.ts';
import { createFending, FENDING } from '../src/engine/physics/fending.ts';
import { createTouching, type Purpose, type TouchingBody, type TouchSource } from '../src/engine/physics/touching.ts';
import { createWalker, type WalkerState } from '../src/engine/physics/walker.ts';
import { createYielding, YIELDING, yieldedTo } from '../src/engine/physics/yielding.ts';
import { EAST, type Local, ORIGIN, shapedTerrain } from './support/terrains.ts';

const TICK = 1 / 60;
const TICKS = 240;
const PHASES = Array.from({ length: 20 }, (_, step) => step / 20);
const MOST = { stretch: 1e-3, offTheGround: 0.03, miss: 0.03 } as const;
const ARMS = /^(elbow|wrist|hand)/;
const LEGS = /^(knee|ankle|toe)/;
const LIMBS = (Object.keys(PARENT) as Joint[]).filter((joint) => ARMS.test(joint) || LEGS.test(joint));

function stretched({ size, arms, legs }: { readonly size: number; readonly arms: number; readonly legs: number }): BodyPose {
  const longer = (joint: Joint): number => size * (ARMS.test(joint) ? arms : LEGS.test(joint) ? legs : 1);
  const placed = (joint: Joint): Vec3 => {
    const parent = PARENT[joint];
    return parent ? add(placed(parent), scale(sub(FIGURE.rest[joint], FIGURE.rest[parent]), longer(joint))) : scale(FIGURE.rest[joint], size);
  };
  const rises = size * FIGURE.limb.ankleHeight - placed('ankleR')[1];
  return Object.fromEntries((Object.keys(PARENT) as Joint[]).map((joint) => [joint, add(placed(joint), [0, rises, 0])])) as BodyPose;
}

const BUILDS: Readonly<Record<string, Build>> = {
  'a child': buildOf(stretched({ size: 0.7, arms: 1, legs: 1 })),
  'a giant': buildOf(stretched({ size: 1.35, arms: 1, legs: 1 })),
  'one with long arms': buildOf(stretched({ size: 1, arms: 1.25, legs: 1 })),
  'one with short legs': buildOf(stretched({ size: 1, arms: 1, legs: 0.8 })),
};

function assertOwnLimbs(pose: BodyPose, { rest }: Build, joints: readonly Joint[]): void {
  for (const joint of joints) {
    const parent = PARENT[joint]!;
    const apart = distanceBetween(pose[joint], pose[parent]) - distanceBetween(rest[joint], rest[parent]);
    assert.ok(Math.abs(apart) < MOST.stretch, `${parent} to ${joint} is off by ${(apart * 100).toFixed(1)} cm`);
  }
}

const wallBeside = (metres: number) => shapedTerrain(({ north }: Local) => (north > metres ? 4 : 0));
const FLAT_LAND = shapedTerrain(() => 0);

function standing({ rest }: Build, walker: WalkerState): BodyPose {
  const frame = standingFrame(walker.position, walker.forward);
  return Object.fromEntries(Object.entries(rest).map(([joint, at]) => [joint, add(walker.position, toWorld(frame, at))])) as unknown as BodyPose;
}

const pushingBeside = (build: Build, purpose: Purpose): TouchSource => ({
  wishes: ({ walker }) => {
    const { up, right, forward } = standingFrame(walker.position, walker.forward);
    const { shoulderR } = build.rest;
    const reach = 0.7 * (build.limb.upperArm + build.limb.forearm);
    const at = add(walker.position, add(scale(up, shoulderR[1] - 0.2 * reach), add(scale(right, shoulderR[0] + reach), scale(forward, 0.2 * reach))));
    return [{ limb: 'handR', at, normal: scale(right, -1), press: 0.5, purpose, fingers: up }];
  },
  carry: () => undefined,
  keep: () => () => undefined,
});

function handHeld(build: Build, source: TouchSource, own: Partial<TouchingBody>): { readonly pose: BodyPose; readonly miss: number } {
  const touching = createTouching([source], own);
  const walker = createWalker(ORIGIN, EAST, FLAT_LAND);
  const hand = { shape: HAND_SHAPES.open, palm: [0, 0, 1] as Vec3, held: 0 };
  const body = { pose: standing(build, walker), hands: { L: hand, R: hand } };
  const held = Array.from({ length: TICKS }, () => touching.hold(body, walker, { ground: FLAT_LAND, isAble: true }, TICK)).at(-1)!;
  return { pose: held.pose, miss: touching.held('handR')?.miss ?? Infinity };
}

for (const [name, build] of Object.entries(BUILDS)) {
  test(`${name} walks on its own legs`, () => {
    const fit = createFitting({ ...BODIES.male, rest: build.rest });
    for (const speed of [0, 1.3, 3]) for (const phase of PHASES) {
      const stride = targetPose(phase, speed);
      const pose = fit(stride, { hands: { L: 0, R: 0 }, feet: 1 });
      assertOwnLimbs(pose, build, LIMBS);
      const lifted = Math.min(...SIDES.map((side) => pose[`ankle${side}`][1])) - build.limb.ankleHeight - (Math.min(...SIDES.map((side) => stride[`ankle${side}`][1])) - FIGURE.limb.ankleHeight);
      assert.ok(Math.abs(lifted) < MOST.offTheGround, `its foot is off by ${(lifted * 100).toFixed(1)} cm at ${speed} m/s`);
    }
  });

  for (const purpose of ['fend', 'brace'] as const) test(`${name} reaches a wall with its own arms to ${purpose}`, () => {
    const { pose, miss } = handHeld(build, pushingBeside(build, purpose), { build });
    assertOwnLimbs(pose, build, ['elbowR', 'wristR', 'handR']);
    assert.ok(miss < MOST.miss, `the palm is ${(miss * 100).toFixed(1)} cm from its place`);
  });
}

test('broad shoulders turn sooner between two walls', () => {
  const gaps = { L: 0.25, R: 0.25 };
  const turned = (build: Build): number => Math.abs(yieldedTo(gaps, 'L', YIELDING, build).twist);
  assert.ok(turned(BUILDS['a giant']!) > turned(FIGURE) && turned(FIGURE) > turned(BUILDS['a child']!));
});

test('one body\'s measures never reach another', () => {
  const ground = wallBeside(0.45);
  const walker = { ...createWalker(ORIGIN, EAST, ground), speed: 1 };
  const pose = standing(FIGURE, walker);
  const shy = createYielding({ ...YIELDING, shiftsMost: 0, bendsMost: 0, slimmest: 1 });
  const usual = createYielding();
  const nearWall = wallBeside(0.25);
  Array.from({ length: TICKS }, () => [shy, usual].forEach((trunk) => trunk.hold(pose, walker, { ground: nearWall, isAble: true, propped: [] }, TICK)));
  assert.equal(shy.posture().shift, 0);
  assert.ok(Math.abs(usual.posture().shift) > 0.02);

  const strokes = (source: TouchSource): boolean => {
    const touching = createTouching([source]);
    const hand = { shape: HAND_SHAPES.open, palm: [0, 0, 1] as Vec3, held: 0 };
    Array.from({ length: TICKS }, () => touching.hold({ pose, hands: { L: hand, R: hand } }, walker, { ground, isAble: true }, TICK));
    return SIDES.some((side) => touching.held(`hand${side}`) !== null);
  };
  assert.ok(!strokes(createBrushing({ ...BRUSHING, reach: { starts: 0.1, keeps: 0.1 } })));
  assert.ok(strokes(createBrushing()));

  const facing = { ...createWalker(ORIGIN, EAST, ground), speed: 1.3 };
  const ahead = shapedTerrain(({ east }: Local) => (east > 0.6 ? 4 : 0));
  const fends = (source: TouchSource): boolean => {
    const touching = createTouching([source]);
    const hand = { shape: HAND_SHAPES.open, palm: [0, 0, 1] as Vec3, held: 0 };
    touching.hold({ pose, hands: { L: hand, R: hand } }, facing, { ground: ahead, isAble: true }, TICK);
    return SIDES.some((side) => touching.held(`hand${side}`) !== null);
  };
  assert.ok(!fends(createFending({ ...FENDING, sees: { ...FENDING.sees, slowest: 2 } })));
  assert.ok(fends(createFending()));
});
