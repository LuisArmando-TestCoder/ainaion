import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boundsOfBody, CASTER_FLOATS, packBodyCasters, packShade, type CastingBody } from '../src/engine/gpu/casters.ts';
import { CASTER_STRUCT_WGSL, CASTERS } from '../src/engine/gpu/shaders/casters.wgsl.ts';
import { grassDrawWgsl, grassScatterWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { distanceBetween, type Vec3 } from '../src/engine/math/vec3.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { layoutOf } from '../src/engine/world/grass-field.ts';
import { ALL_GRASS } from '../src/engine/world/sand-grass.ts';

const rng = createRng(11);
const point = (): Vec3 => [430 + rng() * 4, rng() * 4, rng() * 4];
const body = (capsules: number): CastingBody => Array.from({ length: capsules }, () => ({ from: point(), to: point(), fromRadius: rng() * 0.2, toRadius: rng() * 0.2 }));
const SHADE_FLOATS = 12;
const wgslFloats = 4 + SHADE_FLOATS * CASTERS.sanctuaries + 8 * (CASTERS.mostGroups + CASTERS.mostCapsules);
const sanctuary = { up: [1, 0, 0], east: [0, 1, 0], north: [0, 0, 1], lift: -3, gone: 0.5 } as const;

test('the packed casters are exactly as long as the struct the shaders read', () => {
  assert.equal(CASTER_FLOATS, wgslFloats);
  assert.equal([...CASTER_STRUCT_WGSL.matchAll(/^ {2}(up|east|north): vec4f/gm)].length * 4, SHADE_FLOATS);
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

test('a sanctuary that is not there casts no shade, and a crowd too large to pack drops whole bodies without spilling', () => {
  const packed = new Float32Array(CASTER_FLOATS);
  packShade(0, sanctuary, packed);
  packShade(1, sanctuary, packed);
  packShade(1, undefined, packed);
  const shades = packed.slice(4, 4 + SHADE_FLOATS * CASTERS.sanctuaries);
  assert.deepEqual([...shades], [1, 0, 0, -3, 0, 1, 0, 0.5, 0, 0, 1, 1, ...Array.from({ length: SHADE_FLOATS }, () => 0)]);
  packBodyCasters(Array.from({ length: 40 }, () => body(25)), packed);
  assert.equal(packed[0], Math.min(CASTERS.mostGroups, Math.floor(CASTERS.mostCapsules / 25)));
  assert.deepEqual(packed.slice(4, 4 + SHADE_FLOATS * CASTERS.sanctuaries), shades);
});

test('grass never stores the shadow of a moving body, and looks for it every frame', () => {
  const readsBodies = /casters\.(groups|capsules)/;
  for (const layout of ALL_GRASS.map(layoutOf)) {
    assert.doesNotMatch(grassScatterWgsl(1, layout), readsBodies);
    assert.match(grassDrawWgsl(1, layout), readsBodies);
  }
});
