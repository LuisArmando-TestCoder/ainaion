/** @central Holds the first quarter of an hour at the lake to what it promises: a glass stands within reach behind the deck chairs, goes along to the seat, its brim comes to the lips and no joint is forced, it is never used up, rings come nearer the stiller somebody sits, and an animal that would flee from a walker comes up to one who sits still. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JOINTS } from '../src/engine/body/anatomy.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { createCreature, headOf, stepCreature } from '../src/engine/life/creature.ts';
import { DUNE_SKINK } from '../src/engine/life/species.ts';
import { createStillness, STILLNESS } from '../src/engine/life/stillness.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/vec3.ts';
import { createHandling, createHighland, createRises, createSeating, createSimulation, type Ground, HANDLING, lipsOf, RISES, SIPPING, type Simulation, standingWaterOn } from '../src/engine/physics/index.ts';
import { besideOther, groundOfFrames, NO_BRIDGES } from '../src/engine/world/bridges/index.ts';
import { builtChalet, framedChalet, laidIn } from '../src/engine/world/chalet/index.ts';
import { THING_ROW_FLOATS } from '../src/engine/world/laid-things.ts';
import { restsIn } from '../src/engine/world/resting-places.ts';
import { buildPlanet, openWaterOf, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';
import { rootSpace } from '../src/engine/world/roots/root-space.ts';
import { EAST, FLAT, pointAt } from './support/terrains.ts';
import { RIFT_OF_THE_WORLD, VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const RADIUS = 2400;
const STEP = 1 / 60;
const STILL = { forward: 0, turn: 0 };
const house = builtChalet({ up: [0, 1, 0], ahead: [1, 0, 0] }, { radius: RADIUS, heightAt: () => 0 });
const place = laidIn(house);
const built = groundOfFrames([framedChalet(house)]);
const inWorld = ([x, y, z]: Vec3): Vec3 => add(house.foot, add(scale(house.ahead, x), add(scale(house.up, y), scale(house.aside, z))));
const inHouse = (at: Vec3): Vec3 => [dot(sub(at, house.foot), house.ahead), dot(sub(at, house.foot), house.up), dot(sub(at, house.foot), house.aside)];
const glasses = place.things.flatMap((thing, nth) => (thing.drink ? [{ ...thing, drink: thing.drink, nth }] : []));

function visitorBehind([x, , z]: Vec3): Simulation {
  const spot = inWorld([x - 0.75, house.house.plan.deck.top, z]);
  const ground: Ground = { under: (way) => ({ radius: Math.max(RADIUS - 2, built.topUnder(normalize(way), Math.hypot(...spot), 0.55)) }), wood: { isPost: () => false, holds: built.touches }, freeAt: built.freeAt };
  const simulation = createSimulation(ground, normalize(spot), normalize(sub(inWorld([x, 0, z]), inWorld([x - 0.75, 0, z]))), undefined, undefined, undefined, undefined, undefined, createSeating(() => restsIn(house, place.accepts)), undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, createHandling([place]));
  for (let step = 0; step < 20; step++) simulation.step(STILL, STEP);
  return simulation;
}

function walkOver(simulation: Simulation, spots: readonly Vec3[]): void {
  for (const spot of spots) for (let step = 0; step < 300; step++) {
    const { position, forward } = simulation.walker();
    const up = normalize(position);
    const away = tangentPart(sub(inWorld(spot), position), up);
    if (length(away) < 0.15) break;
    const aside = dot(normalize(away), cross(forward, up));
    const isAhead = dot(normalize(away), forward) > 0.8;
    simulation.step({ forward: isAhead ? 0.5 : 0, turn: Math.max(-1, Math.min(1, isAhead ? aside * 3 : Math.sign(aside))) }, STEP);
  }
}

interface Watched {
  readonly seconds: number;
  readonly leap: number;
  readonly forced: number;
}

function until(simulation: Simulation, isDone: () => boolean, most: number, look: () => void = () => undefined): Watched {
  let [seconds, leap, forced, body] = [0, 0, 0, simulation.body()];
  while (!isDone() && seconds < most) {
    simulation.step(STILL, STEP);
    seconds += STEP;
    const next = simulation.body();
    leap = Math.max(leap, ...JOINTS.map((joint) => distanceBetween(next[joint], body[joint])));
    forced = Math.max(forced, worstExcess(next).degrees);
    body = next;
    look();
  }
  return { seconds, leap, forced };
}

test('a glass is taken up, carried to the deck chair and drunk from as often as one likes', () => {
  assert.equal(glasses.length, 2);
  const [glass] = glasses;
  const simulation = visitorBehind(glass!.at);
  assert.equal(simulation.atHand()?.name, glass!.name);
  assert.ok(simulation.tendAtHand());
  assert.ok(until(simulation, () => simulation.handling.isCarrying(), 9).seconds < 9, 'the glass is never taken');
  until(simulation, () => false, 1.2);
  const [chair] = place.accepts.filter(({ how }) => how.does === 'sits' && (how.leans ?? 0) > 20).sort((one, other) => other.where.at[2] - one.where.at[2]);
  const [x, , z] = chair!.where.at;
  walkOver(simulation, [[glass!.at[0] - 0.7, 0, z + 0.62], [x - 0.3, 0, z + 0.62]]);
  until(simulation, () => simulation.atHand()?.does === 'sit', 4);
  assert.equal(simulation.atHand()?.does, 'sit', `no seat is offered to whoever holds a glass at ${inHouse(simulation.walker().position).map((value) => value.toFixed(2)).join()}`);
  assert.ok(simulation.tendAtHand());
  assert.ok(until(simulation, () => simulation.seating.share() === 1, 16).seconds < 16, 'nobody ever sat down');
  for (const sip of [1, 2]) {
    until(simulation, () => false, 0.5);
    let [nearest, swallows, tips] = [Infinity, 0, 0];
    assert.ok(simulation.tendAtHand());
    const seen = until(simulation, () => false, SIPPING.seconds + 0.5, () => {
      const row = simulation.handling.rows().subarray(glass!.nth * THING_ROW_FLOATS);
      const [turn, tilt] = [row[3]!, row[7]!];
      const [out, up] = [glass!.drink.out * Math.cos(tilt) + glass!.drink.brim * Math.sin(tilt), glass!.drink.brim * Math.cos(tilt) - glass!.drink.out * Math.sin(tilt)];
      const brim = inWorld([row[4]! + out * Math.cos(turn), row[5]! + up, row[6]! + out * Math.sin(turn)]);
      if (tilt > SIPPING.tilt * 0.9) nearest = Math.min(nearest, distanceBetween(brim, lipsOf(simulation.body())));
      tips = Math.max(tips, tilt);
      swallows += simulation.noises().filter(({ kind }) => kind === 'sip').length;
    });
    assert.ok(nearest < 0.025, `sip ${sip}: the brim stays ${nearest.toFixed(3)} m from the lips`);
    assert.ok(seen.leap < 0.06 && seen.forced < 6, `sip ${sip}: a joint leapt ${seen.leap.toFixed(3)} m and was forced ${seen.forced.toFixed(1)} degrees`);
    assert.ok(swallows === 1 && tips > SIPPING.tilt * 0.99);
    assert.ok(simulation.seating.isSeated() && simulation.handling.isCarrying(), 'he got up or lost the glass');
  }
});

test('a glass is felt where it stands by hands and feet, just as it is drawn, and only where it stands now', () => {
  const handling = createHandling([place]);
  const ground = handling.withThings({ under: () => ({ radius: RADIUS }), isSolid: () => false, get sea() { return 7; } });
  const freeIn = ([x, y, z]: Vec3): number => ground.freeAt!(inWorld([x, y, z]), 1);
  assert.equal(ground.sea, 7);
  for (const { at: [x, y, z], drink } of glasses) {
    const gap = freeIn([x + drink.out + 0.01, y + drink.brim - 0.002, z]);
    assert.ok(Math.abs(gap - 0.01) < 0.002, `${gap} m instead of 0.01`);
    assert.ok(ground.isSolid!(inWorld([x, y + 0.05, z])) && !ground.isSolid!(inWorld([x, y + drink.brim + 0.02, z])));
  }
  const { nth, at: [x, y, z] } = glasses[0]!;
  const wrap = HANDLING.wrap;
  handling.place([{ thing: nth, at: [(x - 0.4) * wrap, y * wrap, z * wrap], turn: 0 }]);
  assert.ok(!ground.isSolid!(inWorld([x, y + 0.05, z])) && ground.isSolid!(inWorld([x - 0.4, y + 0.05, z])), 'the body stayed behind');
});

test('rings come nearer and more often the stiller somebody sits, and only on deep water', () => {
  const who = { position: pointAt(0, 0), forward: EAST };
  const ringsAt = (stillness: number, depth = 2): readonly number[] => {
    const rises = createRises(() => ({ radius: length(who.position), deep: depth }));
    return Array.from({ length: 6000 }, () => rises.step(who, stillness, 0.1)).flatMap((rise) => (rise ? [distanceBetween(rise.at, who.position)] : []));
  };
  const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
  const [restless, still] = [ringsAt(RISES.from), ringsAt(1)];
  assert.ok(still.length > 1.5 * restless.length && mean(still) < 0.6 * mean(restless));
  assert.deepEqual([ringsAt(0).length, ringsAt(1, 0.1).length], [0, 0]);
});

test('on the lake of the world rings rise within minutes before the chairs of its chalet, each on the water of the lake', () => {
  const { chalet, rivers } = VOLUNA_OF_THE_WORLD;
  const planet = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
  const lake = VOLUNA_OF_THE_WORLD.shape.radius + rivers!.lakesOf(WORLD_SEED)[0]!.level;
  const space = rootSpace({ foot: scale(RIFT_OF_THE_WORLD.up, 1000), inward: RIFT_OF_THE_WORLD.inward });
  const highland = createHighland(space, (up) => surfaceRadius(planet, up), besideOther(NO_BRIDGES, chalet!.groundOf(WORLD_SEED)), openWaterOf(planet));
  const { frame, accepts } = chalet!.laidOf(WORLD_SEED)!;
  const chairs = restsIn(frame, accepts).filter(({ at }) => surfaceRadius(planet, normalize(at)) < lake - RISES.shallowest);
  assert.ok(chairs.length >= 2, 'no seat stands over the lake');
  for (const { at, faces } of chairs) {
    highland.attend(at);
    const ground = highland.withRoots({ under: () => ({ radius: 0 }) }, () => at, space.reaches);
    const rises = createRises(standingWaterOn(ground));
    const rings = Array.from({ length: 3000 }, () => rises.step({ position: at, forward: faces }, 1, 0.1)).flatMap((ring) => ring ?? []);
    assert.ok(rings.length >= 15, `only ${rings.length} rings in five minutes`);
    assert.ok(rings.every((ring) => Math.abs(length(ring.at) - lake) < 0.05), 'a ring lies off the water');
  }
});

test('an animal comes up to whoever sits still and keeps away from whoever does not', () => {
  const nearestTo = (calm: number): number => {
    let skink = createCreature(DUNE_SKINK, pointAt(30, 0), EAST, FLAT, 5);
    const stranger = { position: pointAt(0, 0), forward: EAST, speed: 0, calm };
    let nearest = Infinity;
    for (let step = 0; step < 240 / STEP; step++) {
      skink = stepCreature(skink, { seconds: step * STEP, stranger, sounds: [] }, STEP, FLAT);
      nearest = Math.min(nearest, distanceBetween(headOf(skink), stranger.position));
    }
    return nearest;
  };
  const [met, missed] = [nearestTo(1), nearestTo(0)];
  assert.ok(met < DUNE_SKINK.curiosityDistance, `it came no nearer than ${met.toFixed(1)} m`);
  assert.ok(missed > DUNE_SKINK.startleDistance && missed > met, `it came as near as ${missed.toFixed(1)} m`);
});

test('stillness takes its time to come, goes at once when somebody stirs and never asks for more', () => {
  const stillness = createStillness();
  for (let seconds = 0; seconds < 3 * STILLNESS.comesIn; seconds++) stillness.step(true, 1);
  assert.equal(stillness.now(), 1);
  const restore = stillness.keep();
  for (let seconds = 0; seconds < STILLNESS.goesIn; seconds++) stillness.step(false, 1);
  assert.ok(stillness.now() < 1e-9);
  restore();
  assert.equal(stillness.now(), 1);
});
