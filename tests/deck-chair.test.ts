/** @central Holds the deck chair to what a real one does: its timbers keep their length in every notch and stand on the floor, the canvas hangs by its law, whoever sits rests on the canvas with the feet on the floor, and the staff lies beside the chair and not through it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reachedPose } from '../src/engine/anim/reaching.ts';
import { sittingStance } from '../src/engine/anim/sitting.ts';
import { type BodyPose, type Joint, JOINTS } from '../src/engine/body/anatomy.ts';
import { type Flat2, hungCloth } from '../src/engine/mappings/geometry/index.ts';
import { rotateByQuaternion } from '../src/engine/math/dual-quaternion.ts';
import { distanceBetween, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createSeating, createSimulation, type Ground } from '../src/engine/physics/index.ts';
import { groundOfFrames } from '../src/engine/world/bridges/index.ts';
import { builtChalet, DECK_CHAIR, DECK_CHAIR_WIDE, deckChair, framedChalet, slingOf, standsAt } from '../src/engine/world/chalet/index.ts';
import { GLIDER } from '../src/engine/world/glider.ts';
import { restsIn } from '../src/engine/world/resting-places.ts';

const RADIUS = 2400;
const STEP = 1 / 60;
const STILL = { forward: 0, turn: 0 };
const NOTCHES = DECK_CHAIR.short.notches;
const near = (one: number, other: number, within = 1e-6): boolean => Math.abs(one - other) < within;
const long = ([x, y]: Flat2, [toX, toY]: Flat2): number => Math.hypot(toX - x, toY - y);

test('in every notch the timbers keep their length, cross at the bolt and stand on the floor', () => {
  const { long: back, short, prop, timber } = DECK_CHAIR;
  for (const notch of NOTCHES) {
    const frames = standsAt(notch);
    assert.ok(near(long(frames.foot, frames.head), back.foot + back.head));
    assert.ok(near(long(frames.heel, frames.knees), short.foot + short.knees));
    assert.ok(near(long(frames.hinge, frames.notch), prop));
    assert.ok(near(long(frames.pivot, frames.notch), notch));
    assert.ok(near(frames.foot[1], timber.deep / 2) && near(frames.heel[1], timber.deep / 2));
  }
});

test('the farther back the notch, the lower the head', () => {
  const heads = NOTCHES.map((notch) => standsAt(notch).head[1]);
  assert.ok(heads.every((head, nth) => nth === 0 || head < heads[nth - 1]!), heads.join());
});

test('a cloth is as steep as the weight on it turns it: straight where nothing lies, bent where somebody does', () => {
  const line = hungCloth({ from: [0, 1], to: [1, 1], long: 1.2, bears: [[0, 0], [0.49, 0], [0.5, 1], [0.51, 0], [1, 0]] });
  const slopes = line.slice(1).map(([x, y], nth) => (y - line[nth]![1]) / (x - line[nth]![0]));
  assert.ok(near(line.slice(1).reduce((sum, at, nth) => sum + long(line[nth]!, at), 0), 1.2, 1e-4));
  assert.ok(slopes.slice(0, 15).every((slope) => near(slope, slopes[0]!)) && slopes.slice(-15).every((slope) => near(slope, -slopes[0]!)));
});

const nearestTo = (line: readonly Flat2[], x: number, y: number): number => Math.min(...line.slice(1).map(([toX, toY], nth) => {
  const [fromX, fromY] = line[nth]!;
  const share = Math.max(0, Math.min(1, ((x - fromX) * (toX - fromX) + (y - fromY) * (toY - fromY)) / ((toX - fromX) ** 2 + (toY - fromY) ** 2)));
  return Math.hypot(fromX + (toX - fromX) * share - x, fromY + (toY - fromY) * share - y);
}));

test('in every notch whoever lies in it rests on the canvas, thighs over the rail and feet on the floor', () => {
  const flesh: Partial<Record<Joint, readonly [least: number, most: number]>> = { hipR: [0.08, 0.13], belly: [0.1, 0.17], chest: [0.1, 0.19], kneeR: [0.05, 0.12], head: [0.09, 0.28] };
  for (const notch of NOTCHES) {
    const { where, how } = deckChair(notch).accepts![0]!;
    assert.ok(how.does === 'sits');
    const { pose } = reachedPose(sittingStance(1, { tall: where.tall, deep: where.deep, isLow: false, leans: how.leans ?? 0 }));
    const sling = slingOf(standsAt(notch));
    for (const [joint, [least, most]] of Object.entries(flesh) as [Joint, readonly [number, number]][]) {
      const away = nearestTo(sling, pose[joint][2] + where.at[0], pose[joint][1]);
      assert.ok(away > least && away < most, `notch ${notch}: ${joint} is ${away.toFixed(3)} m from the canvas`);
    }
    assert.ok(pose.ankleR[1] < 0.14, `the ankle is ${pose.ankleR[1].toFixed(2)} m up`);
  }
});

const house = builtChalet({ up: [0, 1, 0], ahead: [1, 0, 0] }, { radius: RADIUS, heightAt: () => 0 });
const lounges = house.pieces.filter(({ name }) => name === 'deck chair');
const built = groundOfFrames([framedChalet(house)]);
const inHouse = (at: Vec3): Vec3 => sub(at, house.foot);

test('two of them stand side by side on the jetty, both facing the lake', () => {
  assert.equal(lounges.length, 2);
  const [one, other] = lounges.map(({ accepts }) => accepts[0]!.where);
  assert.ok(near(one!.at[0], other!.at[0]) && one!.turn === 0 && other!.turn === 0);
  const apart = Math.abs(one!.at[2] - other!.at[2]) - DECK_CHAIR_WIDE;
  assert.ok(apart > 0.05 && apart < 0.3, `${apart}`);
});

test('from behind them one walks round to either, lies down with the staff on the floor beside it, and gets up again', () => {
  for (const { accepts } of lounges) {
    const { at: [x, floor, z] } = accepts[0]!.where;
    const spot = (ahead: number): Vec3 => [house.foot[0] + x + ahead, house.foot[1] + floor, house.foot[2] + z];
    const ground: Ground = { under: (way) => ({ radius: Math.max(RADIUS - 2, built.topUnder(normalize(way), Math.hypot(...spot(0)), 0.55)) }), wood: { isPost: () => false, holds: built.touches }, freeAt: built.freeAt };
    const simulation = createSimulation(ground, normalize(spot(-1.25)), normalize(sub(spot(0), spot(-1.25))), undefined, undefined, undefined, undefined, undefined, createSeating(() => restsIn(house, accepts)));
    simulation.gliding.give();
    for (let step = 0; step < 20; step++) simulation.step(STILL, STEP);
    assert.ok(simulation.tendAtHand(), 'the chair cannot be reached');
    const staff = (): Vec3 => simulation.gliding.placed().at;
    let [seconds, leap, sweeps, lowest]: [number, number, number, number] = [0, 0, 0, Infinity];
    let [body, held]: [BodyPose, Vec3] = [simulation.body(), staff()];
    const step = (): void => {
      simulation.step(STILL, STEP);
      seconds += STEP;
      const { turn, at } = simulation.gliding.placed();
      const head = rotateByQuaternion(turn, [0, 0, 1]);
      lowest = Math.min(lowest, inHouse(at)[1] - Math.abs(head[1]) * GLIDER.head - floor);
      leap = Math.max(leap, ...JOINTS.map((joint) => distanceBetween(simulation.body()[joint], body[joint])));
      sweeps = Math.max(sweeps, distanceBetween(at, held));
      [body, held] = [simulation.body(), at];
    };
    while (simulation.seating.share() < 1 && seconds < 14) step();
    assert.ok(seconds < 14, 'nobody ever sat down');
    const lies = inHouse(staff());
    const edge = Math.abs(lies[2] - z) - DECK_CHAIR_WIDE / 2 - GLIDER.casing;
    assert.ok(edge > 0.01 && lies[1] - floor < 0.05, `the staff lies ${edge.toFixed(3)} m from the chair, ${(lies[1] - floor).toFixed(3)} m up`);
    assert.ok(simulation.tendAtHand());
    while (simulation.seating.isSeated() && seconds < 20) step();
    assert.ok(lowest > 0, `the staff went ${lowest.toFixed(3)} m into the floor`);
    assert.ok(leap < 0.13 && sweeps < 0.08, `a joint leapt ${leap.toFixed(3)} m, the staff ${sweeps.toFixed(3)} m`);
  }
});
