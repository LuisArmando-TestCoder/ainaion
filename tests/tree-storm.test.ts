/** @central The storm of the tree of light grows from nothing at its edge to its hardest at the heart, slows the being without ever keeping the heart out of reach, and pushes a being who stops back only to where the wind no longer moves them. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/vec3.ts';
import { createSimulation, planetGround } from '../src/engine/physics/simulation.ts';
import { createWalker, headingToward, stepWalker, type WalkerState } from '../src/engine/physics/walker.ts';
import { treeSiteNear } from '../src/engine/world/glow-tree.ts';
import { meadowHomeNear, pastureOf } from '../src/engine/world/home.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { FIRST_HOME } from '../src/engine/world/sky.ts';
import { PLANET, WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { isAtHeart, stormAt, stormLight, stormQuake, stormWindAt, TREE_STORM } from '../src/engine/world/tree-storm.ts';

const STEP = 1 / 60;
const planet = buildPlanet(WORLD_SEED);
const ground = planetGround(planet);
const { base, up, east } = treeSiteNear(meadowHomeNear(FIRST_HOME, pastureOf(planet)), ground);

const placeAt = (metres: number, bearing: number): Vec3 => normalize(rotateAround(up, rotateAround(east, up, bearing), metres / PLANET.radius));
test('everything about the storm grows together from its edge to its heart, and nothing of it is felt outside', () => {
  let before = { wind: 0, light: 0, quake: 0 };
  for (let metres = TREE_STORM.reach - 1; metres > 1; metres -= 1) {
    const place = scale(normalize(rotateAround(up, rotateAround(east, up, 1), metres / length(base))), length(base));
    const { share, outward } = stormAt(base, place);
    const now = { wind: length(stormWindAt(base, place)), light: stormLight(share), quake: stormQuake(share) };
    assert.ok(now.wind > before.wind && now.light > before.light && now.quake > before.quake, `weaker at ${metres} m`);
    assert.ok(now.wind - before.wind < 1, 'the wind jumps');
    assert.ok(dot(outward, tangentPart(sub(place, base), normalize(place))) > 0, 'it blows inward');
    before = now;
  }
  assert.equal(stormAt(base, scale(placeAt(TREE_STORM.reach + 4, 1), length(base))).share, 0);
});

const headwindOn = (walker: WalkerState): number => {
  const { share, outward } = stormAt(base, walker.position);
  return -share * dot(outward, walker.forward);
};
const steppedToward = (walker: WalkerState, forward: number): WalkerState => stepWalker(walker, { forward, turn: Math.max(-1, Math.min(1, headingToward(walker, sub(base, walker.position)) * 3)), headwind: headwindOn(walker) }, STEP, ground, ground.sea).state;
const standing = (metres: number, bearing: number): WalkerState => createWalker(placeAt(metres, bearing), sub(base, placeAt(metres, bearing)), ground);

test('from every side the heart can be reached at a walk, slower and slower', () => {
  for (const bearing of [0, 0.8, 1.6, 2.4, 3.1, 3.9, 4.7, 5.5]) {
    let walker = standing(TREE_STORM.reach - 4, bearing);
    let seconds = 0;
    let fastestFar = 0;
    let slowestNear = Infinity;
    for (; seconds < 240 && !isAtHeart(base, walker.position); seconds += STEP) {
      walker = steppedToward(walker, 1);
      const metres = distanceBetween(walker.position, base);
      if (metres > 60) fastestFar = Math.max(fastestFar, walker.speed);
      if (metres < 12) slowestNear = Math.min(slowestNear, walker.speed);
    }
    assert.ok(seconds < 200, `not there after ${seconds.toFixed(0)} s from bearing ${bearing}, ${distanceBetween(walker.position, base).toFixed(1)} m away`);
    assert.ok(slowestNear > 0.15 && slowestNear < fastestFar * 0.6, `${slowestNear.toFixed(2)} against ${fastestFar.toFixed(2)} m/s`);
  }
});

test('a being who stops is walked backward by the wind, but never out of the storm', () => {
  let walker = standing(20, 2);
  let fastest = 0;
  for (let seconds = 0; seconds < 400; seconds += STEP) {
    walker = steppedToward(walker, 0);
    fastest = Math.min(fastest, walker.speed);
  }
  const metres = distanceBetween(walker.position, base);
  assert.ok(fastest < -0.1, 'the wind does not push');
  assert.ok(metres > 24 && metres < TREE_STORM.reach, `${metres.toFixed(1)} m from the tree`);
  assert.ok(Math.abs(walker.speed) < 0.05, 'it never comes to rest');
});

test('close to the tree the whole body answers: both hands up, no joint jumps, planted feet stay', () => {
  const at = placeAt(16, 2);
  const simulation = createSimulation(ground, at, sub(base, at), base);
  let before = simulation.body();
  for (let seconds = 0; seconds < 14; seconds += STEP) {
    const walker = simulation.walker();
    simulation.step({ forward: seconds < 8 ? 1 : 0, turn: headingToward(walker, sub(base, walker.position)) }, STEP);
    const now = simulation.body();
    if (seconds > 1) for (const joint of ['head', 'handL', 'handR', 'elbowL', 'elbowR', 'ankleL', 'ankleR', 'toeL', 'toeR'] as const) assert.ok(distanceBetween(now[joint], before[joint]) < 0.11, `${joint} jumped ${distanceBetween(now[joint], before[joint]).toFixed(2)} m at ${seconds.toFixed(1)} s`);
    before = now;
  }
  assert.ok(simulation.shield().raise > 0.9 && simulation.shield().other > 0.9, 'a hand stayed down');
});
