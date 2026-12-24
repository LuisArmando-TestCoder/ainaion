/** @central How the great ship flies: smooth in everything it does, never into the land, level by itself, and home again on the spot it was given. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { facingTurn } from '../src/engine/math/pose.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { beginLanding, type Craft, type FlightSpace, type Helm, HANDS_OFF, noseOf, SPACEFLIGHT, standingCraft, stepCraft, topOf } from '../src/engine/physics/spaceflight.ts';

const STEP = 1 / 60;
const SEA = 425;
const hills = (direction: Vec3): number => 440 + 18 * Math.sin(direction[0] * 22) * Math.cos(direction[2] * 19) + (Math.sin(direction[0] * 90) > 0.9 ? 14 : 0);
const space: FlightSpace = { surfaceRadius: hills, seaRadius: SEA, rooms: [] };
const START: Vec3 = normalize([0.2, 1, 0.1]);
const parked = standingCraft({ at: scale(START, hills(START) + 4), turn: facingTurn([1, 0, 0], START) });

function flown(from: Craft, helm: (seconds: number) => Helm, seconds: number, watch: (craft: Craft, before: Craft) => void = () => undefined): Craft {
  let craft = from;
  for (let t = 0; t < seconds; t += STEP) {
    const before = craft;
    craft = stepCraft(craft, helm(t), space, STEP);
    watch(craft, before);
  }
  return craft;
}

const aloft = flown(parked, () => ({ ...HANDS_OFF, lifts: true }), 6);
const heightOf = ({ at }: Craft): number => length(at) - Math.max(SEA, hills(normalize(at)));
const swervingAt = (t: number): Helm => ({ pitch: Math.sin(t * 0.9), yaw: Math.sin(t * 0.53), roll: Math.sin(t * 0.31) > 0.7 ? 1 : 0, push: 0.4, boosts: Math.sin(t * 0.2) > 0.5, lifts: false, leaps: false });

test('the engines have to be asked for a moment before the ship leaves the ground', () => {
  assert.equal(flown(parked, () => ({ ...HANDS_OFF, lifts: true }), 0.5).mode, 'standing');
  assert.equal(flown(parked, () => HANDS_OFF, 5).mode, 'standing');
  assert.equal(aloft.mode, 'flying');
  assert.ok(heightOf(aloft) > 8);
});

test('hands off, the ship keeps its height round the whole planet and stays level', () => {
  let [lowest, highest] = [Infinity, 0];
  const end = flown(aloft, () => HANDS_OFF, 90, (craft) => {
    lowest = Math.min(lowest, length(craft.at));
    highest = Math.max(highest, length(craft.at));
  });
  assert.ok(highest - lowest < 45, `${(highest - lowest).toFixed(1)} m of drift`);
  assert.ok(dot(topOf(end), normalize(end.at)) > 0.97);
});

test('however it is steered, nothing jumps and nothing touches the land', () => {
  let [hardest, fastestTurn, lowest, touches] = [0, 0, Infinity, 0];
  flown(aloft, swervingAt, 240, (craft, before) => {
    hardest = Math.max(hardest, distanceBetween(craft.velocity, before.velocity) / STEP);
    fastestTurn = Math.max(fastestTurn, distanceBetween(noseOf(craft), noseOf(before)) / STEP);
    lowest = Math.min(lowest, heightOf(craft));
    touches += Number(heightOf(craft) < SPACEFLIGHT.closest + 0.01);
    assert.ok(distanceBetween(craft.at, before.at) < SPACEFLIGHT.speed.spaceBoost * STEP * 1.2);
  });
  assert.ok(lowest > 1, `${lowest.toFixed(1)} m above the land`);
  assert.ok(touches < 12, `${touches} steps against a wall`);
  assert.ok(fastestTurn < 2.6, `${fastestTurn.toFixed(2)} rad/s`);
  assert.ok(hardest < 560, `${hardest.toFixed(0)} m/s²`);
});

test('diving straight at the ground pulls out', () => {
  let lowest = Infinity;
  flown(aloft, (t) => ({ ...HANDS_OFF, pitch: t < 3 ? 1 : -1, push: 1, boosts: true }), 30, (craft) => (lowest = Math.min(lowest, heightOf(craft))));
  assert.ok(lowest > 1, `${lowest.toFixed(1)} m`);
});

test('the stick answers the way a pilot expects', () => {
  const steered = (helm: Partial<Helm>): Craft => flown(aloft, () => ({ ...HANDS_OFF, ...helm }), 0.5);
  const right = normalize(cross(noseOf(aloft), topOf(aloft)));
  assert.ok(dot(noseOf(steered({ pitch: 1 })), topOf(aloft)) > 0.1);
  assert.ok(dot(noseOf(steered({ yaw: 1 })), right) > 0.05);
  assert.ok(steered({ yaw: 1 }).bank > 0.05);
  assert.ok(dot(topOf(steered({ roll: 1 })), right) > 0.1);
});

test('boosting is far faster than any ship of the flock, and out in space faster still', () => {
  const climbing = flown(aloft, (t) => ({ ...HANDS_OFF, boosts: true, pitch: t < 0.9 ? 1 : 0 }), 6);
  assert.ok(length(climbing.velocity) > 150, `${length(climbing.velocity).toFixed(0)} m/s`);
  assert.ok(length(climbing.at) < SEA + SPACEFLIGHT.ceiling + 50);
});

test('landing begins with the speed it has, ends on the very spot, level and still', () => {
  const cruising = flown(aloft, (t) => ({ ...HANDS_OFF, yaw: Math.sin(t), push: 0.3 }), 20);
  const direction = normalize(add(cruising.at, scale(cruising.velocity, 1.2)));
  const spot = scale(direction, hills(direction) + 4);
  let [before, hardest] = [beginLanding(cruising, spot), 0];
  for (let t = 0; t < 12; t += STEP) {
    const now = stepCraft(before, HANDS_OFF, space, STEP);
    hardest = Math.max(hardest, distanceBetween(now.at, before.at) / STEP);
    before = now;
  }
  assert.equal(before.mode, 'standing');
  assert.ok(distanceBetween(before.at, spot) < 1e-6);
  assert.ok(dot(topOf(before), direction) > 0.999);
  assert.ok(hardest < 1.25 * Math.max(length(cruising.velocity), 60), `${hardest.toFixed(0)} m/s`);
});

const wayOut = (): Craft => flown({ ...aloft, at: scale(normalize(aloft.at), SEA + 900), turn: facingTurn(normalize(aloft.at), noseOf(aloft)) }, () => ({ ...HANDS_OFF, leaps: true }), 12);

test('the hyperdrive needs height and a moment of charge, and then leaves the planet far behind', () => {
  assert.equal(flown(aloft, () => ({ ...HANDS_OFF, leaps: true }), 3).leap, 0);
  const far = wayOut();
  assert.equal(far.leap, 1);
  assert.ok(length(far.at) > 40000 && length(far.at) < SPACEFLIGHT.ceiling + SEA + 2000, `${length(far.at).toFixed(0)} m`);
  const calm = flown(far, () => HANDS_OFF, 4);
  assert.ok(length(calm.velocity) < SPACEFLIGHT.speed.spaceBoost * 1.2);
});

test('pointed roughly home, the hyperdrive brings the ship back above the air without striking the planet', () => {
  const far = wayOut();
  const up = normalize(far.at);
  const aside = normalize(cross(up, [0, 0, 1]));
  let lowest = Infinity;
  const back = flown({ ...far, leap: 0, turn: facingTurn(normalize(add(scale(up, -1), scale(aside, 0.5))), cross(up, aside)) }, () => ({ ...HANDS_OFF, leaps: true }), 40, (craft) => (lowest = Math.min(lowest, heightOf(craft))));
  assert.ok(length(back.at) - SEA < 900, `${(length(back.at) - SEA).toFixed(0)} m up`);
  assert.ok(lowest > 5, `came within ${lowest.toFixed(1)} m of the land`);
});
