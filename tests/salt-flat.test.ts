import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dot, length, type Mat4, multiply, normalize, perspectiveReversedInfinite, scale, type Vec3 } from '../src/engine/math/index.ts';
import { mirrorLens, mirrorShare } from '../src/engine/gpu/salt-mirror.ts';
import { besideSalt, biomeAt, buildPlanet, flattenedToSalt, gardenSites, isOffSalt, metresFromSaltFlat, mountOf, PLANET, ringAround, saltAt, SALT_FLAT, saltFlatOf, saltFlatWgsl, sierrasOf, surfaceRadius, TERRAIN, WORLD_SEED } from '../src/engine/world/index.ts';

const SALTED = 1;
const SEEDS = [SALTED, 2, 3];
const planet = buildPlanet(SALTED);
const flat = saltFlatOf(SALTED)!;
const SEA_RADIUS = PLANET.radius + TERRAIN.seaLevel;

test('the first planet has none: its land and its water are as they were', () => {
  assert.equal(saltFlatOf(WORLD_SEED), undefined);
  assert.equal(flattenedToSalt(17, flat.up, WORLD_SEED), 17);
  assert.equal(saltAt(flat.up, WORLD_SEED), 0);
  assert.ok(isOffSalt(WORLD_SEED)(flat.up, 1000));
});

test('every other planet has exactly one salt flat, and it is the same one each time it is asked for', () => {
  for (const seed of SEEDS) {
    const only = saltFlatOf(seed);
    assert.ok(only, `seed ${seed} has none`);
    assert.equal(saltFlatOf(seed), only);
    assert.equal(saltFlatWgsl(seed).match(/const SALT_UP/g)?.length, 1);
  }
});

test('no salt lies anywhere else on the planet', () => {
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let index = 0; index < 20000; index++) {
    const height = 1 - (2 * (index + 0.5)) / 20000;
    const ring = Math.sqrt(1 - height * height);
    const up: Vec3 = [ring * Math.cos(index * golden), height, ring * Math.sin(index * golden)];
    if (saltAt(up, SALTED) > 0) assert.ok(metresFromSaltFlat(SALTED, up) < SALT_FLAT.saltEnds + SALT_FLAT.softensOver + SALT_FLAT.frays + SALT_FLAT.wanders);
  }
});

test('the water on it is a film no deeper than a finger, and lies level', () => {
  for (const metres of [0, 20, 40, 60, SALT_FLAT.filmTo - SALT_FLAT.wanders]) {
    for (const up of ringAround(flat.up, Math.max(metres, 0.01), 36)) {
      const deep = SEA_RADIUS - surfaceRadius(planet, up);
      assert.ok(Math.abs(deep - SALT_FLAT.filmDeep) < 1e-3, `${deep} m deep ${metres} m from the middle`);
    }
  }
});

test('its shore is a dry crust, and the land past it keeps its own shape', () => {
  for (const up of ringAround(flat.up, SALT_FLAT.crustFrom + SALT_FLAT.wanders, 36)) assert.ok(surfaceRadius(planet, up) > SEA_RADIUS);
  for (const up of ringAround(flat.up, SALT_FLAT.reach + 0.5, 36)) assert.equal(flattenedToSalt(17, up, SALTED), 17);
});

test('nothing grows on the salt', () => {
  for (const metres of [1, 40, 80]) {
    for (const up of ringAround(flat.up, metres, 12)) {
      const { meadow, snow, sand } = biomeAt(scale(up, SEA_RADIUS), up, SALTED);
      assert.ok(meadow + snow + sand < 1e-6, `meadow ${meadow}, snow ${snow}, sand ${sand}`);
    }
  }
});

test('it keeps clear of gardens, the great mountain and the coloured ranges', () => {
  for (const seed of SEEDS) {
    const { up } = saltFlatOf(seed)!;
    const places = [...gardenSites(seed).map(({ centre }) => normalize(centre)), ...sierrasOf(seed).map((sierra) => sierra.up), ...[mountOf(seed)].flatMap((mount) => (mount ? [mount.up] : []))];
    for (const place of places) assert.ok(metresFromSaltFlat(seed, place) > SALT_FLAT.reach, `seed ${seed}: something stands ${metresFromSaltFlat(seed, place)} m from the middle`);
    assert.ok(Math.abs(length(up) - 1) < 1e-9);
  }
});

test('a path that would cross it goes round', () => {
  for (const up of ringAround(flat.up, 50, 12)) assert.ok(isOffSalt(SALTED)(besideSalt(SALTED, up, 4), 4));
  const far = scale(flat.up, -1);
  assert.equal(besideSalt(SALTED, far), far);
});

const lookingFrom = (metresUp: number): { readonly camera: Vec3; readonly viewProjection: Mat4 } => {
  const eye = scale(flat.up, SEA_RADIUS + metresUp);
  const back = scale(flat.ahead, -1);
  const right = flat.aside;
  const up = flat.up;
  const view = new Float32Array([right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0, -dot(right, eye), -dot(up, eye), -dot(back, eye), 1]);
  return { camera: eye, viewProjection: multiply(perspectiveReversedInfinite(1, 16 / 9, 0.1), view) };
};
const seenAt = (matrix: Mat4, [x, y, z]: Vec3): readonly [number, number] => {
  const [cx, cy, , w] = [0, 1, 2, 3].map((row) => matrix[row]! * x + matrix[row + 4]! * y + matrix[row + 8]! * z + matrix[row + 12]!) as [number, number, number, number];
  return [cx / w, cy / w];
};

test('the mirrored eye sees each thing where the film shows it, turned left to right', () => {
  const view = lookingFrom(1.7);
  const lens = mirrorLens(view);
  const thing = scale(normalize([0, 1, 2].map((axis) => flat.up[axis]! * SEA_RADIUS + flat.ahead[axis]! * 12 + flat.aside[axis]! * 3) as unknown as Vec3), SEA_RADIUS + 1);
  const under = [0, 1, 2].map((axis) => thing[axis]! - 2 * (dot(thing, flat.up) - SEA_RADIUS) * flat.up[axis]!) as unknown as Vec3;
  const [[x, y], [mx, my]] = [seenAt(view.viewProjection, under), seenAt(lens.viewProjection, thing)];
  assert.ok(Math.abs(mx / x + my / y) < 1e-3 && mx * x < 0, `${mx}, ${my} for ${x}, ${y}`);
  assert.ok(Math.abs(dot(lens.camera, flat.up) - (SEA_RADIUS - 1.7)) < 1e-6);
});

test('the mirror is drawn only where the flat can be seen', () => {
  const share = (view: ReturnType<typeof lookingFrom>): number => mirrorShare({ ...view, white: undefined }, SALTED);
  const here = lookingFrom(1.7);
  assert.equal(share(here), 1);
  assert.equal(share(lookingFrom(400)), 0);
  assert.equal(share({ ...here, camera: scale(here.camera, -1) }), 0);
});
