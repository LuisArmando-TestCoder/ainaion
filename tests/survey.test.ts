import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freeGroundOn, mayTowerOn, packSurvey, sitesOn, surveyPatiently, unpackSurvey } from '../src/app/survey.ts';
import { routeThrough } from '../src/engine/life/index.ts';
import { hurried } from '../src/engine/math/index.ts';
import { giantRoute } from '../src/engine/physics/index.ts';
import { buildPlanet, createRocks, mooringsOf, revealingTreeOf, rockModels, rocksFrom, templeOn, WORLD_SEED } from '../src/engine/world/index.ts';

const planet = buildPlanet(WORLD_SEED);
const sites = sitesOn(planet);
const models = rockModels(WORLD_SEED);
const survey = hurried(surveyPatiently(planet, sites, models));

test('a packed survey unpacks to exactly the same world', () => {
  assert.deepEqual(unpackSurvey(packSurvey(survey)), survey);
});

test('the room of the revealing tree survives packing, so the world that everyone opens has it too', () => {
  const temple = templeOn(planet)!;
  assert.deepEqual(unpackSurvey(packSurvey(survey)).revealingTree, revealingTreeOf(temple));
  assert.equal(survey.revealingTree?.free, 11);
});

test('the surveyed world is the one that planning each part finds', () => {
  const route = giantRoute(planet, sites.tree.up);
  assert.deepEqual(survey.route, route.points);
  const isFree = freeGroundOn(planet, sites, routeThrough(survey.route));
  const planned = createRocks(planet, isFree, mayTowerOn(planet, sites.home));
  const surveyed = rocksFrom(planet, models, survey.rocks, isFree);
  assert.deepEqual(surveyed.all, planned.all);
  planned.all.filter((_, index) => index % 40 === 0).forEach(({ up }) => assert.equal(surveyed.topAt(up), planned.topAt(up)));
  assert.deepEqual(survey.moorings, mooringsOf(planet, (direction, metres) => !planned.near(direction, metres)));
});

test('the survey fills every part of the world', () => {
  assert.ok(survey.rocks.every((tier) => tier.length > 100));
  assert.ok(survey.paths.length > 100);
  assert.ok(survey.moorings.length > 8);
});
