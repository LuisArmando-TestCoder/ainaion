/** @central The tree of light is a drawing of a magnetic pole: a closed torus for a crown, lines that escape to space, and roots. It stands opposite the great mountain, in the snow, where the sun never rises. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detailOf, startingScale, strugglingScale } from '../src/app/render-scale.ts';
import { glowSize } from '../src/engine/gpu/composite-pass.ts';
import { treeUniform } from '../src/engine/gpu/glow-tree-pass.ts';
import { GLOW_DOWNSCALE } from '../src/engine/gpu/shaders/glow-tree.wgsl.ts';
import { dot, length, normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { planetGround } from '../src/engine/physics/simulation.ts';
import { BUNDLES, FILAMENTS, filamentsShown, GLOW_TREE, glowGain, inTreeFrame, type Land, SAMPLES_PER_LINE, SHELLS, siteAt, treeLines, treeSiteOn } from '../src/engine/world/glow-tree.ts';
import { biomeOnGround } from '../src/engine/world/ground-kind.ts';
import { mountOf } from '../src/engine/world/mount.ts';
import { buildPlanet } from '../src/engine/world/planet.ts';
import { DAY_SECONDS, SKY_FRAME, sunDirection } from '../src/engine/world/sky.ts';
import { PLANET, WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { TREE_VIEW, treeViewOn } from '../src/engine/world/tree-view.ts';

const SEA = 425;
const CHANNELS = 3;
const NO_MOUNTAIN_SEED = 5;
const flatLand = (radius: number): Land => ({ under: () => ({ radius }), sea: SEA });
const planet = buildPlanet(WORLD_SEED);
const tree = treeSiteOn(WORLD_SEED, planetGround(planet));
const { lines, filaments, reach } = treeLines();
const shellLines = SHELLS.map((shell, index) => ({ ...shell, lines: lines.slice(index * CHANNELS, (index + 1) * CHANNELS) }));
const linesOf = (kind: string): typeof lines => shellLines.filter((shell) => shell.kind === kind).flatMap((shell) => shell.lines);
const highestSun = (up: Vec3): number => Math.max(...Array.from({ length: DAY_SECONDS / 10 }, (_, step) => dot(sunDirection(step * 10), up)));

test('the tree stands exactly opposite the great mountain, on dry snow', () => {
  assert.ok(dot(tree.up, mountOf(WORLD_SEED)!.up) < -1 + 1e-9);
  assert.equal(biomeOnGround(planet, tree.up).snow, 1);
  assert.ok(length(tree.base) > planetGround(planet).sea! + GLOW_TREE.driestMargin);
});

test('the sun never rises over the tree, on any world', () => {
  assert.ok(highestSun(tree.up) < Math.sin((-10 * Math.PI) / 180), `the sun climbs to ${highestSun(tree.up)}`);
  for (const seed of [2, 3, 4, NO_MOUNTAIN_SEED, 6]) assert.ok(highestSun(treeSiteOn(seed, flatLand(SEA + 10)).up) < 0, `day on world ${seed}`);
  assert.ok(dot(treeSiteOn(NO_MOUNTAIN_SEED, flatLand(SEA + 10)).up, SKY_FRAME.axis) < -1 + 1e-9);
});

test('whoever goes to see the tree arrives on dry snow, with the whole crown over the horizon', () => {
  const place = treeViewOn(planet, tree);
  const radius = planetGround(planet).under(place).radius;
  assert.ok(biomeOnGround(planet, place).snow >= TREE_VIEW.snowiest && radius > planetGround(planet).sea!);
  const eye = place.map((axis) => axis * (radius + 1.7)) as unknown as Vec3;
  const waist = inTreeFrame(tree, [0, GLOW_TREE.waist, 0]);
  assert.ok(dot(waist.map((axis, index) => axis - eye[index]!) as unknown as Vec3, place) > 0);
});

test('a flooded pole moves the tree to the nearest dry ground', () => {
  const flooded: Land = { under: (direction) => ({ radius: dot(direction, tree.up) > 0.999 ? SEA - 3 : SEA + 10 }), sea: SEA };
  const site = treeSiteOn(WORLD_SEED, flooded);
  assert.ok(length(site.base) > SEA + GLOW_TREE.driestMargin);
  assert.ok(dot(site.up, tree.up) > 0.99);
});

test('the crown is a torus: its lines close on themselves, each inside the next, and never touch the ground', () => {
  for (const line of linesOf('torus')) {
    const [first, last] = [line[0]!, line.at(-1)!];
    assert.ok(Math.hypot(first.out - last.out, first.up - last.up) < 1e-9);
    assert.ok(Math.min(...line.map(({ up }) => up)) > 40);
    assert.ok(Math.abs(last.beats - Math.round(last.beats)) < 1e-9, 'the beat of light jumps where the line closes');
  }
  const widths = shellLines.filter(({ kind }) => kind === 'torus').map((shell) => Math.max(...shell.lines[1]!.map(({ out }) => out)));
  widths.slice(1).forEach((width, index) => assert.ok(width < widths[index]! - 10));
  assert.ok(widths[0]! > 150 && widths[0]! < 260, `${widths[0]} m wide`);
});

test('the inner lines leave the ground, pass through the crown and fade out in space', () => {
  for (const line of linesOf('space')) {
    assert.ok(line[0]!.up <= 0);
    assert.ok(line.every(({ up }, index) => index === 0 || up > line[index - 1]!.up - 1e-6), 'a line for space falls back');
    assert.ok(Math.hypot(line.at(-1)!.out, line.at(-1)!.up) > PLANET.radius);
    assert.ok(line.at(-1)!.light < 0.25);
  }
});

test('the roots go out over the crown and come back down to the ground', () => {
  const [root] = linesOf('roots');
  assert.ok(Math.max(...root!.map(({ up }) => up)) > GLOW_TREE.top);
  assert.ok(root!.at(-1)!.up < GLOW_TREE.waist / 4, `ends ${root!.at(-1)!.up} m up`);
});

test('every line is smooth outside the winding, and all of it lies inside the reach that decides whether the tree is drawn', () => {
  for (const line of lines) {
    assert.equal(line.length, SAMPLES_PER_LINE);
    line.slice(1, -1).forEach((here, index) => {
      const [before, after] = [line[index]!, line[index + 2]!];
      if (Math.min(before.out, after.out) < GLOW_TREE.coilRadius * 1.3) return;
      const [a, b] = [Math.atan2(here.up - before.up, here.out - before.out), Math.atan2(after.up - here.up, after.out - here.out)];
      assert.ok(Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) < 0.4, 'a corner in a line');
    });
    line.filter(({ light }) => light > 0).forEach(({ out, up }) => assert.ok(Math.hypot(out, up - reach.middle) <= reach.radius));
  }
});

test('the first filaments already draw every bundle, so a struggling machine sees the whole shape', () => {
  assert.equal(filaments.length, FILAMENTS);
  const sparse = filamentsShown(detailOf(strugglingScale()));
  assert.equal(filamentsShown(detailOf(startingScale())), FILAMENTS);
  assert.equal(sparse, FILAMENTS * GLOW_TREE.sparsestDetail);
  assert.equal(filamentsShown(0), sparse);
  assert.equal(new Set(filaments.slice(0, BUNDLES).map(({ line, angle }) => `${Math.floor(line / CHANNELS)} ${angle.toFixed(4)}`)).size, BUNDLES);
  assert.equal(glowGain(1), 1);
  assert.ok(glowGain(GLOW_TREE.sparsestDetail) > 1);
});

test('the tree frame is upright and square, so local height is height above the ground', () => {
  const site = siteAt(normalize([0.3, 0.8, -0.5]), flatLand(SEA + 10));
  assert.ok(Math.abs(dot(site.east, site.up)) < 1e-9 && Math.abs(dot(site.north, site.up)) < 1e-9 && Math.abs(dot(site.east, site.north)) < 1e-9);
  assert.ok(Math.abs(length(inTreeFrame(site, [0, 50, 0])) - (SEA + 60)) < 1e-9);
});

test('the glow is drawn at a reduced size and its uniform matches the shader struct', () => {
  assert.equal(glowSize(1280), 1280 / GLOW_DOWNSCALE);
  assert.ok(glowSize(1) >= 1);
  const uniform = treeUniform(tree, 12, 1, 0.5);
  assert.equal(uniform.length, 16);
  assert.deepEqual([uniform[3], uniform[11], uniform[15]], [12, 1, 0.5]);
  assert.ok(uniform[7]! >= 0 && uniform[7]! < 1);
});
