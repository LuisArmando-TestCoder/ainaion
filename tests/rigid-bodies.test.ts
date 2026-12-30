/** @central Holds what every rigid body owes the world: it comes to rest on the ground and sleeps, never passes through it, stands on others, hangs together at its joints until more pulls than they bear, keeps its spin in empty air, and can be put back exactly as it was. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { rotateByQuaternion } from '../src/engine/math/dual-quaternion.ts';
import { NO_TURN, turnAbout, undone } from '../src/engine/math/quaternion.ts';
import { add, distanceBetween, length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { ball, type BodyId, type BodyPlan, box, capsule, coneJoint, createRigidWorld, hingeJoint, type RigidStep, type RigidWorld } from '../src/engine/physics/rigid/index.ts';
import { shoveOn } from '../src/engine/physics/loose-board.ts';
import { landOfFloor, landOfSolid } from '../src/engine/physics/rigid-land.ts';
import { ledCompany } from '../src/engine/physics/led-bodies.ts';
import { createRigidBodies, MATTERS, RIGID_KINDS, RIGID_LAYERS, type RigidKind, type RigidLayer } from '../src/engine/physics/rigid-bodies.ts';

type World = RigidWorld<RigidLayer>;
type Plan = BodyPlan<RigidLayer>;

const FLOOR = 420;
const STEP = 1 / 60;
const over = (height: number): Vec3 => [0, FLOOR + height, 0];
const heightOf = (world: World, id: BodyId): number => length(world.motion(id).at) - FLOOR;
const worldOn = (land = landOfFloor(() => FLOOR)): World => createRigidWorld<RigidLayer>({ pullAt: (at) => scale(normalize(at), -9.8), land, meets: (one, other) => RIGID_LAYERS[one].includes(other) });

function run(world: World, seconds: number, look: (step: RigidStep) => void = () => {}): void {
  for (let step = 0; step < seconds / STEP; step++) look(world.step(STEP));
}

const board = (at: Vec3, more: Partial<Plan> = {}): Plan => ({ motion: 'dynamic', layer: 'debris', matter: MATTERS.board, parts: [box([0.75, 0.025, 0.14])], kilograms: 11, drag: { through: 0.12, turning: 0.9, touching: 2.2 }, at, ...more });
const stone = (at: Vec3, more: Partial<Plan> = {}): Plan => ({ motion: 'dynamic', layer: 'bulk', matter: MATTERS.stone, parts: [box([0.3, 0.3, 0.3])], kilograms: 60, at, ...more });

function boatWithOar(world: World, at: Vec3): { readonly boat: BodyId; readonly oar: BodyId; readonly lock: Vec3 } {
  const lock: Vec3 = [0.74, 0.5, -0.2];
  const boat = world.add({ motion: 'dynamic', layer: 'craft', matter: MATTERS.hull, parts: [box([0.62, 0.25, 1.9])], kilograms: 110, drag: { through: 0.05, turning: 0.3, touching: 0.8 }, at });
  const oar = world.add({ motion: 'dynamic', layer: 'part', matter: MATTERS.oar, parts: [capsule([-0.6, 0, 0], [1.6, 0, 0], 0.03)], kilograms: 3.2, drag: { through: 0.2, turning: 0.5, touching: 1 }, at: add(at, lock) });
  world.join(coneJoint({ one: boat, other: oar, at: add(at, lock), axis: [1, 0, 0] }, 1.1, [-1.5, 1.5]));
  return { boat, oar, lock };
}

test('a board that falls comes to lie flat on the ground, sleeps, and is heard', () => {
  const world = worldOn();
  const id = world.add(board(over(3), { turn: turnAbout(normalize([1, 0.4, 0.7]), 1.1), spin: [1, 2, 0] }));
  let heard = 0;
  run(world, 6, ({ impacts }) => (heard += impacts.length));
  assert.ok(world.isAsleep(id) && heard > 0);
  assert.ok(Math.abs(heightOf(world, id) - 0.025) < 0.01);
});

test('a board stays on a slope that wood holds on, and slides down a steeper one', () => {
  const slid = [0.45, 0.8].map((slope) => {
    const world = worldOn(landOfFloor((at) => FLOOR + slope * normalize(at)[0] * FLOOR));
    const id = world.add(board(over(0.5)));
    run(world, 5);
    return Math.abs(world.motion(id).at[0]);
  });
  assert.ok(slid[0]! < 0.2 && slid[1]! > 1, `they slid ${slid.join(' and ')} m`);
});

test('six stones stand on one another and sleep', () => {
  const world = worldOn();
  const pile = Array.from({ length: 6 }, (_, index) => world.add(stone([0.02 * index, FLOOR + 0.31 + index * 0.62, 0])));
  run(world, 6);
  assert.equal(world.awake(), 0);
  pile.forEach((id, index) => assert.ok(Math.abs(heightOf(world, id) - (0.3 + index * 0.6)) < 0.06));
});

test('nothing is fast enough to pass through the ground', () => {
  const world = worldOn();
  const id = world.add(stone(over(300), { parts: [ball([0, 0, 0], 0.2)], velocity: [0, -110, 0] }));
  let lowest = Infinity;
  run(world, 4, () => (lowest = Math.min(lowest, heightOf(world, id))));
  assert.ok(lowest > 0.15, `it sank to ${lowest} m`);
});

test('a wall of solid stone stops what flies at it', () => {
  const world = worldOn(landOfSolid((at) => at[0] > 6 || length(at) < FLOOR));
  const id = world.add(stone(over(1), { velocity: [9, 0, 0] }));
  let farthest = 0;
  run(world, 4, () => (farthest = Math.max(farthest, world.motion(id).at[0])));
  assert.ok(farthest > 5 && farthest < 5.9, `it came to ${farthest} m`);
});

test('a body that tumbles in empty air keeps its whole spin', () => {
  const half: Vec3 = [0.75, 0.025, 0.14];
  const world = worldOn(landOfFloor(() => 1));
  const id = world.add(board(over(900), { drag: { through: 0, turning: 0, touching: 0 }, spin: [0.1, 6, 0.2] }));
  const momentum = (): number => {
    const { turn, spin } = world.motion(id);
    const [x, y, z] = rotateByQuaternion(undone(turn), spin);
    const [wide, high, deep] = half.map((metres) => metres * metres) as [number, number, number];
    return length([x * (high + deep), y * (wide + deep), z * (wide + high)]);
  };
  const atFirst = momentum();
  run(world, 5);
  assert.ok(Math.abs(momentum() / atFirst - 1) < 0.01);
});

test('an oar stays in its lock while the boat crashes', () => {
  const world = worldOn();
  const { boat, oar, lock } = boatWithOar(world, over(25));
  let worst = 0;
  run(world, 8, () => {
    const { at, turn } = world.motion(boat);
    worst = Math.max(worst, distanceBetween(add(at, rotateByQuaternion(turn, lock)), world.motion(oar).at));
  });
  assert.ok(worst < 0.15, `it left its lock by ${worst} m`);
  assert.equal(world.awake(), 0);
});

test('a joint breaks once more pulls at it than it bears', () => {
  const broken = [3000, Infinity].map((bears) => {
    const world = worldOn();
    const [one, other] = [world.add(stone(over(20))), world.add(stone([0.7, FLOOR + 20, 0]))];
    world.join({ ...hingeJoint({ one, other, at: [0.35, FLOOR + 20, 0], axis: [0, 0, 1] }, [-1, 1]), bears });
    let count = 0;
    run(world, 4, (step) => (count += step.broken.length));
    return count;
  });
  assert.deepEqual(broken, [1, 0]);
});

test('a led body carries what lies on it', () => {
  const world = worldOn();
  const lift = world.add(stone(over(1), { motion: 'kinematic', parts: [box([1, 0.1, 1])] }));
  const load = world.add(stone(over(1.35), { parts: [box([0.2, 0.2, 0.2])] }));
  let height = 1;
  run(world, 4, () => world.lead(lift, { at: over((height += STEP / 2)), turn: NO_TURN }, STEP));
  assert.ok(Math.abs(heightOf(world, load) - heightOf(world, lift) - 0.3) < 0.03);
});

test('a world that is put back falls the same way again', () => {
  const world = worldOn();
  const { boat } = boatWithOar(world, over(10));
  run(world, 1);
  const back = world.keep();
  run(world, 3);
  const first = world.motion(boat);
  back();
  run(world, 3);
  assert.deepEqual(world.motion(boat), first);
});

test('a foot that shoves a board does not whirl it', () => {
  const half: Vec3 = [0.75, 0.025, 0.14];
  const world = worldOn();
  const id = world.add(board(over(0.03)));
  const shoved = shoveOn(world.motion(id), half, { from: [0.2, FLOOR + 0.05, -0.17], velocity: [0, 0, 4], radius: 0.08 });
  assert.ok(shoved && world.quicken(id, shoved.at, shoved.toward, shoved.speed));
  let fastest = 0;
  run(world, 3, () => (fastest = Math.max(fastest, length(world.motion(id).spin))));
  assert.ok(fastest < 8, `it whirled with ${fastest} radians a second`);
});

test('two joined bodies pass through each other unless their joint says they touch', () => {
  const heard = [false, true].map((touch) => {
    const world = worldOn();
    const one = world.add(stone(over(20), { layer: 'craft' }));
    const other = world.add(stone([0, FLOOR + 21, 0], { layer: 'part', parts: [capsule([0, 0, 0], [1.6, 0, 0], 0.05)], kilograms: 4 }));
    world.join({ ...coneJoint({ one, other, at: [0, FLOOR + 21, 0], axis: [1, 0, 0] }, 3, [-Infinity, Infinity]), touch });
    world.strike(other, [0, 0, 0.001]);
    world.quicken(one, over(20.3), [0, 1, 0], 12);
    let count = 0;
    run(world, 1.5, ({ impacts }) => (count += impacts.filter(({ one: struck }) => struck !== null).length));
    return count > 0;
  });
  assert.deepEqual(heard, [false, true]);
});

test('whoever meets a layer is met by it, and every file that is waited for exists', () => {
  const layers = Object.keys(RIGID_LAYERS) as RigidLayer[];
  for (const one of layers) for (const other of layers) assert.equal(RIGID_LAYERS[one].includes(other), RIGID_LAYERS[other].includes(one), `${one} and ${other}`);
  for (const { waits, turn } of Object.values<RigidKind>(RIGID_KINDS)) {
    assert.equal(waits === undefined, turn === undefined);
    if (waits) assert.ok(existsSync(new URL(`../src/engine/physics/${waits}`, import.meta.url)), waits);
  }
});

test('what is led on its way sweeps a loose board along, and is gone once nobody names it', () => {
  const rigid = createRigidBodies();
  const id = rigid.add(board(over(0.03)));
  let [along, isThere] = [-3, true];
  const company = ledCompany(() => (isThere ? [{ key: 'log', layer: 'bulk', matter: MATTERS.metal, parts: [ball([0, 0, 0], 0.4)], at: [along, FLOOR + 0.4, 0], turn: NO_TURN }] : []));
  company.enter(rigid);
  const go = (seconds: number): void => Array.from({ length: seconds / STEP }).forEach(() => {
    along += 2 * STEP;
    company.act({ at: over(0), isLimp: false }, STEP);
    rigid.step({ under: () => ({ radius: FLOOR }) }, STEP);
  });
  go(3);
  assert.ok(rigid.motion(id).at[0] > 1, `the board is at ${rigid.motion(id).at[0]}`);
  isThere = false;
  go(4);
  assert.equal(rigid.awake(), 0);
});
