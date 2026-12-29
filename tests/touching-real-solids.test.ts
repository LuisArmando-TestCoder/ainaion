/** @central Hands on the solids that stand in the world: rocks, trees, the great temple and the hotel. He walks into them from a few sides, and wherever stone or wood stands within an arm's length once he has stopped, a hand lies at it and no arm trembles. The judge asks the ground itself, so it knows nothing of the kind of solid. Give every new kind of solid a test here. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { length, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { type Ground, planetGround } from '../src/engine/physics/index.ts';
import { buildPlanet, clearOfGrounds, createForest, createRocks, FIRST_HOME, fromShrine, hotelGround, PLANET, ringAround, rootSpace, SHRINE, templeOn, templeTopAt, TREE_KINDS, WORLD_SEED } from '../src/engine/world/index.ts';
import { hotelFrame, worldOfHotel } from '../src/engine/world/hotel/hotel-site.ts';
import { assertHandRests, assertNoArmTrembles, assertRestingHandsLie, assertStrokes, isWallWithinReach, SETTLED_TICKS, type Walked, walked } from './support/wall-walks.ts';

const WALK_TICKS = 330;
const STROKE_TICKS = 160;
const planet = buildPlanet(WORLD_SEED);
const isClear = clearOfGrounds(planet);
const START_AWAY = 1.5;

interface Approach {
  readonly from: Vec3;
  readonly toward: Vec3;
}

const approachesTo = (up: Vec3, reach: number): readonly Approach[] => ringAround(up, reach + START_AWAY, 4).map((from) => ({ from, toward: tangentPart(sub(up, from), from) }));

function assertAnswered(walks: readonly Walked[], least: number): void {
  walks.forEach(assertNoArmTrembles);
  const settled = walks.filter(({ stoppedFor }) => stoppedFor > SETTLED_TICKS);
  settled.forEach(assertRestingHandsLie);
  const atWalls = settled.filter(isWallWithinReach);
  assert.ok(atWalls.length >= least, `only ${atWalls.length} walks of ${walks.length} ended at a wall`);
  atWalls.forEach(assertHandRests);
}

const rocks = createRocks(planet, isClear);
const UPRIGHT_WALKS = { mesa: 0, butte: 0, spire: 1, pillar: 2, bluff: 1 } as const;
for (const [kind, least] of Object.entries(UPRIGHT_WALKS)) {
  test(`into the real ${kind}: a hand lies at the stone where it stands upright`, () => {
    const ground = planetGround(planet, undefined, undefined, undefined, undefined, rocks);
    const walks = rocks.all.filter((rock) => rock.kind === kind).slice(0, 2).flatMap(({ up, reach }) => approachesTo(up, reach)).map(({ from, toward }) => walked(ground, from, toward, WALK_TICKS));
    assertAnswered(walks, least);
  });
}

test('into real trees of every kind: a hand lies at the trunk', () => {
  const forest = createForest(planet, isClear);
  while (forest.plantFrom(normalize(FIRST_HOME)));
  const ground = planetGround(planet, undefined, undefined, forest);
  const trees = forest.plots().flatMap((plot) => plot.trees);
  const walks = TREE_KINDS.flatMap((kind) => trees.filter((tree) => tree.kind === kind).slice(0, 1).flatMap(({ up }) => approachesTo(up, 0).slice(0, 2))).map(({ from, toward }) => walked(ground, from, toward, WALK_TICKS));
  assertAnswered(walks, walks.length);
});

test('into and along the walls of the great temple: a hand lies at the stone and strokes it', () => {
  const temple = templeOn(planet)!;
  const ground = planetGround(planet, undefined, undefined, undefined, undefined, { topAt: (direction) => templeTopAt(temple, direction) });
  const { hall } = SHRINE;
  const nearWalls: readonly (readonly [from: Vec3, to: Vec3])[] = [[[0, 0, hall.side - 2], [0, 0, hall.side]], [[0, 0, 2 - hall.side], [0, 0, -hall.side]], [[2 - hall.front, 0, 0], [-hall.front, 0, 0]]];
  const walks = nearWalls.map(([from, to]) => {
    const start = fromShrine(temple.shrine, from);
    return walked(ground, normalize(start), sub(fromShrine(temple.shrine, to), start), WALK_TICKS);
  });
  assertAnswered(walks, walks.length);
  const [from, to] = [fromShrine(temple.shrine, [-7, 0, hall.side - 0.5]), fromShrine(temple.shrine, [0, 0, hall.side - 0.5])];
  const along = walked(ground, normalize(from), sub(to, from), STROKE_TICKS);
  assertNoArmTrembles(along);
  assertStrokes(along);
});

test('into the walls of the hotel: a hand lies at the stone', () => {
  const space = rootSpace({ foot: scale(normalize([0.3, 0.8, 0.4]), PLANET.radius), inward: [0.2, 0.1, 1] });
  const hotel = hotelGround(space);
  const frame = hotelFrame(space);
  const floor = length(frame.foot);
  const ground: Ground = { under: (direction) => ({ radius: Math.max(floor, hotel.topUnder(direction, floor, 3)) }), isSolid: hotel.holds };
  const walks = [-6, -3, 3, 6].flatMap((aside) => [-1, 1].map((way) => walked(ground, normalize(worldOfHotel(frame, [6.3, 0, aside])), scale(frame.ahead, way), WALK_TICKS)));
  assertAnswered(walks, 4);
});
