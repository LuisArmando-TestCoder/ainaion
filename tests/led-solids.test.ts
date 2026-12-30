import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Giant } from '../src/engine/life/giant/pair.ts';
import { distanceBetween, length, scale, type Vec3 } from '../src/engine/math/index.ts';
import { box, createSimulation, createLedBodies, createRigidBodies, giantsAsBodies, type Ground, MATTERS, type RigidBodies, standingBody } from '../src/engine/physics/index.ts';

const FLOOR = 470;
const STEP = 1 / 60;
const LAND: Ground = { under: () => ({ radius: FLOOR }) };
const crate = (rigid: RigidBodies, at: Vec3, layer: 'craft' | 'debris') => rigid.add({ motion: 'dynamic', layer, matter: MATTERS.board, parts: [box([0.3, 0.2, 0.3])], kilograms: 20, at });
const steps = (seconds: number, each: () => void): void => Array.from({ length: Math.round(seconds / STEP) }).forEach(each);

test('what falls on somebody who stands comes to lie beside them, and not inside', () => {
  const rigid = createRigidBodies();
  const { trunk, pose } = { trunk: createLedBodies(), pose: createSimulation(LAND, [0, FLOOR, 0]).body() };
  const id = crate(rigid, [0.05, FLOOR + 3, 0.02], 'craft');
  steps(4, () => {
    trunk.lead(rigid, standingBody(pose), STEP);
    rigid.step(LAND, STEP);
  });
  const { at } = rigid.motion(id);
  assert.ok(length(at) - FLOOR < 0.5, `it hangs at ${length(at) - FLOOR}`);
  assert.ok(Math.hypot(at[0], at[2]) > 0.25, `it lies at ${at}`);
});

test('a giant walks through what is loose and carries it along, and only near the being it is solid', () => {
  const rigid = createRigidBodies();
  const id = crate(rigid, [0, FLOOR + 0.2, 0], 'debris');
  let along = -4;
  const leg = () => [{ from: [along, FLOOR + 12, 0] as Vec3, to: [along, FLOOR + 0.6, 0] as Vec3, fromRadius: 0.6, toRadius: 0.6 }];
  const giants = giantsAsBodies([{ capsules: leg } as unknown as Giant]);
  giants.enter(rigid);
  const walk = (seconds: number, being: Vec3): void => steps(seconds, () => {
    along += 2 * STEP;
    giants.act({ at: being, isLimp: false }, STEP);
    rigid.step(LAND, STEP);
  });
  walk(1, scale([1, 0, 0], FLOOR));
  assert.equal(rigid.awake(), 0);
  walk(3, [3, FLOOR, 3]);
  assert.ok(distanceBetween(rigid.motion(id).at, [0, FLOOR, 0]) > 1, `it lies at ${rigid.motion(id).at}`);
});
