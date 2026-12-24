import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freeGroundOn, landRadius, sitesOn, surveyPatiently } from '../src/app/survey.ts';
import { STAIRS_VIEW, stairsViews } from '../src/app/stairs-view.ts';
import { routeThrough } from '../src/engine/life/index.ts';
import { add, cross, distanceBetween, dot, hurried, length, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { createSimulation, createTimbers, planetGround, stepBoard, TIMBER_PLAY } from '../src/engine/physics/index.ts';
import { buildPlanet, buildTimber, type Deck, rockModels, PLANET, rocksFrom, TERRAIN, TIMBER_PLAN, WORLD_SEED } from '../src/engine/world/index.ts';

const TICK = 1 / 60;
const planet = buildPlanet(WORLD_SEED);
const models = rockModels(WORLD_SEED);
const survey = hurried(surveyPatiently(planet, sitesOn(planet), models));
const rocks = rocksFrom(planet, models, survey.rocks, freeGroundOn(planet, sitesOn(planet), routeThrough(survey.route)));
const land = planetGround(planet, undefined, undefined, undefined, undefined, rocks);
const work = buildTimber(survey.timber, rocks.all, models, landRadius(planet, rocks));
const decksOf = (kind: Deck['kind']): readonly Deck[] => work.decks.filter((deck) => deck.kind === kind);

function walkAlong(start: Vec3, points: readonly Vec3[], pace: number, most: number) {
  const timbers = createTimbers(work);
  const heading = sub(points[1]!, points[0]!);
  const simulation = createSimulation(land, start, heading, undefined, undefined, timbers);
  simulation.teleport(start, heading);
  let [next, seconds, mostAwake, deepest, aloft] = [0, 0, 0, 0, 0];
  while (seconds < most) {
    const { position, forward } = simulation.walker();
    const up = normalize(position);
    const flat = (point: Vec3): Vec3 => tangentPart(sub(point, position), up);
    while (next < points.length && length(flat(points[next]!)) < 0.6) next += 1;
    if (next >= points.length) break;
    const toward = normalize(flat(points[next]!));
    const off = Math.atan2(dot(toward, cross(forward, up)), dot(toward, forward));
    simulation.step({ forward: pace * Math.max(0, Math.cos(off)), turn: Math.max(-2.2, Math.min(2.2, off * 4)) }, TICK);
    seconds += TICK;
    mostAwake = Math.max(mostAwake, timbers.awake());
    deepest = Math.max(deepest, length(position) - length(simulation.walker().position));
    aloft += !simulation.walker().grounded || simulation.walker().air > 0 ? 1 : 0;
  }
  return { simulation, timbers, hasArrived: next >= points.length, mostAwake, deepest, aloft };
}

const climbOf = (which: number): readonly Vec3[] => [...decksOf('stair')[which]!.at].reverse().concat([decksOf('landing')[which]!.at[1]!]);

test('some canyon rocks carry spiral stairs, and ropes join their tops', () => {
  assert.ok(survey.timber.stairs.length >= 6);
  assert.ok(survey.timber.bridges.length >= 6);
  assert.ok(work.feet.filter(({ turns }) => turns > 1.3).length >= 3);
  survey.timber.bridges.forEach(({ from, to }) => assert.ok(distanceBetween(from, to) <= TIMBER_PLAN.bridge.longest + 0.01));
});

const canyons = rocks.all.flatMap(({ kind }, index) => ((TIMBER_PLAN.carriers as readonly string[]).includes(kind) ? [index] : []));
const reachedFrom = (start: number): ReadonlySet<number> => {
  const reached = new Set([start]);
  for (const rock of reached) survey.timber.bridges.forEach(({ rocks: ends }) => ends.includes(rock) && ends.forEach((end) => reached.add(end)));
  return reached;
};

test('every canyon rock can be reached on foot, by its own stair or over bridges', () => {
  const climbed = new Set(survey.timber.stairs.flatMap(({ rock }) => [...reachedFrom(rock)]));
  assert.deepEqual(canyons.filter((rock) => !climbed.has(rock)), []);
  assert.ok(survey.timber.bridges.length >= 75);
});

test('no bridge hangs over the road of the giants or touches the ground', () => {
  const isFree = freeGroundOn(planet, sitesOn(planet), routeThrough(survey.route));
  decksOf('bridge').forEach(({ at }) => at.slice(8, -8).forEach((plank) => {
    assert.ok(isFree(normalize(plank), 1));
    assert.ok(length(plank) - land.under(normalize(plank)).radius > 2);
  }));
});

test('the last canyon hangs on the route from home and has level ground facing the open air', () => {
  const { rock, at, facing } = survey.timber.lastCanyon!;
  const { home } = sitesOn(planet);
  const nearest = [...survey.timber.stairs].sort((a, b) => distanceBetween(rocks.all[a.rock]!.up, home) - distanceBetween(rocks.all[b.rock]!.up, home))[0]!;
  assert.ok(reachedFrom(nearest.rock).has(rock));
  const up = normalize(at);
  assert.ok(Math.abs(dot(facing, up)) < 1e-6 && Math.abs(length(facing) - 1) < 1e-6);
  assert.ok(Math.abs(length(at) - land.under(up).radius) < 0.05);
  [10, 25, 45, 60].forEach((metres) => assert.ok(length(at) - land.under(normalize(add(at, scale(facing, metres)))).radius > 6));
});

test('the being walks up the stairs to the top, boards fall under it and lie still', () => {
  const foot = work.feet[0]!;
  const { simulation, timbers, hasArrived, mostAwake, deepest } = walkAlong(foot.at, climbOf(0), 3.3, 90);
  assert.ok(hasArrived);
  assert.ok(deepest < 0.4);
  assert.ok(length(simulation.walker().position) - land.under(normalize(foot.at)).radius > 14);
  assert.ok(mostAwake > 0 && mostAwake <= TIMBER_PLAY.mostAwake);
  const already = createTimbers(work).fallen().length;
  for (let tick = 0; tick < 900 && timbers.awake() > 0; tick++) simulation.step({ forward: 0, turn: 0 }, TICK);
  assert.equal(timbers.awake(), 0);
  assert.ok(timbers.fallen().length > already);
  const { revision } = timbers.boards();
  const lying = JSON.stringify(timbers.fallen());
  for (let tick = 0; tick < 60; tick++) simulation.step({ forward: 0, turn: 0 }, TICK);
  assert.equal(timbers.boards().revision, revision);
  assert.equal(JSON.stringify(timbers.fallen()), lying);
});

test('the being walks and runs down the wooden stairs without leaving the ground, and boards still fall', () => {
  for (const [which, pace] of [[0, 1], [0, 3.3], [1, 3.3], [8, 1.7]] as const) {
    const way = [...climbOf(which)].reverse();
    const { simulation, hasArrived, mostAwake, aloft } = walkAlong(way[0]!, way, pace, 160);
    assert.ok(hasArrived, `stair ${which} at ${pace}`);
    assert.ok(length(way[0]!) - length(simulation.walker().position) > 10);
    assert.equal(aloft, 0, `stair ${which} at ${pace}: off the ground`);
    assert.ok(mostAwake > 0);
  }
});

test('the being crosses a rope bridge, which gives under it', () => {
  const bridge = decksOf('bridge')[0]!;
  const { timbers, hasArrived, deepest } = walkAlong(bridge.at[0]!, bridge.at, 3, 40);
  assert.ok(hasArrived);
  assert.ok(deepest < 0.3);
  assert.ok(Math.abs(timbers.sways()[bridge.sways * 8]!) > 0.001);
});

test('a board that lies on the ground can be kicked away', () => {
  const timbers = createTimbers(work);
  const lying = timbers.fallen()[0]!;
  const up = normalize(lying);
  const aside = normalize(cross(up, [0, 1, 0]));
  const start = normalize(add(lying, scale(aside, 2)));
  const simulation = createSimulation(land, start, scale(aside, -1), undefined, undefined, timbers);
  simulation.teleport(start, scale(aside, -1));
  for (let tick = 0; tick < 150; tick++) simulation.step({ forward: 3.3, turn: 0 }, TICK);
  for (let tick = 0; tick < 600 && timbers.awake() > 0; tick++) simulation.step({ forward: 0, turn: 0 }, TICK);
  assert.equal(timbers.awake(), 0);
  assert.ok(Math.min(...timbers.fallen().map((at) => distanceBetween(at, lying))) > 0.05);
});

test('a falling board comes to rest on the ground, not in it', () => {
  const floor = 100;
  let motion = { at: [0, 104, 0] as Vec3, turn: [0.3, 0.1, 0.2, 0.92] as const, velocity: [1, 0, 0] as Vec3, spin: [2, 1, -1] as Vec3, stillFor: 0, awakeFor: 0 };
  let isStill = false;
  for (let tick = 0; tick < 900 && !isStill; tick++) {
    const next = stepBoard(motion, [0.75, 0.025, 0.14], () => floor, TICK);
    motion = { ...next.motion, turn: next.motion.turn as typeof motion.turn };
    isStill = next.isStill;
  }
  assert.ok(isStill);
  assert.ok(length(motion.at) > floor && length(motion.at) < floor + 0.2);
});

test('each stair can be seen from open ground at its foot', () => {
  const shown = stairsViews(work.feet, (direction) => land.under(direction).radius, PLANET.radius + TERRAIN.seaLevel);
  const views = work.feet.map((_, visit) => shown(visit)!);
  assert.equal(new Set(views.map(({ at }) => at.join())).size, work.feet.length);
  assert.ok(views.every(({ at }) => work.feet.some((foot) => PLANET.radius * distanceBetween(foot.at, at) < STAIRS_VIEW.metres + 1)));
});

test('away from the stairs the ground is the bare land', () => {
  const { home } = sitesOn(planet);
  const away = normalize(home);
  const timbers = createTimbers(work);
  timbers.expect(away);
  const decked = timbers.withDecks(land);
  assert.equal(decked.under(away).radius, land.under(away).radius);
  assert.equal(timbers.holds(scale(away, land.under(away).radius)), false);
});
