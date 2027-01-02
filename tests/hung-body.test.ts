/** @central A body that holds on with its hands while the rest of it is thrown about, in a crash and on whatever moves: only whoever asks for it in the middle of a crash, with a fresh press, catches hold; a hand always holds while hips and legs swing by their own weight, each in its own time; a fifth of the muscles is left at the loosest and all of them come back; it ends as an ordinary climb; and whoever lets go in the middle is a wreck again. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bySide, JOINTS, REST_POSE, type BodyPose, SIDES } from '../src/engine/body/anatomy.ts';
import { add, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { createSimulation, NO_CLIMB_ASK, type Simulation } from '../src/engine/physics/index.ts';
import { controlAt } from '../src/engine/physics/climbing/looseness.ts';
import { createHungBody, everywhere, withHandsAt } from '../src/engine/physics/hung-body.ts';
import { createRigidBodies } from '../src/engine/physics/rigid-bodies.ts';
import { PLANET } from '../src/engine/world/index.ts';

const STEP = 1 / 60;
const WALL = { east: 6, top: 40 } as const;
const HURLED = { speed: 9, up: 5, from: 1 } as const;

interface Crash {
  readonly simulation: Simulation;
  readonly nears: () => number;
  readonly pass: (seconds: number, presses: () => boolean, each?: () => void) => void;
}

function hurledAtAWall(pressedBefore = false): Crash {
  const isSolid = (point: Vec3): boolean => length(point) < PLANET.radius || (point[0] > WALL.east && length(point) - PLANET.radius < WALL.top);
  const simulation = createSimulation({ under: ([east]) => ({ radius: PLANET.radius + (east * PLANET.radius > WALL.east ? WALL.top : 0) }), isSolid }, normalize([HURLED.from, PLANET.radius, 0]), [1, 0, 0]);
  const pass: Crash['pass'] = (seconds, presses, each = () => undefined) => {
    for (let step = 0; step < Math.round(seconds / STEP); step++) {
      const jump = presses();
      simulation.step({ forward: 0, turn: 0, jump, climber: { ...NO_CLIMB_ASK, leaps: jump, view: [1, 0, 0] } }, STEP);
      each();
    }
  };
  pass(0.5, () => pressedBefore);
  const way = normalize([HURLED.speed, HURLED.up, 0]);
  simulation.sprawling.strike({ at: add(simulation.body().chest, scale(way, -0.15)), way, speed: Math.hypot(HURLED.speed, HURLED.up) * 1.3, kilograms: 5000 });
  return { simulation, pass, nears: () => WALL.east - simulation.body().chest[0] };
}

function caught(): Crash {
  const crash = hurledAtAWall();
  for (let waited = 0; waited < 2 && !crash.simulation.climbing.isClimbing(); waited += STEP) crash.pass(STEP, () => crash.nears() < 1.6);
  assert.ok(crash.simulation.climbing.isClimbing(), 'a press in time caught nothing');
  return crash;
}

test('a crash stays a crash unless climbing is asked for in the middle of it', () => {
  for (const isHeldAllAlong of [false, true]) {
    const { simulation, pass, nears } = hurledAtAWall(isHeldAllAlong);
    pass(3, () => isHeldAllAlong, () => assert.ok(!simulation.sprawling.now() || !simulation.climbing.isClimbing(), 'it caught hold by itself'));
    assert.ok(nears() < 2, 'it never came near the wall');
  }
});

test('whoever catches hold in the middle of a crash swings from the hands and ends up climbing', () => {
  const { simulation, pass } = caught();
  const swung = { legs: 0, loosest: 0 };
  const held = { before: simulation.body() };
  pass(5, () => false, () => {
    const body = simulation.body();
    assert.ok(simulation.climbing.isClimbing(), 'it lost hold');
    for (const joint of JOINTS) assert.ok(distanceBetween(body[joint], held.before[joint]) < 0.7, `${joint} leaps ${distanceBetween(body[joint], held.before[joint]).toFixed(2)} m`);
    const legs = normalize(sub(body.ankleL, body.pelvis));
    swung.legs = Math.max(swung.legs, Math.acos(Math.max(-1, Math.min(1, -dot(legs, normalize(body.pelvis))))));
    swung.loosest = Math.max(swung.loosest, simulation.climbing.now()!.swings);
    held.before = body;
  });
  assert.ok(swung.loosest > 0.8 && swung.legs > 0.5, `loose ${swung.loosest.toFixed(2)}, legs ${swung.legs.toFixed(2)} rad`);
  assert.ok(!simulation.climbing.isLoose() && simulation.climbing.now()!.swings < 0.1, 'it never came to rest');
});

test('whoever lets go while still thrown about is a wreck again', () => {
  const { simulation, pass } = caught();
  pass(0.2, () => false);
  assert.ok(simulation.climbing.isLoose() && simulation.climbing.letGo());
  pass(2 * STEP, () => false);
  assert.ok(!simulation.climbing.isClimbing());
  assert.equal(simulation.sprawling.now()?.stage, 'limp');
});

test('a fifth of the muscles is left at the loosest, and all of them when nothing is loose', () => {
  assert.deepEqual([controlAt(0), controlAt(1)].map((share) => Number(share.toFixed(3))), [1, 0.2]);
});

const SHAKEN = { metres: 0.35, beat: 7, seconds: 3 } as const;
const ALOFT: Vec3 = [0, PLANET.radius + 50, 0];
const AIR = { under: () => ({ radius: PLANET.radius }) };

function shaken(control: number): { readonly strays: number; readonly kneesBend: number; readonly legsLag: number } {
  const rigid = createRigidBodies();
  const hung = createHungBody(rigid);
  const hangs = everywhere(REST_POSE, (at) => add(at, ALOFT));
  const over = bySide((side) => add(hangs[`shoulder${side}`], [0, 0.45, 0.2]));
  const reached = withHandsAt(hangs, over, hangs, 1);
  const poseAt = (seconds: number): BodyPose => everywhere(reached, (at) => add(at, [0, 0, SHAKEN.metres * Math.sin(SHAKEN.beat * seconds)]));
  const most = { strays: 0, kneesBend: 0, legsLag: 0 };
  let [before, shown] = [poseAt(0), poseAt(0)];
  for (let seconds = 0; seconds < SHAKEN.seconds; seconds += STEP) {
    const wanted = poseAt(seconds);
    const hanging = { wanted, control, moving: { before, shown }, hide: null };
    if (!hung.isHanging()) hung.begin(hanging, STEP);
    [before, shown] = [shown, hung.hang(hanging, AIR, STEP)];
    rigid.step(AIR, STEP);
    if (seconds < 1) continue;
    const [trunk, thigh, shin] = ([['neck', 'pelvis'], ['hipL', 'kneeL'], ['kneeL', 'ankleL']] as const).map(([from, to]) => normalize(sub(shown[to], shown[from]))) as [Vec3, Vec3, Vec3];
    most.strays = Math.max(most.strays, Math.min(...SIDES.map((side) => distanceBetween(shown[`hand${side}`], wanted[`hand${side}`]))));
    most.kneesBend = Math.max(most.kneesBend, Math.acos(Math.min(1, dot(thigh, shin))));
    most.legsLag = Math.max(most.legsLag, Math.acos(Math.min(1, dot(trunk, thigh))));
  }
  return most;
}

test('on what shakes, a hand always holds while hips and knees swing, and less so with more muscle', () => {
  const [loose, firm] = [shaken(0.2), shaken(1)];
  const told = JSON.stringify({ loose, firm });
  assert.ok(loose.strays < 0.08, told);
  assert.ok(loose.kneesBend > 0.3 && loose.legsLag > 0.3, told);
  assert.ok(firm.legsLag < loose.legsLag, told);
});
