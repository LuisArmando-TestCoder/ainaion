import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { type ClueLand, placeCluesPatiently } from '../src/app/clue-places.ts';
import { createSanctuaries } from '../src/app/sanctuaries.ts';
import { freeGroundOn, sitesOn, surveyPatiently } from '../src/app/survey.ts';
import { routeThrough } from '../src/engine/life/index.ts';
import { distanceBetween, dot, hurried, length, normalize, scale, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { biomeOnGround, buildPlanet, BY_NIGHT, canWrite, clearOfSnowWild, clearOfTrees, CLUE_MESSAGES, CLUE_STONE, type ClueName, createFences, createForest, createGroundMap, DAY_SECONDS, hangingWoods, KINDS, KNITTED, nearestGardenGate, PLANET, ringAround, rockModels, rocksFrom, SEA_RADIUS, sierraTrails, stoneSize, sunDirection, surfaceRadius, templeOn, templeTopAt, TO_SATURN, WORLD_SEED } from '../src/engine/world/index.ts';
import { CLUE_CHAMBER } from '../src/engine/world/script/clue-messages.ts';
import { GALLERY_CLUES, SHIP_CLUES, writeInGallery, writeInShip, writeOnRoot } from '../src/engine/world/clues/clue-walls.ts';
import { STONE_LOOK } from '../src/engine/gpu/shaders/clue-stone.wgsl.ts';
import { planGallery } from '../src/engine/world/cave/gallery-plan.ts';
import { isInsideHull } from '../src/engine/world/ship-deck.ts';
import { planRoots } from '../src/engine/world/roots/root-plan.ts';

const planet = buildPlanet(WORLD_SEED);
const sites = sitesOn(planet);
const models = rockModels(WORLD_SEED);
const survey = hurried(surveyPatiently(planet, sites, models));
const openGround = freeGroundOn(planet, sites, routeThrough(survey.route));
const rocks = rocksFrom(planet, models, survey.rocks, openGround);
const forest = createForest(planet, (direction, metres) => openGround(direction, metres) && !rocks.crowdsTrees(direction, metres), hangingWoods(rocks));
const clearOfSnow = clearOfSnowWild(planet.seed);
const radiusAt = (direction: Vec3): number => surfaceRadius(planet, direction);
const trunkAt = (direction: Vec3) => {
  const tree = forest.treeAt(direction);
  return tree && { up: tree.up, collar: KINDS[tree.kind].collar * tree.size };
};
const trails = sierraTrails(planet);
const fences = createFences(planet, trails);
const groundMap = createGroundMap([...survey.paths, ...trails.map(({ path }) => path)], rocks.all.map(({ up, reach }) => ({ up, radius: reach })));
const isFree: ClueLand['isFree'] = (direction, metres) => openGround(direction, metres) && !rocks.near(direction, metres) && clearOfTrees(trunkAt, direction, metres) && clearOfSnow(direction, metres);
const clues = hurried(placeCluesPatiently({ planet, ...sites, temple: templeOn(planet), rocks, trails, fences, paths: survey.paths, moorings: survey.moorings, forest, lastCanyon: survey.timber.lastCanyon, gardenGate: nearestGardenGate(sites.home, planet.seed), ruinsWayIn: (from) => createSanctuaries(planet.seed).wayIn(from, radiusAt), pathMetres: groundMap.pathMetres, isFree }));

const IN_THE_TEMPLE: readonly ClueName[] = ['smallMoon', 'medusasPray', 'otherFace'];
const ELSEWHERE: readonly ClueName[] = ['notToForget', 'followMyHand', 'mostBeautiful', 'noVoice', 'allWhite', 'forgiveUs', ...SHIP_CLUES.map(({ clue }) => clue)];
const nameOf = (words: string): ClueName => (Object.keys(CLUE_MESSAGES) as ClueName[]).find((clue) => CLUE_MESSAGES[clue] === words)!;

test('the clues say what was approved, in letters the world has', () => {
  const approved = readFileSync('tests/clue-messages.txt', 'utf8').trim().split('\n').sort();
  assert.deepEqual(Object.values(CLUE_MESSAGES).sort(), approved);
  for (const words of approved) assert.ok(canWrite(KNITTED, words), words);
});

test('every clue has one place', () => {
  const placed = [...clues.stones().map(({ clue }) => clue), ...ELSEWHERE].sort();
  assert.deepEqual(placed, (Object.keys(CLUE_MESSAGES) as ClueName[]).sort());
});

test('a stone stands on dry, free ground and rises where it is seen', () => {
  for (const { clue, up, root } of clues.stones()) {
    assert.ok(clues.topAt(up) > length(root) + stoneSize(clue).tall, clue);
    if (IN_THE_TEMPLE.includes(clue)) continue;
    assert.ok(radiusAt(up) > SEA_RADIUS && isFree(up, CLUE_STONE.needs) && groundMap.pathMetres(up) > CLUE_STONE.needs, clue);
    assert.ok(Math.abs(length(root) + CLUE_STONE.sinks - radiusAt(up)) < 0.01, clue);
  }
});

test('the stones in the temple stand on its level floor, under the open sky of the court', () => {
  const temple = templeOn(planet)!;
  const floorAt = (direction: Vec3): number => Math.max(radiusAt(direction), templeTopAt(temple, direction));
  for (const { clue, up, root } of clues.stones().filter(({ clue }) => IN_THE_TEMPLE.includes(clue)))
    for (const spot of [up, ...ringAround(up, 1.4)]) assert.ok(Math.abs(floorAt(spot) - length(root) - CLUE_STONE.sinks) < 0.15, `${clue}: ${floorAt(spot) - length(root) - CLUE_STONE.sinks}`);
});

test('whoever reads that the moon is small looks towards Saturn', () => {
  const { up, out } = clues.stones().find(({ clue }) => clue === 'smallMoon')!;
  assert.ok(dot(normalize(tangentPart(TO_SATURN, up)), out) < -0.95);
});

test('the night comes to the stone that can only be read by night', () => {
  for (const { clue, up } of clues.stones().filter(({ clue }) => BY_NIGHT.has(clue))) {
    const heights = Array.from({ length: 100 }, (_, step) => dot(up, sunDirection((step * DAY_SECONDS) / 100)));
    assert.ok(heights.filter((height) => height < STONE_LOOK.night[0]).length > 10, clue);
  }
});

test('the words about grass, dunes and snow stand on grass, sand and snow', () => {
  for (const [clue, ground] of [['firstGrass', 'meadow'], ['sevenPlaces', 'sand'], ['strangeTree', 'snow'], ['earthTooLarge', 'snow']] as const)
    assert.ok(biomeOnGround(planet, clues.stones().find((stone) => stone.clue === clue)!.up)[ground] > 0.9, clue);
});

test('no stone stands in a fence', () => {
  for (const { clue, up } of clues.stones()) assert.ok([0.7, 1.4].every((metres) => ringAround(up, metres).every((spot) => fences.topAt(spot) < radiusAt(spot))), clue);
});

test('the stones stand far from each other', () => {
  const stones = clues.stones();
  stones.forEach(({ up, clue }, index) => stones.slice(index + 1).forEach((other) => assert.ok(distanceBetween(up, other.up) * PLANET.radius > 8, `${clue} and ${other.clue}`)));
});

test('the stone beside the fallen ship comes once and stays', () => {
  const before = clues.stones().length;
  clues.shipFell(scale(sites.home, 420));
  const [stone] = clues.stones().filter(({ clue }) => clue === 'forgiveUs');
  clues.shipFell(scale(normalize(survey.moorings[0]!.up), 420));
  assert.equal(clues.stones().length, before + 1);
  assert.deepEqual(clues.stones().find(({ clue }) => clue === 'forgiveUs'), stone);
  assert.ok(distanceBetween(stone!.up, sites.home) * PLANET.radius < 48);
});

test('the clues on the white walls hang on empty walls', () => {
  const plan = planGallery();
  const signs = writeInGallery(plan, [0, 0, 0]);
  assert.deepEqual(new Set(signs.map(({ message }) => nameOf(message))), new Set(['mostBeautiful', 'noVoice', 'allWhite']));
  for (const { at, out } of signs.filter(({ message }) => nameOf(message) !== 'allWhite'))
    assert.ok(plan.slots.every((slot) => slot.facing[0] !== out[0] || Math.hypot(slot.at[0] - at[0], slot.at[2] - at[2]) > GALLERY_CLUES.clearOfWorks / 2));
});

test('the giants\' words lie on the root, and the rock keeps the words he must not forget', () => {
  assert.deepEqual([...new Set(writeOnRoot(planRoots()).map(({ message }) => nameOf(message)))], ['followMyHand']);
  assert.equal(CLUE_CHAMBER, 'giant hallway');
});

test('the clues in the ship are inside its hull, and one waits for the flight', () => {
  const [always, inFlight] = [writeInShip(false), writeInShip(true)];
  assert.ok([...always, ...inFlight].every(({ at }) => isInsideHull(at)));
  assert.deepEqual([...new Set(inFlight.map(({ message }) => nameOf(message)))], ['distracted']);
});
