/** @central A foot that leaves a lake carries water up and lets it go: most at first, then less and less, none before it lifts and none from dry land. What a picture is given fits what its shader reads. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SHED_LOOK, SHED_STRIPS } from '../src/engine/gpu/shaders/shed-water.wgsl.ts';
import { packShedding, SHED_FLOATS, SHED_WATER, shedAmount, SHEDDING_FLOATS } from '../src/engine/life/giant/shed-water.ts';
import { GIANT, LEG_NAMES, strideSeconds } from '../src/engine/life/giant/plan.ts';
import { parseGiant } from '../src/engine/life/giant/rig.ts';
import { distanceBetween, type Vec3 } from '../src/engine/math/vec3.ts';
import { createGiants, giantRoute } from '../src/engine/physics/giants.ts';
import { createRippleField } from '../src/engine/physics/ripples.ts';
import { GIANT_SOLES } from '../src/engine/world/giant-print.ts';
import { SEA_RADIUS, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';

const STEP = 1 / 60;

test('A foot sheds nothing from dry land or while it stands, and ever less after it lifts', () => {
  assert.equal(shedAmount(1, 0), 0);
  assert.equal(shedAmount(0, 1), 0);
  assert.ok(shedAmount(0.2, 1) > 0.7);
  for (let since = SHED_WATER.startsWithin; since < 4; since += 0.1) assert.ok(shedAmount(since + 0.1, 1) < shedAmount(since, 1));
  assert.ok(shedAmount((1 - GIANT.onGround) * strideSeconds, 1) < 0.35, 'the foot lands while it still pours');
});

test('A deeper foot carries more water', () => {
  assert.ok(shedAmount(0.5, 0.8) > shedAmount(0.5, 0.1) * 1.25);
});

test('On its walk a giant pours only after a step in water, and a foot’s past is one unbroken path', () => {
  const planet = buildPlanet(WORLD_SEED);
  const route = giantRoute(planet, [0, 1, 0]);
  const lake = Array.from({ length: Math.floor(route.metres) }, (_, metres) => metres).find((metres) => surfaceRadius(planet, route.at(metres).up) < SEA_RADIUS - 0.5)!;
  const giants = createGiants(parseGiant(readFileSync('assets/giant.bin')), planet, [0, 1, 0], createRippleField(), { ...route, at: (metres) => route.at(metres + lake) });
  const [giant] = giants.each;
  const furthest = 32 * SHED_WATER.momentSeconds;
  let poured = 0;
  for (let step = 0; step < 12 / STEP; step++) {
    giants.step(STEP, step * STEP, (): Vec3 => [0, 0, 0], [giant!.middle()]);
    const feet = giants.shedding(0);
    const packed = packShedding(feet, new Float32Array(SHEDDING_FLOATS));
    assert.equal(packed[0], feet.length);
    feet.forEach(({ leg, moments }, place) => {
      poured += 1;
      moments.slice(1).forEach(({ foot }, index) => assert.ok(distanceBetween(foot.toe, moments[index]!.foot.toe) < furthest));
      const [, , , amountAndLeg] = packed.slice(SHED_FLOATS.header + place * SHED_WATER.moments * SHED_FLOATS.moment);
      assert.equal(Math.floor(amountAndLeg! / 2), LEG_NAMES.indexOf(leg));
      assert.ok(Math.abs(amountAndLeg! - LEG_NAMES.indexOf(leg) * 2 - moments[0]!.amount) < 1e-6);
    });
  }
  assert.ok(poured > 60);
});

test('Every pad and toe of a foot has its strips, and the shin has its own', () => {
  assert.ok(LEG_NAMES.every((leg) => GIANT_SOLES[leg].length * 2 + SHED_LOOK.shin.heights.length * SHED_LOOK.shin.sides.length === SHED_STRIPS));
});
