import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/vec3.ts';
import { planetGround } from '../src/engine/physics/simulation.ts';
import { stillWorld } from '../src/engine/physics/floating.ts';
import { mooredBoat, NO_LOAD, stepBoat, type BoatState } from '../src/engine/physics/rowboat.ts';
import { NO_ROWING } from '../src/engine/physics/boating.ts';
import { createWalker, stepWalker, type Ground } from '../src/engine/physics/walker.ts';
import { alongStreet, DROWNED_STREET, streetKeptClear, streetPostsOn } from '../src/engine/world/drowned-street.ts';
import { floatingLanternPose } from '../src/engine/world/floating-lanterns.ts';
import { lampPostsOn } from '../src/engine/world/lamp-posts.ts';
import { GARDEN_OBJECT_LAYER } from '../src/engine/world/garden-objects.ts';
import { gardenObjectScatterWgsl } from '../src/engine/gpu/shaders/garden-object.wgsl.ts';
import { layoutOf } from '../src/engine/world/grass-field.ts';
import { buildPlanet, surfaceRadius } from '../src/engine/world/planet.ts';
import { DAY_SECONDS, sunDirection } from '../src/engine/world/sky.ts';
import { STREET_LAMP } from '../src/engine/world/street-lamp.ts';
import { PLANET, TERRAIN } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const SEA = PLANET.radius + TERRAIN.seaLevel;
const planet = buildPlanet(7);
const posts = streetPostsOn(planet);
const solid = lampPostsOn(planet);
const keptClear = streetKeptClear(planet);
const lake: Ground = planetGround(planet, undefined, undefined, undefined, undefined, { topAt: solid.topAt });
const metresApart = (a: Vec3, b: Vec3): number => distanceBetween(a, b) * PLANET.radius;

test('every post stands in the lake and holds its lantern above the water', () => {
  assert.equal(posts.length, DROWNED_STREET.pairs * 2);
  for (const { direction, root, up } of posts) {
    assert.ok(surfaceRadius(planet, direction) < SEA, 'a post stands on dry land');
    assert.ok(length(root) + STREET_LAMP.lanternFoot * dot(up, direction) > SEA, 'a lantern rests under water');
  }
});

test('the street goes under: the last pair shows less of its posts than the first', () => {
  const shown = posts.map(({ root }) => length(root) + STREET_LAMP.lanternFoot - SEA);
  assert.ok(Math.max(...shown.slice(-2)) < Math.min(...shown.slice(0, 2)) / 2);
});

test('the scatter sets a lantern on every post it plants', () => {
  const shader = gardenObjectScatterWgsl(planet, layoutOf(GARDEN_OBJECT_LAYER, PLANET.radius), 1);
  const street = shader.slice(shader.indexOf('fn emitStreetLamp'), shader.indexOf('struct LaidThing'));
  const placeOf = (kind: string): string | undefined => street.split('\n').find((line) => line.includes(`emit(${kind},`))?.split(`${kind},`)[1];
  assert.ok(placeOf('LANTERN'));
  assert.equal(placeOf('LANTERN'), placeOf('LAMP_POST'));
});

test('every night all the lanterns settle and light, and every day they all lift off and go dark', () => {
  const hours = Array.from({ length: 48 }, (_, half) => (half / 48) * DAY_SECONDS);
  for (const { up } of posts) for (const own of [0, 0.5, 1]) {
    const poses = hours.map((seconds) => floatingLanternPose(dot(up, sunDirection(seconds)), seconds, own));
    assert.ok(poses.filter(({ lift, lit }) => lift === 0 && lit === 1).length > hours.length / 4, 'the night is too short for a lantern');
    assert.ok(poses.filter(({ lift, lit }) => lift === 1 && lit === 0).length > hours.length / 4, 'the day is too short for a lantern');
  }
});

test('a being who goes straight at a post is stopped by it, and passes freely between the rows', () => {
  const goes = (target: Vec3): readonly [nearest: number, walked: number] => {
    const along = normalize(tangentPart(sub(alongStreet(60, 0), target), target));
    const start = normalize(sub(target, scale(along, 4 / PLANET.radius)));
    let walker = createWalker(start, normalize(tangentPart(sub(target, start), start)), lake);
    let nearest = Infinity;
    for (let step = 0; step < 14 / STEP; step++) {
      walker = stepWalker(walker, { forward: 1, turn: 0 }, STEP, lake).state;
      nearest = Math.min(nearest, metresApart(normalize(walker.position), target));
    }
    return [nearest, metresApart(normalize(walker.position), start)];
  };
  for (const { direction } of posts) {
    const [nearest] = goes(direction);
    assert.ok(nearest > STREET_LAMP.standsWide, 'the being went through a post');
    assert.ok(nearest < 1, 'the being never came to the post');
  }
  assert.ok(goes(alongStreet(DROWNED_STREET.firstMetres, 0))[1] > 5, 'the street is shut');
});

test('a boat that drifts at a post from any side never runs over it', () => {
  const { direction } = posts[6]!;
  const ahead = normalize(tangentPart(sub(alongStreet(60, 0), direction), direction));
  for (const across of [-0.6, -0.3, 0, 0.3, 0.6]) for (const isBroadside of [false, true]) {
    const side = normalize(tangentPart(sub(posts[7]!.direction, direction), direction));
    const up = normalize(sub(sub(direction, scale(ahead, (isBroadside ? 2 : 4) / PLANET.radius)), scale(side, across / PLANET.radius)));
    const way = normalize(tangentPart(ahead, up));
    let boat: BoatState = { ...mooredBoat({ up, bow: isBroadside ? normalize(tangentPart(side, up)) : way }), velocity: scale(way, 3) };
    let hasTouched = false;
    for (let step = 0; step < 10 / STEP; step++) {
      boat = stepBoat(boat, { commands: NO_ROWING, swing: 0, isManned: false, load: NO_LOAD, shove: 0, wind: [0, 0, 0], seconds: step * STEP }, stillWorld(lake), keptClear, STEP).boat;
      hasTouched ||= boat.touching;
      const from = scale(sub(direction, boat.up), PLANET.radius);
      const [along, beside] = [Math.abs(dot(from, boat.bow)), length(tangentPart(tangentPart(from, boat.up), boat.bow))];
      assert.ok(along > 1.9 || beside > 0.6, `a post stands in the boat, ${along} m along and ${beside} m beside its middle`);
    }
    assert.ok(hasTouched, 'the boat never came to the post');
  }
});

test('the street is far from where the world opens', () => {
  const opening: Vec3 = normalize([0.2346916, 0.9538933, -0.1870892]);
  for (const { direction } of posts) assert.ok(metresApart(opening, direction) > GARDEN_OBJECT_LAYER.fadeEnd);
});
