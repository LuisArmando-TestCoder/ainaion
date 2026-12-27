import { firstPlan } from '../src/engine/world/planets/first-planet.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boundsOfBody, CASTER_FLOATS, firstCaster, packBodyCasters, packShade, rodsCasting, widestCaster, type CastingBody } from '../src/engine/gpu/casters.ts';
import { CASTER_STRUCT_WGSL, CASTERS } from '../src/engine/gpu/shaders/casters.wgsl.ts';
import { grassDrawWgsl, grassScatterWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { distanceBetween, type Vec3 } from '../src/engine/math/vec3.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { layoutOf } from '../src/engine/world/grass-field.ts';
import { fanSectors, ribPoint, wingAt } from '../src/engine/world/glider.ts';
import { ALL_GRASS } from '../src/engine/world/sand-grass.ts';

const rng = createRng(11);
const point = (): Vec3 => [430 + rng() * 4, rng() * 4, rng() * 4];
const body = (capsules: number): CastingBody => Array.from({ length: capsules }, () => ({ from: point(), to: point(), fromRadius: rng() * 0.2, toRadius: rng() * 0.2 }));
const SHADE_FLOATS = 12;
const SAIL_FLOATS = 3 * 4 + 3 * 8;
const wgslFloats = 4 + SHADE_FLOATS * CASTERS.sanctuaries + 8 * (CASTERS.mostGroups + CASTERS.mostCapsules) + SAIL_FLOATS;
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
    assert.doesNotMatch(grassScatterWgsl(firstPlan(1), layout), readsBodies);
    assert.match(grassDrawWgsl(firstPlan(1), layout), readsBodies);
  }
});

test('the fans the shadow is cast from cover the cloth that is drawn, and no more', () => {
  for (const spread of [0.8, 1]) {
    const sectors = fanSectors(spread);
    (['inner', 'outer', 'tail'] as const).forEach((name, index) => {
      const fan = wingAt(spread, 1)[name];
      const [out, run, towardOut, towardRun, sine, cosine, reach, grows] = sectors[index]!;
      fan.ribs.forEach((rib) => {
        const tip = ribPoint(fan, fan.ribs.indexOf(rib), rib.length);
        const [x, z] = [tip[0] - out, tip[2] - run];
        const away = Math.hypot(x, z);
        const [aside, ahead] = [(z * towardOut - x * towardRun) / away, (x * towardOut + z * towardRun) / away];
        assert.ok(Math.abs(away - (reach + grows * aside)) < 0.12, `${name} is ${away.toFixed(2)} m long`);
        assert.ok(ahead > cosine - 0.03 && Math.abs(aside) < sine + 0.03);
      });
    });
  }
});

test('a staff left standing far from the being casts as a body of its own, so the being stays a small caster', () => {
  const being = body(12);
  const staff = { from: [130, 0, 0], to: [130, 2, 0], radius: 0.03 } as const;
  const together = [being, ...rodsCasting([staff])];
  assert.equal(together.length, 2);
  assert.ok(boundsOfBody([...being, ...rodsCasting([staff])[0]!]).radius > CASTERS.largeFrom);
  for (const one of together) assert.ok(boundsOfBody(one).radius < CASTERS.largeFrom);
  assert.deepEqual(rodsCasting([]), []);
});

test('the widest packed body is the one the drawing limits are held against', () => {
  const packed = new Float32Array(CASTER_FLOATS);
  const bodies = [body(4), [{ from: [0, 0, 0], to: [60, 0, 0], fromRadius: 1, toRadius: 1 }] as CastingBody, body(2)];
  packBodyCasters(bodies, packed);
  assert.ok(Math.abs(widestCaster(packed) - 31) < 1e-4);
  assert.ok(Math.abs(firstCaster(packed) - boundsOfBody(bodies[0]!).radius) < 1e-4);
  assert.equal(widestCaster(new Float32Array(CASTER_FLOATS)) + firstCaster(new Float32Array(CASTER_FLOATS)), 0);
});
