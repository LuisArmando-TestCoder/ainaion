/** @central Holds that whoever crashes into a tree may lie against it at little cost: a limb that has hardly moved asks nothing again, so the questions a step asks fall as the body comes to rest. Before, every step asked as much as the first, and the pictures fell to five a second. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type BodyPose, JOINTS, REST_POSE } from '../src/engine/body/anatomy.ts';
import { add, length, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { createForestFlesh } from '../src/engine/mesh/index.ts';
import { createLimpBody } from '../src/engine/physics/limp-body.ts';
import { createRigidBodies } from '../src/engine/physics/rigid-bodies.ts';
import { solidIn } from '../src/engine/physics/surface.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import type { PlantedTree } from '../src/engine/world/forest.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const STEPS = 120;
const R = PLANET.radius;
const TREE: PlantedTree = { kind: 'umbrella', variant: 3, foot: [0, R, 0], up: [0, 1, 0], ahead: [0.6, 0, 0.8], size: 1.1, wide: 1.1, own: 0.5, lies: [0.1, -0.05] };
const MOST_ASKED = { inAFall: 1800, lying: 1300 };

const eachJoint = (make: (at: Vec3) => Vec3): BodyPose => Object.fromEntries(JOINTS.map((joint) => [joint, make(REST_POSE[joint])])) as BodyPose;
const mean = (counts: readonly number[]): number => counts.reduce((sum, count) => sum + count, 0) / counts.length;

test('a body thrown into a tree asks less and less as it comes to rest, and ends outside the wood', () => {
  let [asked, seconds] = [0, 0];
  const near = [TREE];
  const flesh = createForestFlesh({ near: () => near }, 7, { over: () => [6, 0, 2], seconds: () => seconds });
  const land: Ground = {
    under: () => ({ radius: R }),
    wood: { isPost: () => false, holds: (at) => { asked += 1; return flesh.holds(at); } },
    freeAt: (at, within) => { asked += 1; return flesh.freeAt(at, within); },
  };
  const solid = solidIn(land);
  const ground: Ground = { ...land, isSolid: (at) => solid(at) };
  const rigid = createRigidBodies();
  const limp = createLimpBody(rigid);
  limp.begin(eachJoint((at) => add(at, [-2.5, R + 0.6, 0])), eachJoint(() => scale([1, 0, 0], 9)));
  const counts = Array.from({ length: STEPS }, () => {
    asked = 0;
    seconds += STEP;
    limp.feel(ground);
    limp.follow(rigid.step(ground, STEP));
    return asked;
  });
  const { pelvis, head } = limp.now().pose;
  assert.ok(pelvis[0] < 0 && [pelvis, head].every((at) => length(at) > R && !flesh.holds(at)), `came to rest at ${pelvis.join()}`);
  assert.ok(mean(counts) < MOST_ASKED.inAFall, `${mean(counts)} questions a step`);
  assert.ok(mean(counts.slice(-STEPS / 3)) < MOST_ASKED.lying, `${mean(counts.slice(-STEPS / 3))} questions a step while lying`);
});
