/** @central Getting onto the hoverboard and off it, from standing, running, shallow and deep water: one foot after the other, over the weight of the body, and never a jump of the body, the board or the eye. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type BodyPose, JOINTS, type Side } from '../src/engine/body/anatomy.ts';
import { JOINT_LIMITS, limitExcess } from '../src/engine/body/joint-limits.ts';
import { borneBy, weightCentre } from '../src/engine/mappings/rigging/index.ts';
import { foundIn } from '../src/engine/math/pose.ts';
import { distanceBetween, length, mix, type Vec3 } from '../src/engine/math/vec3.ts';
import { hoverboardBody } from '../src/engine/physics/board-body.ts';
import { NO_RIDER_ASK } from '../src/engine/physics/hover-ride.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const R = PLANET.radius;
const under = (depth: number): Ground => ({ sea: R, under: () => ({ radius: R - depth }) });
const LANDS: Readonly<Record<string, { readonly ground: Ground; readonly forward: number; readonly most: number; readonly after?: number }>> = {
  standing: { ground: { under: () => ({ radius: R }) }, forward: 0, most: 5.5 },
  walking: { ground: { under: () => ({ radius: R }) }, forward: 1, most: 7.5 },
  'in shallow water': { ground: under(0.35), forward: 0, most: 5.5 },
  'in waist-deep water': { ground: under(0.7), forward: 0, most: 6.5 },
  swimming: { ground: under(6), forward: 0, most: 5.5 },
  'in the middle of a stroke': { ground: under(6), forward: 1, most: 5.5, after: 3.1 },
};

const isDeep = ({ ground }: (typeof LANDS)[string]): boolean => R - ground.under([0, 0, 1]).radius > 0.5;

interface Moment {
  readonly body: BodyPose;
  readonly eye: Vec3;
  readonly board: ReturnType<Simulation['boarding']['placed']>;
}

const momentOf = (simulation: Simulation): Moment => ({ body: simulation.body(), eye: simulation.walker().position, board: simulation.boarding.placed() });

function beside({ ground, forward, after = 2.5 }: (typeof LANDS)[string]): Simulation {
  const simulation = createSimulation(ground, [0, 0, 1], [0, 1, 0]);
  simulation.boarding.give();
  for (let second = 0; second < after; second += STEP) simulation.step({ forward, turn: 0 }, STEP);
  return simulation;
}

function momentsOf(simulation: Simulation, seconds: number): readonly Moment[] {
  const moments = [momentOf(simulation)];
  for (let second = 0; second < seconds; second += STEP) {
    simulation.step({ forward: 0, turn: 0, rider: NO_RIDER_ASK }, STEP);
    moments.push(momentOf(simulation));
  }
  return moments;
}

const stepsOnto = ({ body, board }: Moment, side: Side): boolean => {
  const [aside, over, along] = foundIn(board, body[`ankle${side}`]);
  return Math.abs(aside) < 0.16 && Math.abs(along) < 0.45 && over > 0.05 && over < 0.24;
};

test('nothing jumps on the way on or off, whatever somebody stands in, and no joint leaves its limits', () => {
  for (const [where, land] of Object.entries(LANDS)) {
    const simulation = beside(land);
    assert.ok(simulation.turnRide(), where);
    const on = momentsOf(simulation, isDeep(land) ? 5.2 : 4);
    assert.ok(simulation.turnRide(), where);
    const off = isDeep(land) ? [] : momentsOf(simulation, 2.2);
    for (const moments of [on, off]) moments.slice(1).forEach((now, nth) => {
      const before = moments[nth]!;
      const fastest = Math.max(...JOINTS.map((joint) => distanceBetween(now.body[joint], before.body[joint]))) / STEP;
      assert.ok(fastest < land.most + 2, `${where} a joint moves at ${fastest.toFixed(1)} m/s after ${(nth * STEP).toFixed(2)} s`);
      assert.ok(distanceBetween(now.eye, before.eye) / STEP < 3.5, `${where} the eye jumps`);
      assert.ok(distanceBetween(now.board.at, before.board.at) / STEP < 6, `${where} the board jumps`);
      assert.ok(Math.max(...JOINT_LIMITS.map((limit) => limitExcess(now.body, limit))) < 1, `${where} a joint is bent too far`);
    });
    assert.ok((['L', 'R'] as const).every((side) => stepsOnto(on.at(-1)!, side)), `${where} a foot misses the deck`);
  }
});

test('one foot is on the deck before the other leaves the ground, and the weight is over it by then', () => {
  const on = momentsOf(standingBeside(), 2);
  const stands = on[0]!.body;
  const first = on.findIndex((moment) => stepsOnto(moment, 'R') || stepsOnto(moment, 'L'));
  const leaves = on.findIndex(({ body }) => distanceBetween(body.ankleL, stands.ankleL) > 0.06 && distanceBetween(body.ankleR, stands.ankleR) > 0.06);
  assert.ok(first > 0 && leaves > first, `the first foot is there after ${first} steps, the other leaves after ${leaves}`);
  const { body, board } = on[leaves]!;
  const centre = foundIn(board, weightCentre([[body.pelvis, 0.5], [body.chest, 0.4], [body.head, 0.1]]));
  assert.ok(Math.abs(centre[0]) < 0.36 && Math.abs(centre[2]) < 0.4, `the weight is at ${centre.map((part) => part.toFixed(2)).join(' ')}`);
});

const standingBeside = (): Simulation => {
  const simulation = beside(LANDS.standing!);
  simulation.turnRide();
  return simulation;
};

test('the board kneels for the foot, gives under the weight and comes up again', () => {
  const heights = momentsOf(standingBeside(), 4).map(({ board }) => length(board.at) - R);
  const rest = heights.at(-1)!;
  const lowest = Math.min(...heights.slice(25, 90));
  assert.ok(lowest < rest - 0.08 && lowest > 0.1, `it goes down to ${lowest.toFixed(2)} m from ${rest.toFixed(2)}`);
});

const DEPTHS = [0.6, 0.72, 0.84, 1, 1.4, 6];
const TOUCHES = { edge: [0.1035, -0.0105], wristFromEdge: 0.124, knee: 0.055, ankle: 0.13, within: 0.015 } as const;

interface Touching {
  readonly hands: number;
  readonly knees: number;
  readonly feet: number;
}

function touching({ body, board }: Moment): Touching {
  const count = (joint: 'wrist' | 'knee' | 'ankle', touches: (at: Vec3) => boolean): number => (['L', 'R'] as const).filter((side) => touches(foundIn(board, body[`${joint}${side}`]))).length;
  const { edge, wristFromEdge, knee, ankle, within } = TOUCHES;
  return {
    hands: count('wrist', ([aside, over]) => [edge[0], -edge[0]].some((far) => Math.abs(Math.hypot(aside - far, over - edge[1]) - wristFromEdge) < within)),
    knees: count('knee', ([aside, over]) => Math.abs(aside) < 0.12 && Math.abs(over - knee) < within),
    feet: count('ankle', ([aside, over]) => Math.abs(aside) < 0.12 && Math.abs(over - ankle) < within * 2),
  };
}

const climbs = new Map<number, readonly Moment[]>();
const climbsAt = (depth: number): readonly Moment[] => {
  const known = climbs.get(depth);
  if (known) return known;
  const simulation = beside({ ground: under(depth), forward: 0, most: 0 });
  assert.ok(simulation.turnRide());
  const moments = momentsOf(simulation, 5);
  climbs.set(depth, moments);
  return moments;
};

test('a swimmer holds the edge with both hands until a foot is on the deck', () => {
  for (const depth of DEPTHS) {
    const touches = climbsAt(depth).map(touching);
    const grabs = touches.findIndex(({ hands }) => hands === 2);
    const kneels = touches.findIndex(({ knees }, nth) => nth > grabs && knees === 2);
    assert.ok(grabs > 0 && kneels > grabs, `at ${depth} m the hands take hold after ${grabs} steps and both knees bear after ${kneels}`);
    assert.ok(touches.slice(grabs, kneels).every(({ hands }) => hands === 2), `at ${depth} m a hand slips off the edge before the knees bear`);
    assert.ok(touches.slice(grabs).every(({ hands, knees, feet }) => hands + knees + feet > 0), `at ${depth} m nothing bears the body`);
    assert.equal(touches.at(-1)!.feet, 2, `at ${depth} m a foot misses the deck`);
  }
});

test('no limb goes through the board on the way up, at any depth', () => {
  const limbs = [['knee', 'ankle', 0.045], ['elbow', 'wrist', 0.033]] as const;
  for (const depth of DEPTHS) climbsAt(depth).slice(40).forEach(({ body, board }, nth) => {
    for (const side of ['L', 'R'] as const) for (const [from, to, round] of limbs) for (const along of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const over = hoverboardBody.outside(mix(foundIn(board, body[`${from}${side}`]), foundIn(board, body[`${to}${side}`]), along), 1) - round;
      assert.ok(over > -0.022, `at ${depth} m the ${from}${side} is ${(-over * 100).toFixed(1)} cm inside after ${((nth + 40) * STEP).toFixed(2)} s`);
    }
  });
});

test('the board gives softly under whoever climbs on, and lifts them once they stand', () => {
  const heights = climbsAt(6).map(({ board }) => length(board.at) - R);
  const [takenHold, borne] = [heights[70]!, Math.min(...heights.slice(70, 240))];
  assert.ok(takenHold - borne > 0.03, `it gives ${((takenHold - borne) * 100).toFixed(1)} cm`);
  assert.ok(heights.at(-1)! > takenHold + 0.1, 'it does not rise again');
});

test('whoever bears most stands nearest to the weight, and nobody pulls', () => {
  const holds = [-0.2, 0.1, 0.6].map((x) => ({ at: [x, 0, 0] as Vec3, able: 1 }));
  const loads = borneBy(holds, { centre: [0, 1, 0], share: 1 });
  assert.ok(loads.every((load) => load >= 0) && loads[1]! > loads[0]! && loads[0]! > loads[2]!, loads.join(' '));
  assert.ok(borneBy([{ at: [0, 0, 0], able: 0 }], { centre: [0, 0, 0], share: 1 })[0]! < 1e-3);
});
