/** @central A hard landing reshapes the ground: it sinks and grows more level under him, as much as that ground is soft, without a step on the way, and only where he struck the ground itself. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, anyPerpendicular, cross, length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { createLandingDents, dentOf, dentStrength, LANDING_DENT } from '../src/engine/physics/landing-dents.ts';
import { TOUCHDOWN_MARKS, type Touchdown } from '../src/engine/physics/touchdowns.ts';
import { createTrodden } from '../src/engine/physics/trodden.ts';
import { PURE, type GroundKind } from '../src/engine/world/ground-kind.ts';

const RADIUS = 430;
const UP: Vec3 = [0, 1, 0];
const EAST = normalize(anyPerpendicular(UP));
const NORTH = cross(UP, EAST);
const SLOPE = 0.4;
const AROUND = Array.from({ length: 16 }, (_, index) => (index * Math.PI) / 8);
const leaning = (direction: Vec3): number => RADIUS + SLOPE * RADIUS * (direction[0] * EAST[0] + direction[1] * EAST[1] + direction[2] * EAST[2]);
const strike = (ground: GroundKind, shock = 1): Touchdown => ({ at: scale(UP, RADIUS), since: 0, shock, ground: PURE[ground], isWet: false });
const beside = (metres: number, angle: number): Vec3 => normalize(add(scale(UP, RADIUS), add(scale(EAST, metres * Math.cos(angle)), scale(NORTH, metres * Math.sin(angle)))));

function shapedBy(touchdown: Touchdown, seconds = 1): (direction: Vec3) => number {
  const trodden = createTrodden();
  trodden.step([], touchdown.at, createLandingDents(leaning)([touchdown], seconds));
  return (direction) => leaning(direction) + trodden.pressAt(direction);
}

const steepnessUnder = (heightAt: (direction: Vec3) => number): number => Math.max(...AROUND.map((angle) => Math.abs(heightAt(beside(0.45, angle)) - heightAt(beside(0.45, angle + Math.PI))) / 0.9));

test('sand and snow grow far more level under a hard landing, and rock keeps its slope', () => {
  assert.ok(Math.abs(steepnessUnder(leaning) - SLOPE) < 0.01);
  (['sand', 'snow'] as const).forEach((ground) => assert.ok(steepnessUnder(shapedBy(strike(ground))) < SLOPE * 0.5, ground));
  assert.equal(dentOf(strike('rock'), leaning), null);
});

test('a harder fall sinks deeper, softer ground gives more, and none is a pit', () => {
  const sunk = (touchdown: Touchdown): number => RADIUS - shapedBy(touchdown)(UP);
  assert.ok(sunk(strike('sand', 1)) > sunk(strike('sand', 0.12)));
  assert.ok(sunk(strike('snow')) > sunk(strike('sand')) && sunk(strike('sand')) > sunk(strike('grass')));
  assert.ok(sunk(strike('snow')) < 0.12);
  assert.equal(dentOf(strike('sand', LANDING_DENT.fromShock), leaning), null);
});

test('the ground beyond the dent is left alone, and joins it without a step', () => {
  const heightAt = shapedBy(strike('snow'));
  AROUND.forEach((angle) => {
    const changes = Array.from({ length: 160 }, (_, index) => beside(index * 0.01, angle)).map((direction) => heightAt(direction) - leaning(direction));
    changes.slice(1).forEach((change, index) => assert.ok(Math.abs(change - changes[index]!) < 0.012, `a step of ${(change - changes[index]!).toFixed(3)} m at ${index} cm`));
    assert.equal(changes.at(-1), 0);
  });
});

test('it sinks in while the blow is taken, fills slowly and is gone before it is forgotten', () => {
  assert.equal(dentStrength(0), 0);
  assert.ok(dentStrength(LANDING_DENT.sinksIn) > 0.99);
  for (let age = LANDING_DENT.sinksIn; age < TOUCHDOWN_MARKS.keptFor; age += 0.5) assert.ok(dentStrength(age) - dentStrength(age + 0.5) >= 0 && dentStrength(age) - dentStrength(age + 0.5) < 0.01);
  assert.equal(dentStrength(TOUCHDOWN_MARKS.keptFor), 0);
});

test('a landing on a roof or in a cave leaves the land above and below it alone', () => {
  [3, -3].forEach((metres) => assert.equal(dentOf({ ...strike('sand'), at: scale(UP, RADIUS + metres) }, leaning), null));
  assert.ok(length(dentOf(strike('sand'), leaning)!.at) > 0);
});
