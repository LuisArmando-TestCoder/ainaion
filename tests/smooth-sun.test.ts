/** @central Proves that the shade the sun throws glides: no picture of it waits until a step can be seen, at any distance and hour, and none is drawn more often than it may cost. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createGathering, createShadeRenewal } from '../src/engine/gpu/shade-renewal.ts';
import { CLOUD_SHADE_WGSL, SUN_PAST_CLOUDS_WGSL } from '../src/engine/gpu/shaders/passing-shade.wgsl.ts';
import { TREE_SHADE } from '../src/engine/gpu/shaders/tree-shade.wgsl.ts';
import { nearestRead, softEdge, unseenStep, unseenTurn } from '../src/engine/gpu/shade-steps.ts';
import { pixelAngle } from '../src/engine/techniques/index.ts';
import { dot, scale, type Vec3 } from '../src/engine/math/index.ts';
import { perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { FIRST_HOME, sunDirection } from '../src/engine/world/sky.ts';
import { onWholeTexels, sunAxes } from '../src/engine/world/sun-lens.ts';

const { reaches, pixels, unseen, rests, gathersAgain } = TREE_SHADE;
const LAYERS = reaches.map((_, layer) => layer);
const PIXEL = pixelAngle(perspectiveReversedInfinite(1, 16 / 9, 0.05), 1080);
const BESIDE_HIM = 6;
const PER_SECOND = 60;
const HERE = scale(FIRST_HOME, 420);
const DUSK = 0.1;
const sunHeight = (seconds: number): number => dot(FIRST_HOME, sunDirection(seconds));
const degreesBetween = (a: Vec3, b: Vec3): number => (Math.acos(Math.min(1, dot(a, b))) * 180) / Math.PI;

const drawnIn = (from: number, seconds: number, lensAway: number): readonly (readonly number[])[] => {
  const renewal = createShadeRenewal();
  return Array.from({ length: seconds * PER_SECOND }, (_, picture) => {
    const now = from + picture / PER_SECOND;
    return renewal.due({ around: HERE, sun: sunDirection(now), standing: () => 0, turnAllowed: (layer) => unseenTurn(layer, sunHeight(now), lensAway, PIXEL) });
  });
};
const timesDrawn = (drawn: readonly (readonly number[])[], layer: number): number => drawn.filter((layers) => layers.includes(layer)).length;
const hourWithSun = (least: number, most: number): number => Array.from({ length: 1440 }, (_, second) => second).find((second) => sunHeight(second) > least && sunHeight(second) < most)!;

test('a pixel covers as much of the ground as the lens says', () => {
  assert.ok(Math.abs(PIXEL - (2 * Math.tan(0.5)) / 1080) < 1e-9);
});

test('a shadow never steps farther than a pixel or a sliver of its own soft edge hides', () => {
  for (const layer of LAYERS) for (let away = 0; away < 4000; away += 7) {
    const pixel = PIXEL * nearestRead(layer, away);
    const sliver = unseen.shareOfEdge * softEdge(layer);
    const step = unseenStep(layer, away, PIXEL);
    assert.ok(step >= Math.max(pixel, sliver) - 1e-9 && step <= pixel + sliver + 1e-9, `layer ${layer} from ${away} m`);
  }
});

test('the step grows smoothly as the lens draws back, and from high above the shade is hardly ever drawn', () => {
  for (const layer of LAYERS) {
    const steps = Array.from({ length: 500 }, (_, metre) => unseenStep(layer, reaches[layer]! + metre, PIXEL));
    steps.slice(1).forEach((step, metre) => assert.ok(step >= steps[metre]! && step - steps[metre]! <= PIXEL * unseen.pixels + 1e-9));
  }
  const noon = hourWithSun(0.8, 0.95);
  assert.ok(timesDrawn(drawnIn(noon, 20, 2000), 0) * 4 < timesDrawn(drawnIn(noon, 20, BESIDE_HIM), 0));
});

test('while a picture may still be drawn, the sun never turns past what is allowed by more than one picture of time', () => {
  const from = hourWithSun(0.5, 0.55);
  LAYERS.forEach((layer) => {
    const at = drawnIn(from, 20, BESIDE_HIM).flatMap((layers, picture) => (layers.includes(layer) ? [from + picture / PER_SECOND] : []));
    const spare = 2 * degreesBetween(sunDirection(from), sunDirection(from + 1 / PER_SECOND));
    at.slice(1).forEach((now, index) => assert.ok(degreesBetween(sunDirection(at[index]!), sunDirection(now)) <= unseenTurn(layer, sunHeight(now), BESIDE_HIM, PIXEL) + spare));
    assert.ok(at.length > 20, `layer ${layer} drawn ${at.length} times`);
  });
});

test('however low the sun, the shade costs no more than one picture at a time and each rests in between', () => {
  const drawn = drawnIn(hourWithSun(0.02, DUSK), 10, BESIDE_HIM);
  assert.ok(drawn.slice(1).every((layers) => layers.length <= 1));
  LAYERS.forEach((layer) => assert.ok(timesDrawn(drawn, layer) <= drawn.length / rests[layer]! + 1));
});

test('the texels do not slide past the being while the sun turns', () => {
  const texel = (2 * reaches[0]) / pixels;
  for (const radius of [420, 4767]) {
    const around = scale(FIRST_HOME, radius);
    const offTexel = (second: number, spot: Vec3): number => {
      const axes = sunAxes(sunDirection(second));
      const middle = onWholeTexels(around, axes, texel);
      return dot([spot[0] - middle[0], spot[1] - middle[1], spot[2] - middle[2]], axes.right) / texel;
    };
    const slides = Array.from({ length: 60 }, (_, picture) => {
      const slid = offTexel(300 + (picture + 1) / PER_SECOND, around) - offTexel(300 + picture / PER_SECOND, around);
      return Math.abs(slid - Math.round(slid));
    });
    assert.ok(Math.max(...slides) < 0.05, `${Math.max(...slides).toFixed(3)} of a texel on a ball of ${radius} m`);
  }
});

test('the shade of a cloud is looked for along the sun of now and read where it was drawn', () => {
  for (const shader of [CLOUD_SHADE_WGSL, SUN_PAST_CLOUDS_WGSL]) {
    assert.match(shader, /textureSampleLevel\(cloudShadeMap, lutSampler, cloudRay\(p\), 0\.0\)/);
    assert.doesNotMatch(shader, /dot\([^)]*frame\.sun(Right|Over)/);
  }
  const renderer = readFileSync('src/engine/gpu/renderer.ts', 'utf8');
  assert.ok(renderer.indexOf('cloudShade.follow(') < renderer.indexOf('return pipeline.draw('));
});

test('what casts is gathered again after a walk, when something has grown, and now and then for what rolls', () => {
  const gathering = createGathering();
  assert.equal(gathering.isDue([0, 0, 0], 1), true);
  assert.equal(gathering.isDue([gathersAgain.metres / 2, 0, 0], 1), false);
  assert.equal(gathering.isDue([gathersAgain.metres * 1.1, 0, 0], 1), true);
  assert.equal(gathering.isDue([gathersAgain.metres * 1.1, 0, 0], 2), true);
  const again = Array.from({ length: gathersAgain.redraws * 3 }, () => gathering.isDue([gathersAgain.metres * 1.1, 0, 0], 2)).filter(Boolean);
  assert.equal(again.length, 3);
});
