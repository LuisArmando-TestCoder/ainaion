import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createInteriorKeeper, type Sighted } from '../src/app/interior-keeper.ts';
import { createShipWalk } from '../src/app/ship-walk.ts';
import { passageSeen } from '../src/app/ship-passage.ts';
import { steepnessOver, createBoarding, deckRadius } from '../src/app/ship-boarding.ts';
import { distanceBetween, facingTurn, length, normalize, placedBy, type Pose, type Vec3 } from '../src/engine/math/index.ts';
import { DECK, deckFloor, type DeckSpot, inOrderOfSight, INTERIOR_SECTIONS, INTERIOR_PAINTS, interiorShapes, isInsideHull, keptAboard, PASSAGE, wayToFoot } from '../src/engine/world/index.ts';

const RADIUS = 3200;
const ship: Pose = { at: [0, RADIUS + 3.75, 0], turn: facingTurn([0, 0, 1], [0, 1, 0]), size: 1 };
const seen: Sighted = { wanted: 'nothing', passes: false, eye: [0, 1.4, 6], looking: [0, 0, 1] };
const shapesOf = (name: (typeof INTERIOR_SECTIONS)[number]): readonly { paint: string }[] => {
  const steps = interiorShapes(name);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
};

test('nothing of the inside exists until it can be seen, and all of it is let go when it no longer can', () => {
  const keeper = createInteriorKeeper();
  keeper.step(seen);
  assert.equal(keeper.state(), 'absent');
  for (let step = 0; step < 6; step++) keeper.step({ ...seen, wanted: 'shell' });
  assert.deepEqual(keeper.sections().map(({ name }) => name), ['shell']);
  for (let step = 0; step < 60; step++) keeper.step({ ...seen, wanted: 'whole', passes: true });
  assert.equal(keeper.state(), 'whole');
  assert.equal(keeper.sections().length, INTERIOR_SECTIONS.length);
  keeper.step({ ...seen, wanted: 'whole' });
  assert.ok(!keeper.sections().some(({ name }) => name === 'passage'));
  keeper.step(seen);
  assert.equal(keeper.sections().length, 0);
  assert.equal(keeper.state(), 'absent');
});

test('what is looked at is built first', () => {
  assert.deepEqual([...inOrderOfSight([0, 1.42, 5.95], [0, 0, 1]).slice(0, 2)].sort(), ['cockpit', 'panel']);
  assert.equal(inOrderOfSight([0, 0.8, -3], [0, 0, 1])[0], 'mid');
  assert.equal(new Set(inOrderOfSight([0, 0, 0], [0, 0, 1])).size, INTERIOR_SECTIONS.length - 2);
});

test('every section has things in it, all of them in a known paint', () => {
  for (const name of INTERIOR_SECTIONS) {
    const shapes = shapesOf(name);
    assert.ok(shapes.length > 5, name);
    assert.ok(shapes.every(({ paint }) => paint in INTERIOR_PAINTS));
  }
});

test('the deck is one walk from the foot of the ramp to the seat, without a step too high', () => {
  let before = deckFloor([0, -6.9], 1)!;
  for (let z = -6.9; z < 5.4; z += 0.02) {
    const floor = deckFloor([0, z], 1);
    assert.ok(floor !== null, `no floor at ${z}`);
    assert.ok(Math.abs(floor - before) < 0.25, `a step of ${floor - before} at ${z}`);
    before = floor;
  }
  assert.equal(deckFloor([0, -6], 0), null);
  assert.equal(deckFloor([0, -4], 0), DECK.floor);
});

test('nobody walks through a wall, and the whole length of the ship can be walked', () => {
  let spot: DeckSpot = DECK.spots.pilot;
  for (let step = 0; step < 1000; step++) spot = keptAboard(spot, [spot[0] + 0.004, spot[1] - 0.02]);
  assert.ok(spot[1] < -4.5 && Math.abs(spot[0]) <= 0.46);
  const walk = createShipWalk();
  walk.rise();
  for (let step = 0; step < 600; step++) walk.step({ ahead: -1, aside: 0.3, hurries: true }, 1 / 60);
  assert.ok(isInsideHull(walk.view().eye));
  assert.equal(walk.atHand(), 'hatch');
});

