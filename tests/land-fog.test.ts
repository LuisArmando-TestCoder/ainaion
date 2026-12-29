import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOLINE } from '../src/engine/world/roots/far-cave.ts';
import { plainAt } from '../src/engine/world/roots/gorge.ts';
import { LAND_FOG, landFogBetween, landFogShare, skyIsFogged } from '../src/engine/world/roots/land-fog.ts';
import type { Spot } from '../src/engine/world/roots/root-plan.ts';
import { SHADERS } from '../verify/shader-sources.ts';

const [X, Z] = DOLINE.at;
const RIM = plainAt(X, Z);
const BILLOWS = [0, 0.5, 1];
const MOST_PER_METRE = 0.06;
const inPit = (y: number, aside = 0): Spot => [X + aside, y, Z];
const down = (from: number, to: number): readonly number[] => Array.from({ length: Math.round(from - to) + 1 }, (_, step) => from - step);

const neverLeaps = (label: string, seen: readonly number[]): void => {
  const leap = Math.max(...seen.slice(1).map((covers, index) => Math.abs(covers - seen[index]!)));
  assert.ok(leap < MOST_PER_METRE, `${label} leaps by ${leap.toFixed(3)} within one metre`);
};

test('no line shows on the rock of a pit, from wherever one looks at it', () => {
  for (const billow of BILLOWS) for (const eye of down(RIM + 6, DOLINE.foot).filter((_, index) => index % 12 === 0)) {
    neverLeaps(`the fog on the wall seen from ${eye.toFixed(0)}`, down(RIM, DOLINE.foot - 40).map((y) => landFogBetween(inPit(eye), inPit(y, DOLINE.radius), billow)));
  }
});

test('the fog comes little by little as one climbs or falls through a pit', () => {
  for (const billow of BILLOWS) for (const wall of [RIM - 5, RIM - 60, DOLINE.foot + 20]) {
    neverLeaps(`the fog before the wall at ${wall.toFixed(0)}`, down(RIM + 20, DOLINE.foot + 2).map((eye) => landFogBetween(inPit(eye), inPit(wall, DOLINE.radius), billow)));
  }
});

test('from its edge a pit is as full of fog as from inside', () => {
  const across = 2 * DOLINE.radius;
  const fromEdge = landFogBetween(inPit(RIM + 2, -DOLINE.radius), inPit(RIM - 45, DOLINE.radius));
  const fromInside = landFogBetween(inPit(RIM - 25, -DOLINE.radius), inPit(RIM - 45, DOLINE.radius));
  assert.ok(fromEdge > 0.6 && fromInside > 0.6, `${fromEdge.toFixed(2)} from the edge and ${fromInside.toFixed(2)} from inside, over ${across} m`);
  assert.ok(Math.abs(fromEdge - fromInside) < 0.15);
});

test('fog sinks to the foot of every opening and nowhere else under the land', () => {
  for (const { at: [x, z], foot, within } of LAND_FOG.openings) {
    assert.ok(landFogShare([x, foot + 2, z], 0.5) > 0.4);
    assert.equal(landFogShare([x + within + LAND_FOG.seam.aside, foot + 60, z], 1), 0);
  }
  assert.equal(landFogShare([-343, 0, 74], 1), 0);
  assert.equal(landFogShare([0, 160, 0], 1), 0);
});

test('the seam of the fog is eaten by billows, and its body is not', () => {
  const inSeam = inPit(DOLINE.foot - LAND_FOG.seam.soft / 2);
  assert.ok(landFogShare(inSeam, 1) - landFogShare(inSeam, 0) > 0.3);
  assert.equal(landFogShare([400, 160, 0], 0), 1);
});

test('the sky over a pit is veiled only for eyes sunken in it', () => {
  assert.equal(skyIsFogged(inPit(DOLINE.foot + 60)), 1);
  assert.equal(skyIsFogged(inPit(RIM + 4)), 0);
  assert.equal(skyIsFogged([400, 100, 0]), 0);
});

test('the picture never asks a bare height whether there is fog', () => {
  for (const name of ['root mist', 'closing root mist']) {
    const air = SHADERS[name]!;
    const fog = air.slice(air.indexOf('fn fogOnLand('), air.indexOf('struct UnderCrowns'));
    assert.doesNotMatch(fog, /max\(eye\.y, there\.y\)/);
    assert.doesNotMatch(air, /step\(turns \+ /);
  }
});
