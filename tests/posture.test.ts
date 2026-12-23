import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STANCE_FRACTION } from '../src/engine/anim/gait.ts';
import { JOINTS, REST_POSE, SIDES, type BodyPose } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { readPosture, type PostureReading } from '../src/engine/body/posture-reading.ts';
import { dot, length, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import { upOf, type Ground, type WalkerIntent } from '../src/engine/physics/walker.ts';

const STEP = 1 / 60;
const RADIUS = 100;
const START: Vec3 = [0, 0, 1];
const EAST: Vec3 = [1, 0, 0];
const SETTLE_SECONDS = 1.5;

function incline(degrees: number): Ground {
  const rise = Math.tan((degrees * Math.PI) / 180) * RADIUS;
  return { under: (direction) => ({ radius: RADIUS + rise * direction[0] }) };
}

interface Bounds {
  readonly trunkPitch: readonly [number, number];
  readonly trunkRoll: number;
  readonly lowestHips: number;
  readonly midStanceKnee: number;
}

interface Scenario {
  readonly name: string;
  readonly degrees: number;
  readonly seconds: number;
  readonly intent: (seconds: number) => WalkerIntent;
  readonly bounds: Bounds;
}

const AUTHORED = readPosture(REST_POSE, [0, 1, 0], [0, 0, 1], 0);

const LEVEL: Bounds = { trunkPitch: [-8, 12], trunkRoll: 8, lowestHips: 0.88, midStanceKnee: 18 };
const SLOPED: Bounds = { trunkPitch: [-10, 16], trunkRoll: 8, lowestHips: 0.84, midStanceKnee: 35 };
const HEEL_LIFTS_EARLY_DOWNHILL: Bounds = { ...SLOPED, midStanceKnee: 45 };
const FIRST_STEP_FROM_REST: Bounds = { ...LEVEL, midStanceKnee: 32 };

const SCENARIOS: readonly Scenario[] = [
  { name: 'walking on level sand', degrees: 0, seconds: 8, intent: () => ({ forward: 1, turn: 0 }), bounds: LEVEL },
  { name: 'walking up a 10 degree dune', degrees: 10, seconds: 8, intent: () => ({ forward: 1, turn: 0 }), bounds: SLOPED },
  { name: 'walking down a 10 degree dune', degrees: -10, seconds: 8, intent: () => ({ forward: 1, turn: 0 }), bounds: HEEL_LIFTS_EARLY_DOWNHILL },
  { name: 'walking in a tight circle', degrees: 0, seconds: 8, intent: () => ({ forward: 1, turn: 0.8 }), bounds: { ...LEVEL, trunkRoll: 22, midStanceKnee: 27 } },
  { name: 'walking backward', degrees: 0, seconds: 8, intent: () => ({ forward: -1, turn: 0 }), bounds: { ...LEVEL, lowestHips: 0.85, midStanceKnee: 25 } },
  { name: 'starting, stopping and starting again', degrees: 0, seconds: 9, intent: (t) => ({ forward: Math.floor(t / 3) % 2 === 0 ? 1 : 0, turn: 0 }), bounds: FIRST_STEP_FROM_REST },
  { name: 'standing idle', degrees: 0, seconds: 12, intent: () => ({ forward: 0, turn: 0 }), bounds: LEVEL },
];

function reading(simulation: Simulation): PostureReading {
  const walker = simulation.walker();
  const up = upOf(walker);
  return readPosture(simulation.body(), up, walker.forward, simulation.ground.under(up).radius);
}

function legPhase(simulation: Simulation, side: 'L' | 'R'): number {
  const phase = simulation.walker().phase + (side === 'R' ? 0.5 : 0);
  return phase - Math.floor(phase);
}

function run(scenario: Scenario, inspect: (simulation: Simulation, seconds: number) => void): void {
  const simulation = createSimulation(incline(scenario.degrees), START, EAST);
  for (let t = 0; t < scenario.seconds; t += STEP) {
    simulation.step(scenario.intent(t), STEP);
    if (t >= SETTLE_SECONDS) inspect(simulation, t);
  }
}

for (const scenario of SCENARIOS) {
  test(`${scenario.name}: every step stays upright, tall, relaxed and within joint limits`, () => {
    run(scenario, (simulation, t) => {
      const at = `at ${t.toFixed(2)} s`;
      const posture = reading(simulation);
      const [lowPitch, highPitch] = scenario.bounds.trunkPitch;
      const pitch = posture.trunkPitch - AUTHORED.trunkPitch;
      assert.ok(pitch > lowPitch && pitch < highPitch, `trunk pitched ${pitch.toFixed(1)} degrees from the model's stance ${at}`);
      assert.ok(Math.abs(posture.trunkRoll) < scenario.bounds.trunkRoll, `trunk rolled ${posture.trunkRoll.toFixed(1)} degrees ${at}`);
      const nod = posture.headPitch - AUTHORED.headPitch;
      assert.ok(Math.abs(nod) < 20, `head nodded ${nod.toFixed(1)} degrees from the model's stance ${at}`);
      const height = posture.hipHeight / AUTHORED.hipHeight;
      assert.ok(height > scenario.bounds.lowestHips, `hips sank to ${(height * 100).toFixed(0)}% of the model's standing height ${at}`);
      SIDES.forEach((side) => {
        const reach = posture.handForward[side] - AUTHORED.handForward[side];
        assert.ok(Math.abs(reach) < 0.35, `${side} hand ${reach.toFixed(2)} m off its resting place ${at}`);
        assert.ok(posture.handDrop[side] > AUTHORED.handDrop[side] * 0.72, `${side} hand raised to ${posture.handDrop[side].toFixed(2)} m below its shoulder ${at}`);
        const s = legPhase(simulation, side);
        const speed = simulation.walker().speed;
        const intoStance = speed > 0 ? s / STANCE_FRACTION : 1 - s / STANCE_FRACTION;
        const midStance = Math.abs(speed) > 0.5 && intoStance > 0.45 && intoStance < 0.67;
        if (midStance) assert.ok(posture.kneeBend[side] - AUTHORED.kneeBend[side] < scenario.bounds.midStanceKnee, `${side} knee bent ${(posture.kneeBend[side] - AUTHORED.kneeBend[side]).toFixed(0)} degrees past the model's stance at mid-stance ${at}`);
      });
      const worst = worstExcess(simulation.body());
      assert.ok(worst.degrees < 1, `${worst.limit.pivot} ${worst.degrees.toFixed(2)} degrees past its limit ${at}`);
    });
  });
}

const IDLE = SCENARIOS.find((scenario) => scenario.name === 'standing idle')!;

test('standing idle, the feet stay planted while the body keeps breathing and shifting', () => {
  let planted: BodyPose | undefined;
  let window: BodyPose | undefined;
  let windowStart = 0;
  let quietestWindow = Infinity;
  let worstSlide = 0;
  run(IDLE, (simulation, t) => {
    const pose = simulation.body();
    planted ??= pose;
    if (!window) {
      window = pose;
      windowStart = t;
    }
    SIDES.forEach((side) => {
      worstSlide = Math.max(worstSlide, length(sub(pose[`ankle${side}`], planted![`ankle${side}`])), length(sub(pose[`toe${side}`], planted![`toe${side}`])));
    });
    if (t - windowStart >= 1) {
      quietestWindow = Math.min(quietestWindow, Math.max(...JOINTS.map((joint) => length(sub(pose[joint], window![joint])))));
      window = pose;
      windowStart = t;
    }
  });
  assert.ok(worstSlide < 0.01, `a foot slid ${(worstSlide * 100).toFixed(1)} cm while idle`);
  assert.ok(quietestWindow > 0.003, `the body froze: at most ${(quietestWindow * 1000).toFixed(1)} mm of motion in a second`);
});

test('standing idle sways the weight from one foot to the other', () => {
  const sway: number[] = [];
  run(IDLE, (simulation) => {
    const pose = simulation.body();
    const right = normalize(sub(pose.toeR, pose.toeL));
    sway.push(dot(sub(pose.pelvis, simulation.walker().position), right));
  });
  const range = Math.max(...sway) - Math.min(...sway);
  assert.ok(range > 0.02 && range < 0.09, `hips swayed ${(range * 100).toFixed(1)} cm side to side`);
});

test('with the coat off, the arms hang beside the legs instead of being held out for a coat that is not there', () => {
  const handsApart = (wearsCoat: boolean): number => {
    const simulation = createSimulation(incline(0), START, EAST);
    simulation.wearCoat(wearsCoat);
    for (let t = 0; t < SETTLE_SECONDS * 2; t += STEP) simulation.step(SCENARIOS[0]!.intent(t), STEP);
    const body = simulation.body();
    return Math.hypot(body.wristL[0] - body.wristR[0], body.wristL[1] - body.wristR[1], body.wristL[2] - body.wristR[2]);
  };
  assert.ok(handsApart(false) < handsApart(true) - 0.02, `bare ${handsApart(false).toFixed(3)} m, coated ${handsApart(true).toFixed(3)} m`);
});
