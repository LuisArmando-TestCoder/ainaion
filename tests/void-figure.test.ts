import { firstPlan } from '../src/engine/world/planets/first-planet.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SALT_GROUND } from '../src/engine/gpu/shaders/salt-ground.wgsl.ts';
import { figureWgsl, hiddenFigureWgsl } from '../src/engine/gpu/shaders/figure.wgsl.ts';
import { beingOnScreen } from '../src/engine/gpu/halo-pass.ts';
import { SHADERS } from '../verify/shader-sources.ts';
import { WHITE_SIDE } from '../src/engine/gpu/shaders/white-side.wgsl.ts';
import { lensOf } from '../src/app/portal-views.ts';
import { haloBearings, haloStrength, HIDDEN_BODY, hidingPatch, pixelsAt, seenThroughThings, VOID_FIGURE } from '../src/engine/world/void-figure.ts';

test('the being is whole black in the clear, and has a golden line only where something hides it', () => {
  const shader = figureWgsl(firstPlan(7), 4);
  assert.match(shader, /FigureOut\(vec4f\(0\.0, 0\.0, 0\.0, select\(BODY_MARK, VOID_MARK, frame\.ownBody\.y > 0\.5\)\)/);
  assert.match(hiddenFigureWgsl(firstPlan(7), 4), /return vec4f\(0\.0, 0\.0, 0\.0, VOID_MARK\)/);
  const { mark, lineBelow, bodyMark, markBelow } = VOID_FIGURE;
  assert.ok(mark < lineBelow && lineBelow < bodyMark && bodyMark < markBelow);
  assert.match(SHADERS['void mask']!, /VOID_LINE_BELOW\);/);
});

test('neither air, lamp, glow nor haze lifts the black of the being', () => {
  assert.equal(SHADERS.composite!.match(/isVoid\(pixel\)\) \{\s*return vec4f\(vec3f\(0\.0\), beingMark\(pixel\)\)/g)?.length, 2);
  const airs = Object.values(SHADERS).filter((code) => /let scene = textureLoad\(sceneColor[\s\S]*fn openingFragment/.test(code));
  assert.ok(airs.length >= 2);
  airs.forEach((code) => assert.match(code, /(mark|scene\.a) < VOID_MARK_BELOW\) \{\s*return vec4f\(vec3f\(0\.0\), \1\)/));
  assert.match(SHADERS['black being']!, /\.a >= VOID_MARK_BELOW/);
  const finish = readFileSync(new URL('../src/engine/gpu/shaders/finish.wgsl.ts', import.meta.url), 'utf8');
  assert.match(finish, /adapted\.g\), paintsOver\(here\.a\)\) \+ glow \* max\(here\.a, 0\.0\) \* paintsOver\(here\.a\)/);
});

test('whoever looks out of their own eyes never sees their own body through what covers it', () => {
  const head = [0, 1.6, 0] as const;
  assert.equal(seenThroughThings([0.1, 1.75, 0.3], head), 0);
  assert.equal(seenThroughThings([0, 2.2, 4], head), 1);
  assert.match(hiddenFigureWgsl(firstPlan(7), 4), /min\(frame\.ownBody\.x, frame\.ownBody\.z\)/);
});

test('the black shape is drawn only over what hides the being', () => {
  const shader = hiddenFigureWgsl(firstPlan(7), 4);
  assert.match(shader, /!isCoveredAt\(in\.clip\.xy, in\.clip\.z\)/);
  assert.match(readFileSync(new URL('../src/engine/gpu/figure-pass.ts', import.meta.url), 'utf8'), /depthWriteEnabled: false, depthCompare: 'less'/);
  assert.equal(hidingPatch().length, HIDDEN_BODY.rings.length * HIDDEN_BODY.bearings);
  assert.ok(HIDDEN_BODY.covers > 0.5 && HIDDEN_BODY.metresBefore > 0.5, 'a staff on the back or a blade of grass would bring the shape out');
});

test('no mark of the being is taken for the relief of the salt', () => assert.ok(VOID_FIGURE.markBelow < 1 - SALT_GROUND.mark - 0.01));

test('the halo looks for the silhouette evenly in every direction, so no angle loses its rim', () => {
  const bearings = haloBearings();
  bearings.forEach(([x, y]) => assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-9));
  const sum = bearings.reduce(([sx, sy], [x, y]) => [sx + x, sy + y], [0, 0]);
  assert.ok(Math.hypot(sum[0]!, sum[1]!) < 1e-9);
  assert.ok(bearings.length >= 8);
});

test('the rim glows only outside the body and is already full beside a straight edge', () => {
  assert.equal(haloStrength(true, VOID_FIGURE.bearings), 0);
  assert.equal(haloStrength(false, 0), 0);
  assert.equal(haloStrength(false, VOID_FIGURE.bearings / 2), 1);
  assert.ok(haloStrength(false, 1) > 0);
});

test('the rim stays a thin line at any resolution and never thinner than a pixel', () => {
  assert.equal(pixelsAt(VOID_FIGURE.rimPixels, VOID_FIGURE.referenceHeight), VOID_FIGURE.rimPixels);
  assert.equal(pixelsAt(VOID_FIGURE.rimPixels, 2 * VOID_FIGURE.referenceHeight), 2 * VOID_FIGURE.rimPixels);
  assert.equal(pixelsAt(VOID_FIGURE.rimPixels, 90), 1);
  assert.ok(VOID_FIGURE.rimPixels < VOID_FIGURE.glowPixels && VOID_FIGURE.rimPixels <= 2);
});

test('one outline is laid over the finished picture, around the being here and the part of it seen through a portal', () => {
  assert.match(SHADERS.portal!, /return vec4f\(\(seen\.rgb \+ outline\.light\) \* \(1\.0 - outline\.ink\), seen\.a\);/, 'the window forgets where the being is black');
  assert.match(SHADERS['void mask']!, /textureLoad\(picture/);
  assert.doesNotMatch(SHADERS.composite!, /HALO_/, 'an outline drawn before the portals is covered by them');
});

test('the outline is looked for everywhere on the screen the being can reach, and nowhere when it is behind the camera', () => {
  const being = [0, 420, 0] as const;
  const seenFrom = (metres: number) => ({ eye: [0, 421.3, -metres] as const, target: [0, 421.3, 0] as const, up: [0, 1, 0] as const, fieldOfView: 0.9 });
  const close = lensOf(seenFrom(3), 1.6);
  const region = beingOnScreen(close.viewProjection, close.camera, being)!;
  assert.ok(region.left < 0.2 && region.right > 0.8 && region.top === 0 && region.bottom === 1);
  const far = lensOf(seenFrom(60), 1.6);
  const spot = beingOnScreen(far.viewProjection, far.camera, being)!;
  assert.ok(spot.right - spot.left < 0.1 && spot.left < 0.5 && spot.right > 0.5);
  const away = lensOf({ ...seenFrom(3), target: [0, 421.3, -9] }, 1.6);
  assert.equal(beingOnScreen(away.viewProjection, away.camera, being), null);
});

test('ink never passes for the being: it is marked as paper, and no mark fades from paper to world by way of blackness', () => {
  assert.ok(WHITE_SIDE.mark <= -1);
  assert.match(SHADERS.portal!, /fn inkMarkFragment/);
  assert.match(SHADERS.settle!, /select\(share, 0\.0, crossesBlackness\)/);
});
