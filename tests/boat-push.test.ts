/** @central A rowing boat has weight and hands belong on its edge: it gathers speed little by little when pushed, turns when pushed off its middle, the hands lie on top of the edge and walk along its curve without a jerk, and one hops into it over any side, feet clear of the edge, taking along the speed it had. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STILL, steerIntent } from '../src/app/steering.ts';
import { HOP } from '../src/engine/anim/hopping.ts';
import { JOINTS, SIDES } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { distanceBetween, dot, length, mix, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createBoating, type Boating } from '../src/engine/physics/boating.ts';
import { hullPlaced, placedInside } from '../src/engine/physics/rowboat.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { nearestRim, RIM_LENGTH, rimAt } from '../src/engine/world/rowboat-rim.ts';
import { PLANET, TERRAIN } from '../src/engine/world/terrain-params.ts';
import { pushOn } from './support/boat-pusher.ts';

const STEP = 1 / 60;
const SEA = PLANET.radius + TERRAIN.seaLevel;
const UP: Vec3 = [0, 0, 1];
const BOW: Vec3 = [0, 1, 0];
const shallows: Ground = { under: () => ({ radius: SEA - 0.25 }), sea: SEA };

interface Scene {
  readonly boating: Boating;
  readonly simulation: Simulation;
  readonly walk: (ahead: number, seconds: number, each?: () => void) => void;
}

function scene([across, along]: readonly [number, number], heading: Vec3): Scene {
  const boating = createBoating([{ up: UP, bow: BOW }], shallows, []);
  const simulation = createSimulation(shallows, normalize([-across, along, SEA]), heading, undefined, boating);
  const walk = (ahead: number, seconds: number, each: () => void = () => undefined): void => {
    for (let step = 0; step < Math.round(seconds / STEP); step++) {
      simulation.step(steerIntent({ ...STILL, ahead }, heading, simulation.walker()), STEP);
      each();
    }
  };
  return { boating, simulation, walk };
}

const inHull = ({ boating }: Scene, point: Vec3): Vec3 => placedInside(hullPlaced(boating.boats()[0]!), point);
const overRim = ([x, y, z]: Vec3): { readonly gap: number; readonly above: number } => {
  const { place, gap } = nearestRim(x, z);
  return { gap, above: y - rimAt(place).at[1] };
};

test('the edge of the boat is one closed line without a gap, looking outwards everywhere', () => {
  for (let place = 0; place < RIM_LENGTH; place += 0.05) {
    const { at, outward } = rimAt(place);
    assert.ok(distanceBetween(at, rimAt(place + 0.05).at) < 0.06, `a gap at ${place.toFixed(2)} m`);
    assert.ok(nearestRim(at[0], at[2]).gap < 1e-6 && dot(outward, [at[0], 0, at[2]]) > 0, `it looks inwards at ${place.toFixed(2)} m`);
  }
});

test('the boat resists: it gathers speed little by little, and never outruns whoever pushes it', () => {
  const pushed = scene([0, -3.2], BOW);
  const speeds: number[] = [];
  pushed.walk(1, 4, () => speeds.push(length(pushed.boating.boats()[0]!.velocity)));
  const moves = speeds.findIndex((speed) => speed > 0.02);
  assert.ok(moves > 0, 'nobody can move it');
  assert.ok(speeds[moves + 10]! < 1, `it is at ${speeds[moves + 10]!.toFixed(2)} m/s at once`);
  assert.ok(speeds.at(-1)! > 1 && speeds.at(-1)! < 2.2, `it goes at ${speeds.at(-1)!.toFixed(2)} m/s`);
});

test('a push off its middle turns the boat, a push at its middle does not', () => {
  const turned = (along: number): number => {
    const pushed = scene([1.9, along], [1, 0, 0]);
    let most = 0;
    pushed.walk(1, 2.5, () => (most = Math.max(most, Math.abs(pushed.boating.boats()[0]!.yawRate))));
    return most;
  };
  assert.ok(turned(1.1) > 0.1 && turned(1.1) > turned(0) * 1.5, `${turned(1.1).toFixed(3)} against ${turned(0).toFixed(3)} rad/s`);
});

for (const [where, from, heading] of [['stern', [0, -3.2], BOW], ['port side', [1.9, 0.3], [1, 0, 0]]] as const) test(`both hands lie on the edge while it is pushed from the ${where}, and no joint jerks`, () => {
  const pushed = scene(from, heading);
  pushed.walk(1, 2);
  let before = pushed.simulation.body();
  let speedsBefore: readonly Vec3[] | null = null;
  let worst = 0;
  pushed.walk(1, 1.2, () => {
    const body = pushed.simulation.body();
    for (const side of SIDES) {
      const { gap, above } = overRim(inHull(pushed, mix(body[`wrist${side}`], body[`hand${side}`], 0.9)));
      assert.ok(gap < 0.2 && above > -0.02 && above < 0.16, `hand ${side} is ${gap.toFixed(2)} m beside and ${above.toFixed(2)} m over the edge`);
    }
    const speeds = JOINTS.map((joint) => scale(sub(body[joint], before[joint]), 1 / STEP));
    if (speedsBefore) worst = Math.max(worst, ...speeds.map((speed, index) => distanceBetween(speed, speedsBefore![index]!) / STEP));
    [before, speedsBefore] = [body, speeds];
  });
  assert.ok(worst < 400, `a joint jerks at ${worst.toFixed(0)} m/s²`);
});

const HOPS: readonly (readonly [string, readonly [number, number], Vec3, number])[] = [['port side', [1.1, 0.2], [1, 0, 0], 0], ['starboard side', [-1.1, -0.6], [-1, 0, 0], 0], ['stern', [0.1, -2.25], BOW, 0], ['bow', [0, 2.55], [0, -1, 0], 0], ['stern, pushing', [0, -3], BOW, 2.5]];

for (const [where, from, heading, pushes] of HOPS) test(`one hops in from the ${where} with the feet clear of the edge and every joint in range`, () => {
  const hop = scene(from, heading);
  const { simulation, boating } = hop;
  hop.walk(0, 0.15);
  hop.walk(1, pushes);
  const ran = length(boating.boats()[0]!.velocity);
  assert.ok(simulation.stepAboard(), 'nobody could get in');
  let seconds = 0;
  let lowest = Infinity;
  let worst = 0;
  hop.walk(0, 4, () => {
    if (!boating.isCrossing()) return;
    seconds += STEP;
    const body = simulation.body();
    worst = Math.max(worst, worstExcess(body).degrees);
    for (const side of SIDES) for (const joint of [`ankle${side}`, `toe${side}`, `knee${side}`] as const) {
      const { gap, above } = overRim(inHull(hop, body[joint]));
      if (gap < 0.05) lowest = Math.min(lowest, above);
    }
  });
  assert.ok(simulation.isAboard() && seconds < 3, `it took ${seconds.toFixed(1)} s`);
  assert.ok(lowest > -0.02 && lowest < HOP.clears.hips, `a leg goes ${(-lowest).toFixed(2)} m through the edge`);
  assert.ok(worst < 15, `a joint is ${worst.toFixed(0)} degrees past its limit`);
  assert.ok(pushes === 0 || length(boating.boats()[0]!.velocity) > ran / 3, 'the boat lost its way');
});

test('a boat whose bow lies high on a bank is pushed down it by the bow', () => {
  const bank: Ground = { under: ([x]) => ({ radius: SEA + Math.max(-1, Math.min(1.5, (x * SEA - 4) * 0.5)) }), sea: SEA };
  const boating = createBoating([{ up: normalize([4.9, 0, SEA]), bow: normalize([SEA, 0, -4.9]) }], bank, []);
  const from = boating.boats()[0]!;
  assert.ok(from.pitch.at > 0.3, 'the bow does not lie high');
  for (let step = 0; step < 4 / STEP; step++) {
    pushOn(boating, 0, [-1, 0, 0]);
    boating.drift(step * STEP, STEP);
  }
  assert.ok(distanceBetween(boating.boats()[0]!.up, from.up) * SEA > 1, 'it stays where it is');
});
