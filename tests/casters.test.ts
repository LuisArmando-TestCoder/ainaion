import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boundsOfBody, boundsOfRuin, CASTER_FLOATS, packBodyCasters, packRuinCaster, type CastingBody } from '../src/engine/gpu/casters.ts';
import { CASTER_STRUCT_WGSL, CASTERS } from '../src/engine/gpu/shaders/casters.wgsl.ts';
import { grassDrawWgsl, grassScatterWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { distanceBetween, type Vec3 } from '../src/engine/math/vec3.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { GRASS_LAYERS, layoutOf } from '../src/engine/world/grass-field.ts';
import { fromRuinFrame, ruinOn } from '../src/engine/world/ruins.ts';

const rng = createRng(11);
const point = (): Vec3 => [430 + rng() * 4, rng() * 4, rng() * 4];
const body = (capsules: number): CastingBody => Array.from({ length: capsules }, () => ({ from: point(), to: point(), fromRadius: rng() * 0.2, toRadius: rng() * 0.2 }));
const ruin = ruinOn([430, 0, 0], [430, 20, 5]);
const wgslFloats = 6 * 4 + 8 * (CASTERS.mostBlocks + CASTERS.mostGroups + CASTERS.mostCapsules);

test('the packed casters are exactly as long as the struct the shaders read', () => {
  assert.equal(CASTER_FLOATS, wgslFloats);
  assert.equal([...CASTER_STRUCT_WGSL.matchAll(/^ {2}(counts|ruin\w+): vec4f/gm)].length, 6);
});

test('a body lies wholly inside the bounds that decide whether its shadow is looked for', () => {
  for (let i = 0; i < 200; i++) {
    const shape = body(1 + Math.floor(rng() * 20));
    const { centre, radius } = boundsOfBody(shape);
    for (const { from, to, fromRadius, toRadius } of shape) {
      assert.ok(distanceBetween(from, centre) + fromRadius <= radius + 1e-9);
      assert.ok(distanceBetween(to, centre) + toRadius <= radius + 1e-9);
    }
  }
});

test('every corner of every stone lies inside the ruin bounds', () => {
  const { centre, radius } = boundsOfRuin(ruin);
  for (const { min, max } of ruin.blocks) {
    for (let corner = 0; corner < 8; corner++) {
      const local: Vec3 = [corner & 1 ? max[0] : min[0], corner & 2 ? max[1] : min[1], corner & 4 ? max[2] : min[2]];
      assert.ok(distanceBetween(fromRuinFrame(ruin, local), centre) <= radius + 1e-9);
    }
  }
});

test('the whole ruin fits, and a crowd too large to pack drops whole bodies without spilling', () => {
  const packed = new Float32Array(CASTER_FLOATS);
  packRuinCaster(ruin, packed);
  assert.equal(packed[1], ruin.blocks.length);
  const stones = packed.slice(4, 24 + CASTERS.mostBlocks * 8);
  packBodyCasters(Array.from({ length: 40 }, () => body(25)), packed);
  assert.equal(packed[0], Math.min(CASTERS.mostGroups, Math.floor(CASTERS.mostCapsules / 25)));
  assert.deepEqual(packed.slice(4, 24 + CASTERS.mostBlocks * 8), stones);
});

test('grass never stores the shadow of a moving body, and looks for it every frame', () => {
  const readsBodies = /casters\.(groups|capsules)/;
  for (const layout of GRASS_LAYERS.map(layoutOf)) {
    assert.doesNotMatch(grassScatterWgsl(1, layout), readsBodies);
    assert.match(grassDrawWgsl(1, layout), readsBodies);
  }
});
