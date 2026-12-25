import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BONES, CONTACT_RADIUS, JOINTS, REST_POSE, type BodyPose } from '../src/engine/body/anatomy.ts';
import { frameOf } from '../src/engine/body/frames.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { add, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { worldTarget } from '../src/engine/physics/posture.ts';
import { createRagdoll, stepRagdoll, type Impact } from '../src/engine/physics/ragdoll.ts';
import { createSimulation, planetGround } from '../src/engine/physics/simulation.ts';
import { createWalker, stepWalker, type Ground } from '../src/engine/physics/walker.ts';
import { roomAround } from '../src/engine/physics/walls.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';

const STEP = 1 / 60;
const RADIUS = 100;
const START: Vec3 = [0, 0, 1];
const EAST: Vec3 = [1, 0, 0];

function incline(degrees: number): Ground {
  const rise = Math.tan((degrees * Math.PI) / 180) * RADIUS;
  return { under: (direction) => ({ radius: RADIUS + rise * direction[0] }) };
}

interface Run {
  readonly worstLimit: number;
  readonly deepest: number;
  readonly worstStretch: number;
  readonly lowestUpright: number;
  readonly impacts: Impact[];
  readonly final: BodyPose;
}

function walk(ground: Ground, seconds: number): Run {
  let walker = createWalker(START, EAST, ground);
  let target = worldTarget(walker, ground);
  let ragdoll = createRagdoll(target);
  const restLengths = BONES.map(([a, b]) => length(sub(REST_POSE[b], REST_POSE[a])));
  const run = { worstLimit: 0, deepest: 0, worstStretch: 0, lowestUpright: 1, impacts: [] as Impact[] };
  for (let t = 0; t < seconds; t += STEP) {
    walker = stepWalker(walker, { forward: 1, turn: 0 }, STEP, ground).state;
    const next = worldTarget(walker, ground);
    const step = stepRagdoll(ragdoll, target, next, STEP, roomAround(ground, walker));
    target = next;
    ragdoll = step.state;
    run.impacts.push(...step.impacts);
    const pose = ragdoll.pose;
    run.worstLimit = Math.max(run.worstLimit, worstExcess(pose).degrees);
    JOINTS.forEach((joint) => {
      const floor = ground.under(normalize(pose[joint])).radius + CONTACT_RADIUS[joint];
      run.deepest = Math.max(run.deepest, floor - length(pose[joint]));
    });
    BONES.forEach(([a, b], index) => {
      run.worstStretch = Math.max(run.worstStretch, Math.abs(length(sub(pose[b], pose[a])) / restLengths[index]! - 1));
    });
    run.lowestUpright = Math.min(run.lowestUpright, dot(normalize(sub(pose.neck, pose.pelvis)), normalize(pose.pelvis)));
  }
  return { ...run, final: ragdoll.pose };
}

for (const degrees of [-25, -10, 0, 10, 25]) {
  test(`walking a ${degrees} degree slope keeps the body upright, jointed, unstretched and above the sand`, () => {
    const run = walk(incline(degrees), 6);
    assert.ok(run.worstLimit < 1, `a joint went ${run.worstLimit.toFixed(2)} degrees past its limit`);
    assert.ok(run.deepest < 1e-6, `a body part sank ${run.deepest} m into the ground`);
    assert.ok(run.worstStretch < 0.03, `a bone stretched by ${(run.worstStretch * 100).toFixed(1)}%`);
    assert.ok(run.lowestUpright > Math.cos((35 * Math.PI) / 180), `torso tipped to ${((Math.acos(run.lowestUpright) * 180) / Math.PI).toFixed(1)} degrees`);
  });
}

test('the same inputs replay to the same body, bit for bit', () => {
  const a = walk(incline(10), 2).final;
  const b = walk(incline(10), 2).final;
  JOINTS.forEach((joint) => assert.deepEqual(a[joint], b[joint]));
});

test('feet land with an impact, and a fall lands harder than a step', () => {
  const steps = walk(incline(0), 4).impacts;
  assert.ok(steps.some((impact) => impact.joint.startsWith('toe') || impact.joint.startsWith('ankle')));
  const ground = incline(0);
  const walker = createWalker(START, EAST, ground);
  const standing = worldTarget(walker, ground);
  const lifted = Object.fromEntries(JOINTS.map((joint) => [joint, add(standing[joint], scale(START, 1.2))])) as BodyPose;
  let ragdoll = createRagdoll(lifted);
  let hardest = 0;
  for (let i = 0; i < 90; i++) {
    const step = stepRagdoll(ragdoll, standing, standing, STEP, roomAround(ground, walker));
    ragdoll = step.state;
    step.impacts.forEach((impact) => (hardest = Math.max(hardest, impact.speed)));
  }
  const strongestStep = Math.max(...steps.map((impact) => impact.speed));
  assert.ok(hardest > strongestStep, `fall ${hardest.toFixed(2)} m/s vs step ${strongestStep.toFixed(2)} m/s`);
});

test('the body walks the real planet without sinking into it', () => {
  const simulation = createSimulation(planetGround(buildPlanet(7)));
  for (let i = 0; i < 300; i++) simulation.step({ forward: 1, turn: 0.2 }, STEP);
  const pose = simulation.body();
  JOINTS.forEach((joint) => {
    const floor = simulation.ground.under(normalize(pose[joint])).radius + CONTACT_RADIUS[joint];
    assert.ok(length(pose[joint]) >= floor - 1e-6, `${joint} is inside the sand`);
  });
  assert.ok(length(sub(pose.head, simulation.walker().position)) > 1.3);
});

test('the body faces the way the walker walks, without being mirrored', () => {
  const ground = incline(0);
  const walker = createWalker(START, EAST, ground);
  const frame = frameOf(worldTarget(walker, ground), 'pelvis');
  assert.ok(dot(frame.forward, walker.forward) > 0.95);
  assert.ok(dot(frame.up, normalize(walker.position)) > 0.9);
});

const GAITS = [
  { name: 'forward', intent: { forward: 1, turn: 0 } },
  { name: 'backward', intent: { forward: -1, turn: 0 } },
  { name: 'turning', intent: { forward: 1, turn: 0.7 } },
  { name: 'backing round a turn', intent: { forward: -1, turn: -0.7 } },
] as const;

for (const { name, intent } of GAITS) test(`walking ${name}, every touchdown leaves a print under the real foot, alternating left and right`, () => {
  const simulation = createSimulation(planetGround(buildPlanet(7)));
  const sides: number[] = [];
  let seen = 0;
  for (let i = 0; i < 360; i++) {
    simulation.step(intent, STEP);
    const prints = simulation.footprints.at(simulation.seconds());
    if (prints.length === seen) continue;
    const pose = simulation.body();
    prints.slice(seen).forEach((print) => {
      const { side } = print;
      const foot = side > 0 ? pose.ankleR : pose.ankleL;
      const up = normalize(foot);
      const offset = sub(print.position, foot);
      const flat = length(sub(offset, scale(up, dot(offset, up))));
      assert.ok(flat < 0.12, `print is ${flat.toFixed(3)} m from the ${side > 0 ? 'right' : 'left'} foot`);
      sides.push(side);
    });
    seen = prints.length;
  }
  assert.ok(sides.length >= 5, `only ${sides.length} prints`);
  sides.slice(1).forEach((side, index) => assert.notEqual(side, sides[index], 'two prints in a row from the same foot'));
});
