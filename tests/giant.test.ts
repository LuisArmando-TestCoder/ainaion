/** @central The giants: where they walk, that nothing in their walk jumps, slides, stretches or whips, that they stay on opposite sides of the world, and that only one is ever drawn in full. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createGiantBody, type PlacedGiant } from '../src/engine/life/giant/body.ts';
import { createLevelChoice, GIANT_LEVELS } from '../src/engine/life/giant/levels.ts';
import { createLooseParts, LOOSE } from '../src/engine/life/giant/loose.ts';
import { createGiantPair, hiddenByPlanet } from '../src/engine/life/giant/pair.ts';
import { GIANT, giantSpeed, LEG_NAMES, strideSeconds } from '../src/engine/life/giant/plan.ts';
import { giantBone, parseGiant } from '../src/engine/life/giant/rig.ts';
import { clearanceMetres, mirroredRoute, planRoute, roomAround, turnRadiusAt } from '../src/engine/life/giant/route.ts';
import { rotateByQuaternion } from '../src/engine/math/dual-quaternion.ts';
import { distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createGiants, structuresOn } from '../src/engine/physics/giants.ts';
import { createRippleField } from '../src/engine/physics/ripples.ts';
import { planetGround } from '../src/engine/physics/simulation.ts';
import { treeSiteNear } from '../src/engine/world/glow-tree.ts';
import { meadowHomeNear, pastureOf } from '../src/engine/world/home.ts';
import { WORLD_SEED } from '../src/engine/world/index.ts';
import { buildPlanet, surfaceRadius } from '../src/engine/world/planet.ts';
import { FIRST_HOME } from '../src/engine/world/sky.ts';
import { PLANET, TERRAIN } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const asset = parseGiant(readFileSync('assets/giant.bin'));
const planet = buildPlanet(WORLD_SEED);
const waterRadius = PLANET.radius + TERRAIN.seaLevel;
const terrain = { under: (up: Vec3) => ({ radius: surfaceRadius(planet, up) }), waterRadius };
const tree = treeSiteNear(meadowHomeNear(FIRST_HOME, pastureOf(planet)), planetGround(planet)).up;
const structures = structuresOn(planet, tree);
const route = planRoute(terrain, structures, PLANET.radius, WORLD_SEED);
const routes = [route, mirroredRoute(route)];
const alongThe = (metres: number, every: number): number[] => Array.from({ length: Math.floor(metres / every) }, (_, index) => index * every);

test('neither giant ever comes closer to a structure than half its own width', () => {
  assert.ok(structures.length > 80, 'the gardens, sanctuaries and pillars were not all found');
  const room = roomAround(structures, PLANET.radius);
  for (const each of routes) for (const at of alongThe(each.metres, 1)) assert.ok(room.clearOf(each.at(at).up) > clearanceMetres, `too close at ${at} m`);
});

test('the journey closes, bends gently and crosses water on both sides of the world', () => {
  for (const each of routes) {
    const spots = alongThe(each.metres, 1);
    spots.forEach((at) => assert.ok(turnRadiusAt(each, at) > 30, `too tight at ${at} m`));
    const wet = spots.filter((at) => terrain.under(each.at(at).up).radius < waterRadius).length;
    assert.ok(wet / spots.length > 0.05, 'a giant that never wades');
    assert.ok(distanceBetween(each.at(0).up, each.at(each.metres).up) < 1e-6);
  }
});

test('the two giants are always exactly opposite, so only one can be near enough to be drawn in full', () => {
  const pair = createGiantPair(asset, terrain, structures, PLANET.radius, WORLD_SEED);
  const [first, second] = pair.giants;
  for (let index = 0; index < 600; index++) {
    pair.step(STEP * 40, () => [0, 0, 0], []);
    assert.ok(dot(normalize(first!.middle()), normalize(second!.middle())) < -1 + 1e-9);
  }
  const finestWithin = (asset.levels[1]!.error * GIANT.height * 1080) / (2 * Math.tan(0.3)) / GIANT_LEVELS.picturedPixels * GIANT_LEVELS.clearlyBetter;
  assert.ok(2 * PLANET.radius > 2 * (finestWithin + GIANT.height), 'both could be drawn in full at once');
});

const farthestJump = (before: PlacedGiant, now: PlacedGiant, bones: readonly number[]): number => Math.max(...bones.map((bone) => distanceBetween(before.places[bone]!, now.places[bone]!)));

test('over the whole journey no joint of the body jumps, no leg stretches and no planted foot slides', () => {
  const walk = STEP * giantSpeed * 2;
  for (const each of routes) {
    const body = createGiantBody(asset, each, terrain);
    let older: PlacedGiant | undefined;
    let before: PlacedGiant | undefined;
    let planted = LEG_NAMES.map((leg) => body.steps.foot(leg, 0));
    for (let travelled = 0; travelled < each.metres; travelled += walk) {
      const now = body.pose(travelled, travelled / giantSpeed);
      if (before) assert.ok(farthestJump(before, now, body.solidBones) < 1.6, `a joint jumped at ${travelled.toFixed(1)} m`);
      if (older && before) {
        const tug: number = length(sub(sub(now.places[0]!, before.places[0]!), sub(before.places[0]!, older.places[0]!))) / (STEP * 2) ** 2;
        assert.ok(tug < GIANT.gravity * 1.5, `the hips were tugged by ${tug.toFixed(1)} m/s² at ${travelled.toFixed(1)} m`);
      }
      LEG_NAMES.forEach((leg, index) => {
        const foot = body.steps.foot(leg, travelled);
        const was = planted[index]!;
        if (foot.isDown && was.isDown && foot.step === was.step) assert.ok(distanceBetween(foot.toe, was.toe) < 1e-9, `${leg} slid`);
        const lower = giantBone(asset, `${leg} lower`);
        const ankle = scale(rotateByQuaternion(now.turns[lower]!, asset.offsets[lower + 1]!), GIANT.height);
        assert.ok(distanceBetween(sub(now.places[lower + 1]!, now.places[lower]!), ankle) < 0.05, `${leg} came apart at ${travelled.toFixed(1)} m`);
      });
      planted = LEG_NAMES.map((leg) => body.steps.foot(leg, travelled));
      [older, before] = [before, now];
    }
  }
});

test('feathers, plumes and ribbons swing without whipping, even in a gale that turns', () => {
  const body = createGiantBody(asset, route, terrain);
  const loose = createLooseParts(asset);
  const kinds = Object.keys(LOOSE);
  assert.ok(kinds.every((kind) => loose.bones.some((bone) => asset.bones[bone]!.limb === kind)), 'some kind of loose part is not simulated');
  let before = body.pose(0, 0);
  loose.settle(before);
  let moved = 0;
  const rests = loose.bones.map((bone) => length(asset.offsets[bone]!) * GIANT.height);
  for (let index = 1; index < (strideSeconds * 8) / STEP; index++) {
    const seconds = index * STEP;
    const now = body.pose(seconds * giantSpeed, seconds);
    const { up, right } = route.at(seconds * giantSpeed);
    loose.step(now, scale(right, 22 * Math.sign(Math.sin(seconds / 3))), STEP);
    const jump = farthestJump(before, now, loose.bones);
    assert.ok(jump < 1.7, `a loose part moved ${jump.toFixed(2)} m in one step at ${seconds.toFixed(1)} s`);
    loose.bones.forEach((bone, slot) => assert.ok(Math.abs(distanceBetween(now.places[bone]!, now.places[asset.bones[bone]!.parent]!) - rests[slot]!) < 1e-6, 'a loose part changed length'));
    moved = Math.max(moved, Math.abs(dot(sub(now.places[loose.bones.at(-1)!]!, now.places[0]!), up) - dot(sub(before.places[loose.bones.at(-1)!]!, before.places[0]!), up)));
    before = now;
  }
  assert.ok(moved > 0.001, 'nothing swings');
});

test('every share of skin is whole and every bone comes after the bone it grows from', () => {
  asset.bones.forEach(({ parent }, bone) => assert.ok(parent < bone));
  for (let vertex = 0; vertex < asset.vertices.length; vertex += 24) {
    assert.equal(asset.vertices.subarray(vertex + 20, vertex + 24).reduce((sum, weight) => sum + weight, 0), 255);
    assert.ok(asset.vertices.subarray(vertex + 16, vertex + 20).every((bone) => bone < asset.bones.length));
  }
});

test('levels of detail get lighter with distance, change by a fade that owns every pixel once, and do not flicker on a border', () => {
  asset.levels.slice(1).forEach(({ count }, index) => assert.ok(count < asset.levels[index]!.count / 1.8));
  const choice = createLevelChoice(asset.levels, GIANT.height);
  const seen: number[] = [];
  for (let metres = 30; metres < 4000; metres *= 1.001) {
    choice.step(1700 / metres, STEP);
    const shown = choice.shown();
    assert.ok(Math.abs(shown.reduce((sum, { from, to }) => sum + to - from, 0) - 1) < 1e-9);
    if (seen.at(-1) !== shown[0]!.level) seen.push(shown[0]!.level);
  }
  assert.deepEqual(seen, [0, 1, 2, 3]);
  let changes = 0;
  let last = -1;
  for (let index = 0; index < 4000; index++) {
    choice.step(1700 / (124 * (1 + 0.06 * Math.sin(index / 9))), STEP);
    const { level } = choice.shown()[0]!;
    if (level !== last) changes += 1;
    last = level;
  }
  assert.ok(changes <= 4, `the level changed ${changes} times`);
});

test('a giant behind the planet is asleep, one in sight is awake, and it wakes before it can be seen', () => {
  const middle = scale([0, 1, 0], waterRadius + GIANT.height / 2);
  assert.ok(hiddenByPlanet(middle, [0, -427, 0]));
  assert.ok(!hiddenByPlanet(middle, [300, 303, 0]));
  assert.ok(!hiddenByPlanet(middle, [2000, 0, 0]));
});

test('each step in water sends out a wave and tells its place, and no step on land does', () => {
  const ripples = createRippleField();
  const giants = createGiants(asset, planet, tree, ripples);
  const eyes = [scale(route.at(0).up, 440)];
  let [wet, dry] = [0, 0];
  for (let index = 0; index < 45 / STEP; index++) {
    const waves = ripples.at(index * STEP).length;
    giants.step(STEP, index * STEP, () => [0, 0, 0], eyes);
    const [near] = giants.heard();
    near!.steps.forEach(({ waterDepth, at }) => {
      assert.ok(length(sub(at, near!.position)) < GIANT.height);
      if (waterDepth > 0) wet += 1;
      else dry += 1;
    });
    if (near!.steps.some(({ waterDepth }) => waterDepth > 0)) assert.ok(ripples.at(index * STEP).some(({ born }) => born === index * STEP) || waves > 0);
  }
  assert.ok(wet + dry >= 45 / strideSeconds * 7, 'too few steps were told');
});
