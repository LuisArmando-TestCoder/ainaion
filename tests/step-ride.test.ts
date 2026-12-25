/** @central The body over steps: going up and down at every pace the hips, the head and the camera move smoothly from frame to frame, a planted foot rests on its own step, and jumps and landings happen as they do on even ground. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFollowCamera } from '../src/app/follow-camera.ts';
import { LIMB, SIDES, type BodyPose, type Side } from '../src/engine/body/anatomy.ts';
import { distanceBetween, length, normalize, type Vec3 } from '../src/engine/math/index.ts';
import { createSimulation, type Ground } from '../src/engine/physics/index.ts';
import { PACES, type WalkerIntent, type WalkerState } from '../src/engine/physics/walker.ts';
import { TEMPLE } from '../src/engine/world/index.ts';

const TICK = 1 / 60;
const RADIUS = 400;
const TOP: Vec3 = [0, 0, 1];
const EAST: Vec3 = [1, 0, 0];
const MOST = { hips: 0.05, head: 0.06, camera: 0.035 } as const;
const SETTLED_IN = 6;
const ON_ITS_STEP = 0.06;

const eastOf = (direction: Vec3): number => Math.atan2(direction[0], direction[2]) * RADIUS;
const stairs = (rise: number, run: number, way: number): Ground => ({ under: (direction) => ({ radius: RADIUS + way * Math.max(0, Math.floor(eastOf(direction) / run)) * rise }) });
const EVEN: Ground = { under: () => ({ radius: RADIUS }) };
const KINDS = { carved: [TEMPLE.stair.rise, TEMPLE.stair.deep], wooden: [0.18, 0.37] } as const;

interface Frame {
  readonly body: BodyPose;
  readonly walker: WalkerState;
  readonly planted: readonly Side[];
  readonly eye: number;
}

function filmed(ground: Ground, seconds: number, intentAt: (tick: number) => WalkerIntent): readonly Frame[] {
  const simulation = createSimulation(ground, TOP);
  simulation.teleport(TOP, EAST);
  const camera = createFollowCamera({ clearShare: () => 1, clear: () => true }, 1);
  return Array.from({ length: seconds * 60 }, (_, tick) => {
    simulation.step(intentAt(tick), TICK);
    const walker = simulation.walker();
    camera.update(walker, { heading: walker.forward, yaw: 0, pitch: 0, zoom: 1, resting: false, overSteps: simulation.overSteps() }, TICK);
    return { body: simulation.body(), walker, planted: simulation.plantedFeet(), eye: length(camera.pose().target) };
  });
}

const fastest = (heights: readonly number[]): number => Math.max(...heights.slice(1).map((height, index) => Math.abs(height - heights[index]!)));

function assertSmooth(frames: readonly Frame[], name: string): void {
  const moved = { hips: fastest(frames.map(({ body }) => length(body.pelvis))), head: fastest(frames.map(({ body }) => length(body.head))), camera: fastest(frames.map(({ eye }) => eye)) };
  for (const part of ['hips', 'head', 'camera'] as const) assert.ok(moved[part] < MOST[part], `${name}: the ${part} moved ${(moved[part] * 100).toFixed(1)} cm in a frame`);
}

function strays(frames: readonly Frame[], ground: Ground): readonly number[] {
  return SIDES.flatMap((side) => {
    let held = 0;
    return frames.flatMap(({ body, planted }) => {
      held = planted.includes(side) ? held + 1 : 0;
      const toe = body[`toe${side}`];
      return held > SETTLED_IN ? [Math.abs(length(toe) - ground.under(normalize(toe)).radius - 0.03)] : [];
    });
  });
}

for (const [kind, [rise, run]] of Object.entries(KINDS)) {
  for (const [way, called] of [[1, 'up'], [-1, 'down']] as const) {
    test(`${called} the ${kind} steps the hips, head and camera glide and each foot rests on its own step`, () => {
      const ground = stairs(rise, run, way);
      for (const pace of [PACES.walk, 1.7, PACES.sprint]) {
        const frames = filmed(ground, 9, () => ({ forward: pace, turn: 0 }));
        const name = `${called} ${kind} at ${pace}`;
        assert.ok(Math.abs(length(frames.at(-1)!.walker.position) - RADIUS) > 5 * rise, `${name} went nowhere`);
        assertSmooth(frames, name);
        const off = strays(frames, ground).toSorted((a, b) => a - b);
        assert.ok(off.length > 20, `${name}: hardly a foot was planted`);
        assert.ok(off[Math.floor(off.length * 0.95)]! < ON_ITS_STEP, `${name}: a planted foot is ${(off[Math.floor(off.length * 0.95)]! * 100).toFixed(1)} cm off its step`);
      }
    });
  }
}

test('stopping, starting and turning on the steps stays smooth', () => {
  for (const way of [1, -1]) assertSmooth(filmed(stairs(...KINDS.carved, way), 14, (tick) => ({ forward: tick % 90 < 50 ? 1.7 : 0, turn: Math.sin(tick / 40) * 0.2 })), `stop and go ${way}`);
});

test('a jump on the steps leaves and lands on the same frame as the walker, with the body where it belongs', () => {
  const jumps = (tick: number): WalkerIntent => ({ forward: 1, turn: 0, jump: tick >= 120 && tick < 124 });
  const even = filmed(EVEN, 5, jumps);
  const rises = (frames: readonly Frame[]): number => frames.findIndex(({ walker }, tick) => tick > 119 && !walker.grounded);
  for (const way of [1, -1]) {
    const frames = filmed(stairs(...KINDS.carved, way), 5, jumps);
    assert.equal(rises(frames), rises(even));
    const aloft = frames.filter(({ walker }) => !walker.grounded);
    assert.ok(aloft.length > 20);
    const landing = frames.findIndex(({ walker }, tick) => tick > rises(frames) + 5 && walker.grounded);
    for (const { body, walker } of frames.slice(landing - 5, landing + 10)) {
      const over = length(body.pelvis) - length(walker.position);
      assert.ok(over > 0.45 && over < 1.1, `the hips are ${over.toFixed(2)} m over the feet at the landing`);
    }
  }
});

test('legs keep their length over the steps', () => {
  for (const { body } of filmed(stairs(...KINDS.carved, -1), 6, () => ({ forward: PACES.jog, turn: 0 }))) {
    for (const side of SIDES) assert.ok(Math.abs(distanceBetween(body[`hip${side}`], body[`knee${side}`]) - LIMB.thigh) < 0.02, `a thigh of ${distanceBetween(body[`hip${side}`], body[`knee${side}`]).toFixed(3)}`);
  }
});

test('a portal in the middle of the steps takes the ride along: the body and the camera stay with the being', () => {
  for (const farther of [2772, 30, -12]) {
    let lifted = 0;
    const steps = stairs(...KINDS.carved, 1);
    const simulation = createSimulation({ under: (direction) => ({ radius: lifted === 0 ? steps.under(direction).radius : lifted }) }, TOP);
    simulation.teleport(TOP, EAST);
    const walk = (ticks: number, each: () => void = () => undefined): void => {
      for (let tick = 0; tick < ticks; tick++) {
        simulation.step({ forward: PACES.walk, turn: 0 }, TICK);
        each();
      }
    };
    walk(240);
    assert.notEqual(simulation.overSteps(), 0);
    simulation.carry({ point: ([x, y, z]) => [x, y, z + farther], direction: (way) => way });
    lifted = length(simulation.walker().position);
    walk(90, () => {
      const over = length(simulation.body().pelvis) - length(simulation.walker().position);
      assert.ok(Math.abs(simulation.overSteps()) < 0.5, `${farther} m away the camera looks ${simulation.overSteps().toFixed(1)} m off the being`);
      assert.ok(over > 0.45 && over < 1.2, `${farther} m away the hips are ${over.toFixed(2)} m over the feet`);
    });
  }
});
