/** @central Sanctuary walls close outside sound in by degrees: open air leaves it alone, a hall deep inside almost silences the wind, highs go first, and walking in never jumps. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWalls, heardFrom, throughWalls, WALL_SOUND, windThroughWalls, type Surroundings } from '../src/app/audio/walls.ts';
import { distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { topOfStone } from '../src/engine/world/sanctuary-plan.ts';
import { fromSanctuary, sanctuariesOf, sightAmong } from '../src/engine/world/sanctuary-site.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const EAR_HEIGHT = 1.6;
const NOTHING_ELSE = { clearShare: () => 1, clear: () => true };
const temple = sanctuariesOf(WORLD_SEED).find(({ plan }) => plan.family === 'vatadage')!;
const sight = sightAmong(NOTHING_ELSE, () => [{ sanctuary: temple, lift: 0, trunk: 1 }]);
const gate = temple.plan.gates[0]!;

function headAt(radius: number, angle: number): Vec3 {
  return fromSanctuary(temple, [radius * Math.cos(angle), topOfStone(temple.plan, radius, angle) + EAR_HEIGHT, radius * Math.sin(angle)]);
}

function standing(head: Vec3): Surroundings {
  const walls = createWalls(sight);
  let felt = walls.step(head, [scale(head, 1.4)], STEP);
  for (let tick = 0; tick < 600; tick++) felt = walls.step(head, [scale(head, 1.4)], STEP);
  return felt;
}

test('outside and in the courtyard the wind is whole, deep in the halls it is almost gone', () => {
  const outside = standing(headAt(temple.plan.floorRadius + 8, gate));
  assert.equal(outside.openness, 1);
  assert.deepEqual(outside.behindWalls, [0]);
  assert.ok(standing(headAt(10, gate)).openness > 0.95);
  const deep = Math.min(...temple.plan.halls.map(({ middle }) => standing(headAt(middle, gate + 2.6)).openness));
  assert.ok(deep < 0.02, `the deepest hall is ${deep.toFixed(2)} open`);
  assert.ok(windThroughWalls(deep).level < 0.07);
});

test('walking in through the gate, sound closes in without a jump', () => {
  const walls = createWalls(sight);
  const levels: number[] = [];
  for (let tick = 0; tick < 420; tick++) {
    const head = headAt(temple.plan.floorRadius + 8 - 4 * tick * STEP, gate);
    levels.push(windThroughWalls(walls.step(head, [], STEP).openness).level);
  }
  const jump = Math.max(...levels.slice(1).map((level, index) => Math.abs(level - levels[index]!)));
  assert.ok(jump < 0.08, `the level jumps by ${jump.toFixed(3)} in one step`);
  assert.equal(levels[0], 1);
  assert.ok(Math.min(...levels) < 0.2);
});

test('open air changes nothing, and walls take highs before lows', () => {
  assert.deepEqual(throughWalls(0), { hertz: WALL_SOUND.openHertz, level: 1 });
  const [thin, thick] = [throughWalls(0.4), throughWalls(1)];
  assert.ok(thin.hertz < WALL_SOUND.openHertz / 4 && thin.level > 0.55);
  assert.ok(thick.hertz <= 240 && thick.level < thin.level);
});

test('behind walls a voice comes from the opening, as far away as before', () => {
  const head: Vec3 = [0, 425, 0];
  const voice: Vec3 = [200, 425, 0];
  const door: Vec3 = [0, 0, 0.3];
  assert.deepEqual(heardFrom(voice, head, 0, door).map(Math.round), voice);
  const muffled = heardFrom(voice, head, 1, door);
  assert.ok(Math.abs(distanceBetween(muffled, head) - 200) < 1e-6);
  assert.ok(dot(normalize(sub(muffled, head)), [0, 0, 1]) > 0.9);
  assert.equal(heardFrom(voice, head, 1, [0, 0, 0]), voice);
});
