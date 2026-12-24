/** @central Going down stays on the ground: over every kind of step and slope the walker keeps its footing and never shows the pose of a jump, while real drops and jumps still leave the ground. The wooden stairs of the canyons are walked down in tests/timber.test.ts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { createSimulation, type Ground } from '../src/engine/physics/index.ts';
import { createWalker, PACES, STEP_DOWN, stepWalker, type WalkerIntent, type WalkerState } from '../src/engine/physics/walker.ts';
import { buildPlanet, CARVED_STAIR, fromShrine, onStair, placeOn, PLANET, rockModels, rocksFrom, SHRINE, shrineOn, type Rock } from '../src/engine/world/index.ts';

const TICK = 1 / 60;
const RADIUS = 400;
const EAST: Vec3 = [1, 0, 0];
const TOP: Vec3 = [0, 0, 1];
const eastOf = (direction: Vec3): number => Math.atan2(direction[0], direction[2]) * RADIUS;

const steps = (rise: number, run: number): Ground => ({ under: (direction) => ({ radius: RADIUS - Math.max(0, Math.floor(eastOf(direction) / run)) * rise }) });
const slope = (grade: number): Ground => ({ under: (direction) => ({ radius: RADIUS - Math.max(0, eastOf(direction)) * grade }) });

function descend(ground: Ground, seconds: number, intentAt: (tick: number) => WalkerIntent): readonly WalkerState[] {
  let walker = createWalker(TOP, EAST, ground);
  return Array.from({ length: seconds * 60 }, (_, tick) => (walker = stepWalker(walker, intentAt(tick), TICK, ground).state));
}

const leftGround = (states: readonly WalkerState[]): number => states.filter(({ grounded, air }) => !grounded || air > 0).length;

function assertFooted(states: readonly WalkerState[], ground: Ground, name: string): void {
  assert.equal(leftGround(states), 0, `${name}: off the ground`);
  const above = Math.max(...states.map(({ position }) => length(position) - ground.under(normalize(position)).radius));
  assert.ok(above < 0.3, `${name}: ${above.toFixed(2)} m over the ground`);
}

const STAIRS = { carved: [CARVED_STAIR.rise, 0.49], wooden: [0.18, 0.37], shallow: [0.12, 0.4], steep: [0.25, 0.3], tall: [0.5, 1.2] } as const;

test('every step is taken on foot at every pace, forward and backward', () => {
  for (const [name, [rise, run]] of Object.entries(STAIRS)) {
    const ground = steps(rise, run);
    for (const pace of Object.values(PACES)) {
      const states = descend(ground, 8, () => ({ forward: pace, turn: 0 }));
      assert.ok(length(states.at(-1)!.position) < RADIUS - 3 * rise, `${name} at ${pace} went nowhere`);
      assert.equal(leftGround(states), 0, `${name} at ${pace}`);
    }
  }
  const wayBack: Ground = { under: ([x, y, z]) => steps(...STAIRS.carved).under([-x, y, z]) };
  assert.equal(leftGround(descend(wayBack, 8, () => ({ forward: -1, turn: 0 }))), 0);
});

test('stopping and starting on the steps keeps the ground too', () => {
  const ground = steps(...STAIRS.carved);
  assertFooted(descend(ground, 20, (tick) => ({ forward: tick % 50 < 20 ? 1.7 : 0, turn: Math.sin(tick / 40) * 0.2 })), ground, 'stop and go');
});

test('slopes are walked and run down on foot', () => {
  for (const grade of [0.1, 0.4, 0.8, 1.1]) {
    const ground = slope(grade);
    for (const pace of Object.values(PACES)) assertFooted(descend(ground, 6, () => ({ forward: pace, turn: 0 })), ground, `slope ${grade} at ${pace}`);
  }
});

test('a drop taller than a step is still a fall, and a jump still leaves the steps', () => {
  const cliff: Ground = { under: (direction) => ({ radius: RADIUS - (eastOf(direction) > 1 ? STEP_DOWN + 0.05 : 0) }) };
  assert.ok(leftGround(descend(cliff, 4, () => ({ forward: 1, turn: 0 }))) > 10);
  const jumping = descend(steps(...STAIRS.carved), 4, (tick) => ({ forward: 1, turn: 0, jump: tick >= 90 && tick < 95 }));
  assert.ok(leftGround(jumping.slice(0, 90)) === 0 && leftGround(jumping.slice(90)) > 20);
  assert.ok(jumping.at(-1)!.grounded);
});

const up = normalize([-0.318, 0.549, -0.773]);
const ahead = normalize(sub([0, 1, 0], scale(up, up[1])));
const models = rockModels(7);
const model = models.findIndex(({ kind }) => kind === 'temple');
const temple: Rock = { kind: 'temple', model, foot: scale(up, PLANET.radius), up, ahead, aside: cross(ahead, up), size: 1, reach: models[model]!.widest, top: models[model]!.top, own: 0.5 };
const { topAt } = rocksFrom(buildPlanet(7), models, [[temple], [], [], []], () => true);
const land: Ground = { under: (direction) => ({ radius: Math.max(PLANET.radius, topAt(direction)) }) };

function followed(points: readonly Vec3[], pace: number): readonly WalkerState[] {
  const simulation = createSimulation(land, normalize(points[0]!));
  simulation.teleport(normalize(points[0]!), sub(points[1]!, points[0]!));
  const states: WalkerState[] = [];
  let next = 1;
  while (next < points.length && states.length < 60 * 120) {
    const { position, forward } = simulation.walker();
    const over = normalize(position);
    const flat = tangentPart(sub(points[next]!, position), over);
    if (length(flat) < 0.6) {
      next += 1;
      continue;
    }
    const toward = normalize(flat);
    const off = Math.atan2(dot(toward, cross(forward, over)), dot(toward, forward));
    simulation.step({ forward: pace * Math.max(0, Math.cos(off)), turn: Math.max(-2.2, Math.min(2.2, off * 4)) }, TICK);
    states.push(simulation.walker());
  }
  assert.equal(next, points.length, 'did not arrive');
  return states;
}

test('the carved stair is walked and run down from the temple without leaving the ground', () => {
  const way = Array.from({ length: 90 }, (_, index) => placeOn(temple, onStair(0.93 - index * 0.01, 0)));
  for (const pace of [PACES.walk, PACES.sprint]) {
    const states = followed(way, pace);
    assert.ok(length(states[0]!.position) - length(states.at(-1)!.position) > 28);
    assertFooted(states, land, `carved stair at ${pace}`);
  }
});

test('the steps of the temple itself are walked down from the hall to the plaza', () => {
  const at = (front: number): Vec3 => fromShrine(shrineOn(temple), [front, 0, 0]);
  const states = followed([at(3), at(6), at(9), at(10.5)], PACES.walk);
  assert.ok(Math.abs(length(states[0]!.position) - length(states.at(-1)!.position) - SHRINE.floor) < 0.1);
  assertFooted(states, land, 'temple steps');
});
