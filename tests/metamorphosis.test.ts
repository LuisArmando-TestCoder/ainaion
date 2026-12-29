/** @central The Wendigo becomes human only once every memory is back: all pages gathered, then the tree of light. It happens where it stands, it comes up as the body it was asked to be, and its mind goes on afterwards. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRemembering, REMEMBERING } from '../src/app/remembering.ts';
import type { EndingPhase } from '../src/app/ending.ts';
import { BODY_NAMES, otherBody } from '../src/engine/body/bodies.ts';
import { createMonster, METAMORPHOSIS, type Monster, riseShare, risingAt, stepMonster, turnedInto } from '../src/engine/life/monster.ts';
import { distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { createHumanBody } from '../src/engine/physics/human-body.ts';
import { createRippleField } from '../src/engine/physics/ripples.ts';
import { createWalker, type Ground } from '../src/engine/physics/walker.ts';
import { createWindField } from '../src/engine/physics/wind.ts';

const STEP = 1 / 60;
const RADIUS = 5000;
const ground: Ground = { under: () => ({ radius: RADIUS, normal: [0, 1, 0] }) } as unknown as Ground;
const terrain = { under: () => ({ radius: RADIUS }), waterRadius: 0 } as unknown as Parameters<typeof createMonster>[1];
const here: Vec3 = [0, RADIUS, 0];
const world = { stranger: here, terrain, isFriend: true, through: () => { throw new Error('no doors here'); } } as unknown as Parameters<typeof stepMonster>[1];
const roaming = (): Monster => ({ ...risingAt(createMonster(here, terrain, 3), scale(normalize([8, RADIUS, 0]), RADIUS), here), errand: 'roam', spent: 0, patience: 60 });
const MEMORIES = ['a', 'b', 'c'];

function remembers(phase: EndingPhase, chapters: readonly string[], monster: Monster = roaming()): boolean {
  const walker = createWalker([0, 1, 0], [1, 0, 0], ground);
  return createRemembering({ simulation: { monster: () => monster, turnMonster: () => undefined, walker: () => walker, book: { chapters: () => chapters } }, phase: () => phase, memories: MEMORIES }).mayTurn();
}

test('R turns the Wendigo only after every page and then the tree of light', () => {
  assert.ok(remembers('led', ['c', 'a', 'b']));
  assert.ok(!remembers('led', ['a', 'b']));
  assert.ok(!remembers('free', MEMORIES));
  assert.ok(!remembers('taken', MEMORIES));
  assert.ok(!remembers('led', MEMORIES, { ...roaming(), form: 'human' }));
  assert.ok(!remembers('led', MEMORIES, { ...roaming(), at: scale([1, 0, 0], RADIUS + REMEMBERING.within) }));
});

test('it changes out of sight, in its place, and then goes on', () => {
  let monster = turnedInto(roaming(), 'human');
  const { at } = monster;
  assert.equal(monster.errand, 'turn');
  const { sinksIn, burstsIn, standsFor } = METAMORPHOSIS;
  for (let spent = 0; spent < sinksIn + burstsIn + standsFor / 2; spent += STEP) {
    const before = monster;
    monster = stepMonster(monster, world, STEP);
    assert.ok(distanceBetween(monster.at, at) < 1e-6);
    if (before.form !== monster.form) assert.ok(riseShare(monster) < 0.1);
  }
  assert.equal(monster.form, 'human');
  assert.equal(riseShare(monster), 1);
});

test('the human always has the body the player does not wear', () => {
  BODY_NAMES.forEach((name) => {
    assert.notEqual(otherBody(name), name);
    assert.equal(otherBody(otherBody(name)), name);
  });
});

test('the human inherits what the first body can do: he climbs a wall that stops him and falls off an edge', () => {
  const planet = 420;
  const endsUp = (step: number): number => {
    const under: Ground['under'] = ([x, y]) => ({ radius: planet + (Math.atan2(x, y) * planet > 4 ? step : 0) });
    let seconds = 0;
    const { legs } = createHumanBody({ ground: { under, beneathTrees: under }, wind: createWindField((direction) => under(direction).radius, [0, 1, 0], 5), ripples: createRippleField(), seconds: () => seconds });
    let monster: Monster = { ...roaming(), at: [0, planet, 0], heading: [1, 0, 0], form: 'human' };
    for (; seconds < 14; seconds += STEP) {
      const [x, y] = normalize(monster.at);
      monster = { ...monster, ...legs(monster, { toward: [y, -x, 0], speed: 1, gaze: null }, { ...world, stranger: monster.at }, STEP) };
    }
    return Math.hypot(...monster.at) - planet;
  };
  assert.ok(Math.abs(endsUp(1) - 1) < 0.05);
  assert.ok(Math.abs(endsUp(-3) + 3) < 0.05);
});
