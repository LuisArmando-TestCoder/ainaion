import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWornBody } from '../src/app/worn-body.ts';
import { SIDES, type BodyPose, type Side } from '../src/engine/body/anatomy.ts';
import { armExcess, armTurns } from '../src/engine/body/arm-joints.ts';
import { BODIES, BODY_NAMES, type BodyName } from '../src/engine/body/bodies.ts';
import { FIGURE_BONES } from '../src/engine/body/figure-rig.ts';
import { turnedBy } from '../src/engine/body/hands.ts';
import { createSkinning } from '../src/engine/body/skinning.ts';
import { bentToward } from '../src/engine/body/two-bone.ts';
import { add, distanceBetween, dot, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { mesa, outing, type Outing, STEP, withWingsOpen } from './support/glider-outing.ts';

const ALLOWED = { pastRange: 15, elbowTurned: 30, metresAStep: 0.1 } as const;
const DEGREE = Math.PI / 180;
const PACES = [0, 1.4, 4] as const;

interface Shown {
  readonly fitted: BodyPose;
  readonly drawn: BodyPose;
}

const bendOf = (pose: BodyPose, side: Side): Vec3 => normalize(bentToward(pose[`shoulder${side}`], pose[`elbow${side}`], pose[`wrist${side}`]));

function watchedOn(name: BodyName, out: Outing): () => void {
  const worn = createWornBody();
  const skinning = createSkinning(BODIES[name]);
  const { rest } = BODIES[name];
  worn.wear(name);
  let before: Shown | undefined;
  const shown = (): Shown => {
    const fitted = worn.fitted(out.simulation);
    const transforms = skinning.boneTransforms(fitted, 0, 0, out.simulation.hands());
    const ends = FIGURE_BONES.map((child, bone) => {
      const { rotation, translation } = transforms[bone]!;
      return [child, add(turnedBy(rotation, rest[child]), translation)] as const;
    });
    return { fitted, drawn: { ...fitted, ...Object.fromEntries(ends) } };
  };
  const judge = (side: Side, { fitted, drawn }: Shown): void => {
    const at = `on the ${name} body, arm ${side}, staff at ${out.gliding.carried().toFixed(2)}`;
    const elbowOf = (pose: BodyPose): Vec3 => sub(pose[`elbow${side}`], pose.pelvis);
    const wristAtEase = { palmDown: 0, toPalm: 0, toThumb: 0 };
    const { turn, degrees } = armExcess({ ...armTurns(drawn, side, out.simulation.hands()[side].palm), ...wristAtEase });
    assert.ok(degrees < ALLOWED.pastRange, `${turn} is ${degrees.toFixed(0)} degrees past its range ${at}`);
    const turned = Math.acos(Math.min(1, dot(bendOf(drawn, side), bendOf(fitted, side)))) / DEGREE;
    assert.ok(turned < ALLOWED.elbowTurned, `the elbow points ${turned.toFixed(0)} degrees away from where the pose bends it ${at}`);
    const jump = before ? distanceBetween(elbowOf(drawn), elbowOf(before.drawn)) : 0;
    assert.ok(jump < ALLOWED.metresAStep, `the elbow jumps ${(jump * 100).toFixed(0)} cm in one step ${at}`);
  };
  return () => {
    worn.step(out.simulation, STEP);
    const now = shown();
    for (const side of SIDES) judge(side, now);
    before = now;
  };
}

for (const name of BODY_NAMES) {
  for (const forward of PACES) {
    test(`the ${name} body keeps its shoulders and bends its elbows the right way through every hold of the staff at ${forward} m/s`, () => {
      const out = outing(0.0001, mesa(0));
      const look = watchedOn(name, out);
      const { simulation } = out;
      simulation.turnWings();
      out.until('open', {}, look);
      for (const [turns, stage] of [['turnWings', 'back'], ['turnWings', 'open'], ['turnWings', 'back'], ['turnStaff', 'hand'], ['turnWings', 'open'], ['turnWings', 'back'], ['turnStaff', 'hand'], ['turnStaff', 'back']] as const) {
        simulation[turns]();
        out.until(stage, { forward }, look);
        out.go(0.3, { forward }, look);
      }
    });
  }

  test(`the ${name} body keeps its arms whole in flight, from the leap to the landing`, () => {
    const out = withWingsOpen(40);
    const look = watchedOn(name, out);
    out.until('flying', { forward: 3.3 }, look, 8);
    out.until('back', { flyer: { bank: 0.5, pitch: 0 } }, look, 30);
  });
}
