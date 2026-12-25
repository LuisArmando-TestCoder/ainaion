/** @central No limb may flicker: across every way the being moves, and every passage from one to another, each drawn bone turns only a little between two frames. A knee, ankle or wrist that flips over shows here as a leap. `BIGGEST_TURN` is in degrees a frame; add new movements to MOVEMENTS. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIGURE_BONES } from '../src/engine/body/figure-rig.ts';
import { boneTransforms, type BoneTransform } from '../src/engine/body/skinning.ts';
import { swimPose } from '../src/engine/anim/swim.ts';
import { JOINT_LIMITS, limitExcess } from '../src/engine/body/joint-limits.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { PACES, type Ground, type WalkerIntent } from '../src/engine/physics/walker.ts';
import { PLANET, TERRAIN } from '../src/engine/world/terrain-params.ts';
import { FLAT } from './support/terrains.ts';

const STEP = 1 / 60;
const FRAMES = 600;
const SETTLED_AFTER = 30;
const SEA = PLANET.radius + TERRAIN.seaLevel;
const BIGGEST_TURN = { calm: 18, brisk: 45, somersault: 85 } as const;
const POOL: Ground = { under: () => ({ radius: SEA - 5 }), sea: SEA };
const BEACH: Ground = { under: (direction) => ({ radius: SEA + 1 - Math.max(0, Math.min(4, (direction[0] * SEA - 6) * 0.2)) }), sea: SEA };

interface Movement {
  readonly name: string;
  readonly ground: Ground;
  readonly pace: keyof typeof BIGGEST_TURN;
  readonly frames?: number;
  readonly intent: (frame: number) => WalkerIntent;
}

const MOVEMENTS: readonly Movement[] = [
  { name: 'stand', ground: FLAT, pace: 'calm', intent: () => ({ forward: 0, turn: 0 }) },
  { name: 'walk', ground: FLAT, pace: 'calm', intent: () => ({ forward: PACES.walk, turn: 0 }) },
  { name: 'jog', ground: FLAT, pace: 'calm', intent: () => ({ forward: PACES.jog, turn: 0 }) },
  { name: 'sprint', ground: FLAT, pace: 'brisk', intent: () => ({ forward: PACES.sprint, turn: 0 }) },
  { name: 'sharp turns', ground: FLAT, pace: 'brisk', intent: (frame) => ({ forward: PACES.jog, turn: frame % 120 < 60 ? 2 : -2 }) },
  { name: 'stop and go', ground: FLAT, pace: 'brisk', intent: (frame) => ({ forward: frame % 90 < 45 ? PACES.sprint : 0, turn: 0 }) },
  { name: 'backward', ground: FLAT, pace: 'brisk', intent: () => ({ forward: -1, turn: 0.5 }) },
  { name: 'slide', ground: FLAT, pace: 'brisk', intent: (frame) => ({ forward: PACES.sprint, turn: 0, slide: frame % 150 > 90 }) },
  { name: 'jump', ground: FLAT, pace: 'brisk', intent: (frame) => ({ forward: PACES.jog, turn: 0, jump: frame % 80 < 4 }) },
  { name: 'jump out of a landing roll', ground: FLAT, pace: 'somersault', intent: (frame) => ({ forward: PACES.sprint, turn: 0, jump: frame % 35 < 4 }) },
  { name: 'bullet jump', ground: FLAT, pace: 'somersault', intent: (frame) => ({ forward: PACES.sprint, turn: 0, slide: frame % 120 > 60 && frame % 120 < 80, jump: frame % 120 > 70 && frame % 120 < 74 }) },
  { name: 'swim', ground: POOL, pace: 'calm', intent: () => ({ forward: 1, turn: 0 }) },
  { name: 'tread water', ground: POOL, pace: 'calm', intent: () => ({ forward: 0, turn: 0 }) },
  { name: 'turn while swimming', ground: POOL, pace: 'calm', intent: (frame) => ({ forward: 1, turn: frame % 120 < 60 ? 2 : -2 }) },
  { name: 'stop and go while swimming', ground: POOL, pace: 'calm', intent: (frame) => ({ forward: frame % 90 < 45 ? PACES.jog : 0, turn: 0 }) },
  { name: 'walk into the sea, turn and walk out', ground: BEACH, pace: 'brisk', frames: 1800, intent: (frame) => ({ forward: PACES.jog, turn: frame > 700 && frame < 760 ? 3.2 : 0 }) },
];

function turnBetween(before: BoneTransform, after: BoneTransform): number {
  const trace = before.rotation.reduce((sum, value, cell) => sum + value * after.rotation[cell]!, 0);
  return (Math.acos(Math.max(-1, Math.min(1, (trace - 1) / 2))) * 180) / Math.PI;
}

MOVEMENTS.forEach(({ name, ground, pace, frames = FRAMES, intent }) => {
  test(`${name}: no bone leaps between two frames`, () => {
    const simulation = createSimulation(ground, [0, 0, 1], [1, 0, 0]);
    let before = boneTransforms(simulation.body());
    let worst = { bone: '', degrees: 0, frame: 0 };
    for (let frame = 0; frame < frames; frame++) {
      simulation.step(intent(frame), STEP);
      const now = boneTransforms(simulation.body());
      if (frame > SETTLED_AFTER) {
        FIGURE_BONES.forEach((bone, index) => {
          const degrees = turnBetween(before[index]!, now[index]!);
          if (degrees > worst.degrees) worst = { bone, degrees, frame };
        });
      }
      before = now;
    }
    assert.ok(worst.degrees < BIGGEST_TURN[pace], `the bone to ${worst.bone} turned ${worst.degrees.toFixed(0)} degrees in one frame, at frame ${worst.frame}`);
  });
});

test('the swimming leg asks for nothing a real leg cannot do', () => {
  const legs = JOINT_LIMITS.filter((limit) => /^(hip|knee|ankle)/.test(limit.pivot));
  for (let phase = 0; phase < 1; phase += 0.01) {
    legs.forEach((limit) => assert.ok(limitExcess(swimPose(phase), limit) < 0.01, `${limit.pivot} is out of range at phase ${phase.toFixed(2)}`));
  }
});
