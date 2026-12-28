/** @central Proves the light under the crowns of Voluna: its giants throw the very shape they are drawn in, dust shows only in a ray that comes through leaves, and the first planet keeps its own light. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JUNGLE_CAST } from '../src/engine/gpu/jungle-drawer.ts';
import { JUNGLE_CAST_WGSL } from '../src/engine/gpu/shaders/jungle-cast.wgsl.ts';
import { JUNGLE_STANDS_WGSL } from '../src/engine/gpu/shaders/jungle-stands.wgsl.ts';
import { JUNGLE_WGSL } from '../src/engine/gpu/shaders/jungle.wgsl.ts';
import { MOTES, motesWgsl } from '../src/engine/gpu/shaders/motes.wgsl.ts';
import { ROOTS_LOOK, rootsAirWgsl } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { terrainWgsl } from '../src/engine/gpu/shaders/terrain.wgsl.ts';
import { TREE_SHADE } from '../src/engine/gpu/shaders/tree-shade.wgsl.ts';
import { buildPlanet, FIRST_PLANET, volunaAt, WORLD_SEED } from '../src/engine/world/index.ts';
import { RIFT_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const voluna = buildPlanet(WORLD_SEED, volunaAt(RIFT_OF_THE_WORLD));
const first = buildPlanet(WORLD_SEED, FIRST_PLANET);

test('a plant of the jungle casts from the very place it is drawn in', () => {
  for (const shader of [JUNGLE_WGSL, JUNGLE_CAST_WGSL]) assert.equal(shader.split(JUNGLE_STANDS_WGSL).length - 1, 1);
});

test('every giant that can shade the picture of a layer casts in it', () => {
  assert.equal(JUNGLE_CAST.layers.length, TREE_SHADE.reaches.length);
  JUNGLE_CAST.layers.forEach(({ trees }, layer) => assert.ok(trees >= TREE_SHADE.reaches[layer]! * Math.SQRT2, `layer ${layer}`));
});

test('white dust shows only under crowns, and only where the sun comes through them', () => {
  const dust = motesWgsl(voluna)!;
  assert.match(dust, /fades \* smoothstep\([^)]*crownsOver\(centre\)\)/);
  assert.match(dust, /reaches = smoothstep\([^)]*treeShade\(mote\.world\)\)/);
  assert.ok(MOTES.inRay[0] > TREE_SHADE.darkest);
  assert.equal(motesWgsl(first), undefined);
});

test('crowns take the light of the sky from the ground of Voluna, and the first planet keeps its own', () => {
  const crownsTake = (shader: string): boolean => shader.split('skyUnderCrowns(').length - 1 > 1;
  assert.ok(crownsTake(terrainWgsl(voluna)));
  assert.ok(!crownsTake(terrainWgsl(first)));
});

test('the shafts under the crowns have the colour of the sun, and the haze round them has none of its own', () => {
  const air = rootsAirWgsl(voluna, { isClosing: false });
  const body = air.slice(air.indexOf('fn underCrowns('), air.indexOf('\n}', air.indexOf('fn underCrowns(')));
  assert.match(body, /1\.0 - [\d.]+ \* over, roots\.sunlight\.rgb \* lit \*/);
  const { light } = ROOTS_LOOK.crowns.haze;
  assert.ok(Math.max(...light) < 1.4 * Math.min(...light), 'the haze under the crowns is dyed');
});

test('a leaf seen against the sun shines in the colour of the sky it mirrors there, not in the blue behind the eye', () => {
  assert.match(JUNGLE_WGSL, /sheen = sunHued\(roots\.skyFill\.rgb, reflect\(-toEye, facing\)\)/);
});

test('the sky low before the sun has the hue of the sun, so no gap between far leaves shows as a blue speck', () => {
  assert.match(rootsAirWgsl(voluna, { isClosing: false }), /air\.light = mix\(air\.light, sunHued\(air\.light, way\), lowAir\)/);
  assert.match(rootsAirWgsl(voluna, { isClosing: false }), /inSunHue\(seen, direction\), under\.over\), isSky\)/);
});
