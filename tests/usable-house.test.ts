/** @central Holds the seats, the bed and the tables of a furnished house to what they say: each thing fits where it lies, an offered way is walked to its end, nothing leaps in a hand and no joint is forced. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/patience.ts';
import { JOINTS } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { snapped } from '../src/engine/mappings/levels/index.ts';
import { add, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createHandling, createSeating, createSimulation, type Ground, type Simulation, waysFrom } from '../src/engine/physics/index.ts';
import { groundOfFrames } from '../src/engine/world/bridges/index.ts';
import { builtChalet, framedChalet, laidIn } from '../src/engine/world/chalet/index.ts';
import { restsIn } from '../src/engine/world/resting-places.ts';

const RADIUS = 2400;
const STEP = 1 / 60;
const STILL = { forward: 0, turn: 0 };
const house = builtChalet({ up: [0, 1, 0], ahead: [1, 0, 0] }, { radius: RADIUS, heightAt: () => 0 });
const place = laidIn(house);
const built = groundOfFrames([framedChalet(house)]);
const inWorld = ([x, y, z]: Vec3): Vec3 => add(house.foot, add(scale(house.ahead, x), add(scale(house.up, y), scale(house.aside, z))));

function visitor(at: Vec3, looksAt: Vec3): Simulation {
  let simulation: Simulation | null = null;
  const standsAt = (): number => (simulation ? Math.hypot(...simulation.walker().position) : Math.hypot(...inWorld(at)));
  const ground: Ground = { under: (way) => ({ radius: Math.max(RADIUS, built.topUnder(normalize(way), standsAt(), 0.55)) }), wood: { isPost: () => false, holds: built.touches }, freeAt: built.freeAt };
  const spot = inWorld(at);
  simulation = createSimulation(ground, normalize(spot), normalize(sub(inWorld(looksAt), spot)), undefined, undefined, undefined, undefined, undefined, createSeating(() => restsIn(house, place.accepts)), undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, createHandling([place]));
  for (let step = 0; step < 20; step++) simulation.step(STILL, STEP);
  return simulation;
}

interface Watched {
  readonly seconds: number;
  readonly leap: number;
  readonly forced: number;
  readonly slips: number;
}

function watched(simulation: Simulation, isDone: () => boolean): Watched {
  const thingsAt = (): readonly number[] => Array.from(simulation.handling.rows());
  let [seconds, leap, forced, slips] = [0, 0, 0, 0];
  let [body, things] = [simulation.body(), thingsAt()];
  while (!isDone() && seconds < 14) {
    simulation.step(STILL, STEP);
    seconds += STEP;
    const [next, now] = [simulation.body(), thingsAt()];
    leap = Math.max(leap, ...JOINTS.map((joint) => distanceBetween(next[joint], body[joint])));
    forced = Math.max(forced, worstExcess(next).degrees);
    slips = Math.max(slips, ...now.map((value, nth) => Math.abs(value - things[nth]!)));
    [body, things] = [next, now];
  }
  return { seconds, leap, forced, slips };
}

test('every small thing lies on its table where it may lie, clear of the others', () => {
  const standsOn = (height: number) => (one: { readonly at: Vec3 }): boolean => Math.abs(one.at[1] - height) < 0.05;
  place.things.forEach((thing, own) => {
    const others = place.things.filter((other, nth) => nth !== own && Math.abs(other.at[1] - thing.at[1]) < 0.01);
    const homes = place.accepts.filter(({ takes, where }) => takes === 'small thing' && standsOn(where.at[1] + where.tall)(thing)).map((accepting) => snapped(accepting, thing, thing.at, thing.turn, [...place.fast.filter(standsOn(thing.at[1])), ...others]));
    const isHeaped = place.things.some((under) => under !== thing && Math.abs(under.at[1] + under.tall - thing.at[1]) < 0.01 && distanceBetween(under.at, thing.at) < 0.1);
    assert.ok(isHeaped || homes.some((at) => at !== null && distanceBetween(at, thing.at) < 0.03), `${thing.name} ${own} at ${thing.at.map((value) => value.toFixed(2)).join()}`);
  });
});

test('a jump upstairs lands upstairs, and a jump over the rail is a fall as long as the storey is high', () => {
  const { loft } = house.house.plan;
  const heightOf = (simulation: Simulation): number => dot(sub(simulation.walker().position, house.foot), house.up);
  const jumped = (forward: number): number[] => {
    const simulation = visitor([loft.front - 0.5, loft.floor, -0.5], [loft.front + 3, loft.floor, -0.5]);
    return Array.from({ length: 150 }, (_, step) => {
      simulation.step({ forward: step < 30 ? forward : 0, turn: 0, jump: step >= 10 && step < 18 }, STEP);
      return heightOf(simulation);
    });
  };
  const inPlace = jumped(0);
  assert.ok(Math.max(...inPlace) > loft.floor + 0.5 && Math.min(...inPlace) > loft.floor - 0.1, `he sank to ${Math.min(...inPlace)}`);
  const over = jumped(1);
  const deepest = Math.max(...over.slice(1).map((height, index) => over[index]! - height));
  assert.ok(over.at(-1)! < 1, `he ended at ${over.at(-1)}`);
  assert.ok(deepest < 0.2, `he sank ${deepest} m in one step`);
  assert.ok(over.filter((height) => height > 1 && height < loft.floor).length * STEP > 0.15, 'he was downstairs at once');
});

test('a book and a vase are taken up and put down without a leap', () => {
  for (const [at, looksAt] of [[[1, 0, -0.9], [1.5, 0, -1.5]], [[1.9, 0, -2.45], [1.9, 0, -1.6]]] as const) {
    const simulation = visitor(at, looksAt);
    for (const does of ['take', 'put'] as const) {
      assert.equal(simulation.atHand()?.does, does);
      assert.ok(simulation.tendAtHand());
      const seen = watched(simulation, () => simulation.handling.isCarrying() === (does === 'take'));
      assert.ok(seen.seconds < 8, `${does} took ${seen.seconds.toFixed(1)} s`);
      assert.ok(seen.slips < 0.06, `${does}: the thing leapt ${seen.slips.toFixed(3)} m`);
      for (let step = 0; step < 130; step++) simulation.step(STILL, STEP);
    }
    assert.equal(simulation.handling.moved().length, 1);
  }
});

test('the bed takes a sleeper who walks up to it, lies down and gets up again', () => {
  const simulation = visitor([-4.7, 2.99, 1.5], [-5.1, 2.99, 0.5]);
  assert.equal(simulation.atHand()?.does, 'lie');
  assert.ok(simulation.tendAtHand());
  const down = watched(simulation, () => simulation.seating.share() === 1);
  assert.ok(down.seconds < 12 && down.leap < 0.3, `${down.seconds.toFixed(1)} s, ${down.leap.toFixed(3)} m`);
  assert.ok(simulation.tendAtHand());
  assert.ok(watched(simulation, () => !simulation.seating.isSeated()).seconds < 8);
});

test('every chair at a table is sat on from the floor beside it, and nobody steps onto it when he gets up', () => {
  const chairs = house.pieces.filter(({ name }) => name === 'chair').map(({ bodies }) => bodies[0]!);
  assert.equal(chairs.length, place.things.filter(({ name }) => name === 'plate').length);
  for (const { at: [x, z], turn } of chairs) for (const side of [0.7, -0.7]) {
    const simulation = visitor([x + 0.1 * Math.cos(turn) + side * Math.sin(turn), 0, z + 0.1 * Math.sin(turn) - side * Math.cos(turn)], [x, 0, z]);
    assert.ok(simulation.tendAtHand(), 'there is no way in');
    const down = watched(simulation, () => simulation.seating.share() === 1);
    assert.ok(down.seconds < 6 && down.leap < 0.16, `${down.seconds.toFixed(1)} s, ${down.leap.toFixed(3)} m`);
    assert.ok(simulation.tendAtHand());
    watched(simulation, () => !simulation.seating.isSeated());
    const lifted = Array.from({ length: 90 }, () => {
      simulation.step(STILL, STEP);
      const { ankleL, ankleR } = simulation.body();
      return Math.max(Math.hypot(...ankleL), Math.hypot(...ankleR)) - Math.hypot(...inWorld([x, 0, z]));
    });
    assert.ok(Math.max(...lifted) < 0.2, `a foot is ${Math.max(...lifted).toFixed(2)} m up`);
  }
});

test('the way round goes through a gap and never through what stands there', () => {
  const isWall = ([x, z]: readonly [number, number]): boolean => Math.abs(x) < 0.3 && z < 1;
  const way = hurried(waysFrom([-1, 0], (at) => !isWall(at))([1, 0]));
  assert.ok(way && way.length > 1 && way.some(([, z]) => z > 1));
  assert.equal(hurried(waysFrom([-1, 0], ([x]) => Math.abs(x) > 0.3)([1, 0])), null);
});