test('the ramp reaches the ground, on a slope too', () => {
  for (const lower of [-0.8, 0, 0.8]) {
    const steepness = steepnessOver(ship, () => RADIUS - lower);
    const angle = Math.asin((DECK.floor - DECK.hatch.dropsTo) / DECK.hatch.reaches) * steepness;
    const tip = placedBy(ship, [0, DECK.floor - DECK.hatch.reaches * Math.sin(angle), DECK.hatch.hinge - DECK.hatch.reaches * Math.cos(angle)]);
    assert.ok(Math.abs(length(tip) - (RADIUS - lower)) < 0.2, `${length(tip) - (RADIUS - lower)}`);
  }
});

test('the way to the ramp leads round the legs from anywhere', () => {
  for (let bearing = 0; bearing < 6.28; bearing += 0.1) {
    let at: DeckSpot = [Math.sin(bearing) * 15, Math.cos(bearing) * 15];
    for (let step = 0; step < 900 && Math.hypot(at[0], at[1] + 8.1) > 0.4; step++) {
      const next = wayToFoot(at);
      const far = Math.hypot(next[0] - at[0], next[1] - at[1]);
      at = [at[0] + ((next[0] - at[0]) / far) * 0.08, at[1] + ((next[1] - at[1]) / far) * 0.08];
      assert.ok([[0, 9.9], [3.5, -2.9], [-3.5, -2.9]].every(([x, z]) => Math.hypot(at[0] - x!, at[1] - z!) > 0.8), `through a leg from ${bearing}`);
    }
    assert.ok(Math.hypot(at[0], at[1] + 8.1) < 0.5, `never came from ${bearing}`);
  }
});

test('boarding is forgotten when the being is suddenly elsewhere', () => {
  const boarding = createBoarding(() => RADIUS);
  boarding.come(ship);
  const beside: Vec3 = [0, RADIUS, -10];
  for (let step = 0; step < 60; step++) boarding.step(beside, ship, false, 1 / 60);
  assert.ok(boarding.hatch() > 0);
  assert.equal(boarding.step([RADIUS, 0, 0], ship, false, 1 / 60), 'lost');
  assert.equal(boarding.led(), 'free');
  assert.equal(boarding.hatch(), 0);
});

test('the deck carries the one who stands on it', () => {
  const place = placedBy(ship, [0, 0, -1]);
  const radius = deckRadius(ship, normalize(place), 1);
  assert.ok(Math.abs(radius - length(placedBy(ship, [0, DECK.floor, -1]))) < 0.01);
  assert.equal(deckRadius(ship, normalize(placedBy(ship, [4, 0, 0])), 1), -Infinity);
});

test('the way in starts outside, passes every layer and ends in the seat', () => {
  const outside = { eye: [0, 6, -25] as Vec3, target: [0, 0, 30] as Vec3, up: [0, 1, 0] as Vec3, fieldOfView: 1 };
  const inside = { eye: [0, 1.42, 5.95] as Vec3, target: [0, 1.42, 40] as Vec3, up: [0, 1, 0] as Vec3, fieldOfView: 1.2 };
  assert.ok(distanceBetween(passageSeen(outside, inside, 0).view.eye, outside.eye) < 1e-6);
  assert.ok(distanceBetween(passageSeen(outside, inside, 1).view.eye, inside.eye) < 1e-6);
  let travelled = -Infinity;
  for (let share = 0; share <= 1; share += 0.01) {
    const now = passageSeen(outside, inside, share);
    assert.ok(now.travelled >= travelled);
    travelled = now.travelled;
  }
  assert.ok(travelled > PASSAGE.layers.at(-1)!);
});
