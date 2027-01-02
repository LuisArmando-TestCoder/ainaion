/** @central How a body burns: fire catches where it touches, its size decides how far it climbs, and it ends by itself, in water and by rolling. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BODIES, BURNING_LIMBS, type BodyPose, burningLimbsOf } from '../src/engine/body/index.ts';
import { type Burning, burnsAsTold, type Flame, fireBodyOf, flameOn, isBurning, kindledAt, lightOfFlames, flamesOf, nothingBurns, stepBurning, STILL, TAKES_FIRE, toldBurning } from '../src/engine/mappings/fire/index.ts';
import { CAMP_FIRE_FLAMES, FIRE_BASKET_FLAMES } from '../src/engine/world/fire.ts';
import { add, distanceBetween, type Vec3 } from '../src/engine/math/index.ts';

const GROUND: Vec3 = [0, 900, 0];
const STEP = 1 / 60;
const person = TAKES_FIRE.person;
const pose = Object.fromEntries(Object.entries(BODIES.female.rest).map(([joint, at]) => [joint, add(at, GROUND)])) as unknown as BodyPose;
const limbs = burningLimbsOf(pose);
const calm = { wind: STILL, isWet: () => false, isRolling: false };
const named = ({ limbs: burns }: Burning): readonly string[] => burns.flatMap(({ heat }, nth) => (heat > 0 ? [BURNING_LIMBS[nth]!.name] : []));

const burnt = (from: Burning, seconds: number, fires: readonly Flame[], air = calm): Burning => {
  let burning = from;
  for (let passed = 0; passed < seconds; passed += STEP) burning = stepBurning(burning, limbs, fires, person, air, STEP);
  return burning;
};

const campFire = flameOn('campFire', pose.toeL);
const wholeAlight = burnt(nothingBurns, 3, [campFire]);

test('a candle sets only the hand on fire that touches it', () => {
  assert.deepEqual(named(burnt(nothingBurns, 2, [flameOn('candle', pose.handL)])), ['handL']);
});

test('a hand that holds a candle by its stem is not burnt by it', () => {
  const flame = add(pose.handL, [0, 0.098, 0]);
  assert.ok(!isBurning(burnt(nothingBurns, 2, [flameOn('candle', flame)])));
});

test('a camp fire underfoot starts at the feet and climbs over the whole body', () => {
  const first = named(burnt(nothingBurns, 0.1, [flameOn('campFire', pose.toeL, pose.toeL, 0.1)]));
  assert.ok(first.includes('footL') && !first.includes('head') && !first.includes('handR'), first.join());
  assert.equal(named(wholeAlight).length, BURNING_LIMBS.length);
});

test('whoever leaves the fire burns for a while and then goes out', () => {
  assert.ok(isBurning(burnt(wholeAlight, 5, [])));
  assert.ok(!isBurning(burnt(wholeAlight, 14, [])));
});

test('water puts a body out at once, and rolling long before its time', () => {
  assert.ok(!isBurning(burnt(wholeAlight, 0.5, [], { ...calm, isWet: () => true })));
  assert.ok(!isBurning(burnt(wholeAlight, 4, [], { ...calm, isRolling: true })));
});

test('a burning body throws light from where it burns, and a cold one throws none', () => {
  const light = lightOfFlames(flamesOf(wholeAlight, limbs, person));
  assert.ok(light && light.strength > 0.3 && Math.abs(light.at[1] - pose.chest[1]) < 0.9);
  assert.equal(lightOfFlames(flamesOf(nothingBurns, limbs, person)), null);
});

test('how a body burns is told in one whole number and read back limb by limb', () => {
  const told = toldBurning(wholeAlight);
  assert.ok(Number.isInteger(told) && told < 2 ** 31);
  assert.equal(toldBurning(burnsAsTold(told)), told);
  assert.deepEqual(named(burnsAsTold(toldBurning(burnt(nothingBurns, 2, [flameOn('candle', pose.handL)])))), ['handL']);
});

test('the pattern of a burning body stays on the body while its limbs swing, lean and die down', () => {
  const STRIDE = 0.35;
  const NEAR = 0.02;
  const swung = Object.fromEntries(Object.entries(pose).map(([joint, at]) => [joint, /^(knee|ankle|toe|elbow|wrist|hand)/.test(joint) ? add(at, [0, 0, (joint.endsWith('L') ? 1 : -1) * STRIDE]) : at])) as unknown as BodyPose;
  const still = fireBodyOf(flamesOf(wholeAlight, limbs, person));
  const walks = fireBodyOf(flamesOf(burnt(wholeAlight, 1, [], { ...calm, wind: [0, 0, 4] }), burningLimbsOf(swung), person));
  assert.ok(distanceBetween(still.middle, walks.middle) > NEAR * 10);
  assert.ok(distanceBetween(still.stands, walks.stands) < NEAR);
  assert.deepEqual([walks.grown, walks.puffs, walks.own], [still.grown, still.puffs, still.own]);
});

test('whoever walks or runs through a fire, or stands in it, catches it, on the ground and in a basket', () => {
  const placedOn = (spot: Vec3): Vec3 => add(spot, GROUND);
  const movedBy = (far: number): BodyPose => Object.fromEntries(Object.entries(pose).map(([joint, at]) => [joint, add(at, [0, 0, far])])) as unknown as BodyPose;
  for (const kindled of [CAMP_FIRE_FLAMES, FIRE_BASKET_FLAMES]) {
    const flames = kindled.map((flame) => kindledAt(flame, placedOn));
    assert.ok(isBurning(burnt(nothingBurns, 1, flames)));
    for (const speed of [1.4, 5]) {
      let burning = nothingBurns;
      for (let far = -1.5; far < 1.5; far += speed * STEP) burning = stepBurning(burning, burningLimbsOf(movedBy(far)), flames, person, calm, STEP);
      assert.ok(isBurning(burning), `at ${speed} m/s`);
    }
  }
});
