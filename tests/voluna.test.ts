/** @central Voluna is a planet of the common engine, and its salt is the salt of the first planet, only wider. These tests hold that its recipe meets the stone roots without a step, that both frames read one and the same coast, that the coast is as torn as a real one, that water lies on salt alone, that whoever walks there wades in a film of water and nowhere else, and that the rules of its biomes agree. */
import assert from 'node:assert/strict';
import { GROUND_VEIL_WGSL, SIGHT_VEIL_WGSL } from '../src/engine/gpu/shaders/sight-veil.wgsl.ts';
import { JUNGLE_WGSL } from '../src/engine/gpu/shaders/jungle.wgsl.ts';
import { woodDrawWgsl } from '../src/engine/gpu/shaders/wood-plants.wgsl.ts';
import { forestDrawWgsl } from '../src/engine/gpu/shaders/forest.wgsl.ts';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { add, cross, distanceBetween, dot, length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { compositeWgsl } from '../src/engine/gpu/shaders/composite.wgsl.ts';
import { farSkyWgsl } from '../src/engine/gpu/shaders/hyperdrive.wgsl.ts';
import { rootsAirWgsl, ROOTS_LOOK, rootsStoneWgsl } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { saltFilmWgsl } from '../src/engine/gpu/shaders/salt-mirror.wgsl.ts';
import { terrainWgsl } from '../src/engine/gpu/shaders/terrain.wgsl.ts';
import { createHighland } from '../src/engine/physics/index.ts';
import { isClosingFrom, LAND_CLOSES, PLATEAU, SEEN_UNTIL, buildPlanet, FAR_PLAIN, filmDeepAt, FIRST_PLANET, heapsOf, isOpenAt, JUNGLE_KINDS, mostOf, plainAt, problemsOf, RIFT_FRAME, ROOT_SPACE, rootSpace, SALAR, saltLevel, saltShare, seaRadiusOf, SURFACE_VIEWS, surfaceRadius, surfaceView, VOLUNA_BIOMES, VOLUNA_CLOUDS, VOLUNA_SKY, volunaAt, wayTo } from '../src/engine/world/index.ts';
import { sidePlanes } from '../src/engine/math/frustum.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { WOOD_MIST } from '../src/engine/gpu/shaders/wood-mist.wgsl.ts';
import { COAST_SEEN, createCoastSeen } from '../src/engine/world/woodland/coast-seen.ts';
import { countryAt } from '../src/engine/world/woodland/habitats.ts';
import { LARGE } from './support/large-planet.ts';
import { STRANGE } from './support/strange-planet.ts';

const SEED = 7;
const up = normalize([0.3, 0.8, -0.5]);
const inward = normalize(cross(up, [0, 0, 1]));
const RIFT = { up, inward, across: cross(up, inward) };
const recipe = volunaAt(RIFT);
const plan = { recipe, seed: SEED };
const planet = buildPlanet(SEED, recipe);
const heightAt = (x: number, z: number): number => surfaceRadius(planet, wayTo(RIFT, x, z)) - recipe.shape.radius;

const spots = (step: number): (readonly [number, number])[] => Array.from({ length: Math.floor(1100 / step) }, (_, i) => -300 + i * step).flatMap((x) => Array.from({ length: Math.floor(1300 / step) }, (_, k) => [x, -300 + k * step] as const));

test('the ground of the recipe meets the stone roots at the edge of the opening, and stays open over them', () => {
  for (const [x, z] of [[-521, 0], [521, 100], [521, 700], [300, 861], [0, -561]] as const) {
    assert.equal(isOpenAt(plan, wayTo(RIFT, x, z)), false);
    assert.ok(Math.abs(heightAt(x, z) + SALAR.level - plainAt(x, z)) < 0.12, `${x} ${z}`);
  }
  for (const [x, z] of [[0, 0], [478, 100], [-478, 818]] as const) assert.equal(isOpenAt(plan, wayTo(RIFT, x, z)), true);
  for (const [x, z] of [[502, 100], [-502, 842], [0, -542]] as const) assert.equal(isOpenAt(plan, wayTo(RIFT, x, z)), false);
});

test('the land of the planet closes over the roots little by little as the eyes rise, without scattered points, and is whole before the roots stop being drawn', () => {
  const { closing } = recipe;
  assert.ok(closing && closing.from < closing.shut);
  assert.equal(closing.shut, ROOT_SPACE.radius + FAR_PLAIN + SEEN_UNTIL);
  assert.ok(PLATEAU.opensWithin.least + LAND_CLOSES.past > LAND_CLOSES.ragged);
  const eye = (metres: number): Vec3 => scale(up, closing.from + metres);
  assert.deepEqual([isClosingFrom(plan, eye(-1)), isClosingFrom(plan, eye(1))], [false, true]);
  for (const shader of [terrainWgsl(plan), rootsStoneWgsl(plan), rootsAirWgsl(plan, { isClosing: true })]) assert.match(shader, /landCovers\(/);
  assert.doesNotMatch(terrainWgsl({ recipe: FIRST_PLANET, seed: SEED }), /landC/);
  const unveiled = (shader: string): string => shader.replace(SIGHT_VEIL_WGSL, '').replace(GROUND_VEIL_WGSL, '').split('\n').filter((line) => !/hidesBeing\(/i.test(line)).join('\n');
  for (const shader of [terrainWgsl(plan), unveiled(rootsStoneWgsl(plan))]) assert.doesNotMatch(shader, /interleaved|dither|jitter/);
  const scattered = rootsAirWgsl(plan, { isClosing: true }).split('\n').filter((line) => /land\w*\(|discard/.test(line) && /interleaved|dither|jitter/.test(line));
  assert.deepEqual(scattered, []);
});

test('no dry ground lies so low that the planet itself takes sunlight from it', () => {
  const { shape: { sunGoneAt, sunWholeFrom } } = recipe;
  const heights = spots(20).map(([x, z]) => heightAt(x, z)).filter((height) => height > recipe.terrain.seaLevel);
  assert.ok(heights.length > 1000);
  assert.ok(Math.min(...heights) >= sunWholeFrom);
  assert.ok(sunGoneAt < sunWholeFrom);
  const [, whole] = /SUN_WHOLE_RADIUS = ([\d.e+]+)/.exec(terrainWgsl(plan)) ?? [];
  assert.equal(Number(whole), recipe.shape.radius + sunWholeFrom);
});

test('the ground of the roots takes the light of the meadow only where it is green or the earth of the shore, never on salt or bare stone', () => {
  const told = (name: string): readonly string[] => rootsStoneWgsl(plan).split('\n').filter((line) => line.includes(`let ${name} =`));
  const [asMeadow, onRim] = [told('asMeadow'), told('onRim')];
  assert.deepEqual([asMeadow.length, onRim.length], [1, 1]);
  assert.match(asMeadow[0]!, /\* onRim;$/);
  assert.match(onRim[0]!, /\* max\(look\.green, look\.bared \* \(1\.0 - look\.salt\)\);$/);
  assert.doesNotMatch(rootsAirWgsl(plan, { isClosing: true }), /meadowTone|nearsEdge/);
});

test('the frame of the rift and the frame of the world read one coast', () => {
  for (const [x, z] of spots(37)) {
    const way = wayTo(RIFT, x, z);
    assert.ok(Math.abs(mostOf(recipe.cover.salt, way, SEED) - saltShare(x, z)) < 1e-6);
    if (saltShare(x, z) === 1 && !recipe.rivers!.riverAt(way, SEED)) assert.ok(Math.abs(heightAt(x, z) + SALAR.level - saltLevel(FAR_PLAIN, x, z)) < 0.01);
  }
});

test('the sea of Voluna is the film on its salt', () => {
  assert.ok(Math.abs(seaRadiusOf(planet) - ROOT_SPACE.radius - FAR_PLAIN) < 1e-9);
  assert.ok(Math.abs(heightAt(900, 900)) < 1e-9);
});

test('the coast wanders like a real one, and water lies on salt alone', () => {
  const shoreAt = (z: number): number => {
    let x = 700;
    while (filmDeepAt(x, z) > 0) x -= 0.5;
    return x;
  };
  const shore = Array.from({ length: 200 }, (_, index) => shoreAt(300 + index));
  const walked = shore.slice(1).reduce((sum, x, index) => sum + Math.hypot(1, x - shore[index]!), 0);
  const straight = Math.hypot(199, shore.at(-1)! - shore[0]!);
  assert.ok(walked / straight > 1.04, `${(walked / straight).toFixed(3)} times as long as a straight one`);
  for (const [x, z] of spots(11)) if (filmDeepAt(x, z) > 0) assert.ok(saltShare(x, z) > 0.98, `${x} ${z}`);
});

test('whoever stands on the salt wades in its film, and in the jungle and down in the rift there is no water', () => {
  const space = rootSpace({ foot: scale(up, 420), inward });
  const highland = createHighland(space);
  const [[saltX, saltZ], [jungleX, jungleZ]] = [SURFACE_VIEWS.salt.stands, SURFACE_VIEWS.jungle.stands];
  const seaAt = (at: Vec3): number => {
    highland.arrive(at);
    return highland.withRoots({ under: () => ({ radius: 420 }), sea: 425 }).sea!;
  };
  const onSalt = space.worldOf([saltX, plainAt(saltX, saltZ), saltZ]);
  assert.ok(Math.abs(seaAt(onSalt) - length(onSalt) - SALAR.filmDeep) < 1e-6);
  assert.equal(seaAt(space.worldOf([jungleX, plainAt(jungleX, jungleZ), jungleZ])), -Infinity);
  assert.equal(seaAt(space.worldOf([0, 0, 40])), -Infinity);
});

test('the rules of its biomes agree with each other and name every plant of the jungle', () => {
  assert.deepEqual(problemsOf(VOLUNA_BIOMES), []);
  assert.deepEqual(Object.keys(VOLUNA_BIOMES.jungle!.elements), [...JUNGLE_KINDS]);
});

test('its named places lie where the menu sets one down, and its sky hangs over the rift as it is painted there', () => {
  const space = rootSpace({ foot: scale(up, 420), inward });
  for (const name of ['jungle', 'salt'] as const) {
    const { at, facing } = surfaceView(name, space);
    const place = recipe.places(SEED)[name]!;
    assert.ok(distanceBetween(normalize(at), place.up) < 1e-9 && dot(facing, place.toward) > 0.98, name);
  }
  const [x, y, z] = VOLUNA_SKY.globe.toward;
  const { toward } = recipe.sky!.globe;
  assert.ok([dot(toward, RIFT.across) - x, dot(toward, RIFT.up) - y, dot(toward, RIFT.inward) - z].every((apart) => Math.abs(apart) < 1e-9));
});

test('its sea of clouds is few enough to be heaped while one waits', () => {
  const heaps = heapsOf(VOLUNA_CLOUDS, recipe.shape.radius, SEED);
  assert.ok(heaps.length > 20000 && heaps.length < 260000, `${heaps.length} balls`);
});

test('its clouds part over the mist of the roots, fray around it and close farther out', () => {
  const heaps = heapsOf(recipe.clouds!, recipe.shape.radius, SEED);
  const standing = (from: number, to: number): number => {
    const stood = Array.from({ length: 600 }, (_, index) => {
      const turn = index * 2.399963;
      const out = from + (to - from) * Math.sqrt(index / 600);
      return wayTo(RIFT, Math.cos(turn) * out, Math.sin(turn) * out);
    });
    const near = heaps.filter(({ at }) => dot(normalize(at), RIFT.up) > 0.5);
    return stood.filter((way) => near.some(({ at, radius }) => distanceBetween(scale(way, dot(way, at)), at) < radius)).length / stood.length;
  };
  const [over, farOff] = [standing(0, 500), standing(3000, 4000)];
  assert.equal(over, 0);
  assert.ok(farOff > 0.55, `clouds cover ${farOff.toFixed(2)} of the land farther out`);
  assert.equal(VOLUNA_CLOUDS.bottom, ROOTS_LOOK.far.mistFrom);
});

test('a planet with a giant in its recipe sees that sky, and any other the sky of the first planet', () => {
  for (const write of [compositeWgsl, farSkyWgsl]) {
    const [volunas, firsts] = [recipe, FIRST_PLANET].map((each) => write({ recipe: each, seed: SEED })) as [string, string];
    assert.ok(volunas.includes('fn giantGlobe(') && !volunas.includes('saturnHit'), write.name);
    assert.ok(firsts.includes('saturnHit') && !firsts.includes('giantGlobe') && !firsts.includes('grainSampler'), write.name);
  }
});

test('no shader of the ground, the sea or the film declares a name twice, whichever planet it paints', () => {
  for (const { name, code } of [recipe, FIRST_PLANET, STRANGE, LARGE].flatMap((each) => [terrainWgsl, saltFilmWgsl, compositeWgsl].map((write) => ({ name: `${each.name}, ${write.name}`, code: write({ recipe: each, seed: SEED }) })))) {
    const names = [...code.matchAll(/^(?:fn|const|struct) (\w+)/gm)].map(([, declared]) => declared);
    assert.deepEqual(names.filter((declared, index) => names.indexOf(declared) !== index), [], name);
  }
});

test('the way to the giant forest ends on open ground with the forest ahead', () => {
  const recipe = volunaAt(RIFT_FRAME);
  const { up, toward, above } = recipe.places(SEED)['giant-forest']!;
  const { radius } = recipe.shape;
  const ahead = (metres: number): Vec3 => normalize(add(scale(up, radius), scale(toward, metres)));
  const overGround = recipe.shape.radius + above! - surfaceRadius(buildPlanet(SEED, recipe), up);
  assert.ok(overGround > 0 && overGround < 0.3, `${overGround} m over the ground`);
  assert.ok(recipe.woodsOpen!.measure(up, SEED) < 0.5);
  [0, 45, 90, 135].forEach((metres) => assert.equal(mostOf(recipe.cover.salt, ahead(metres), SEED), 0, `salt ${metres} m ahead`));
  assert.ok(countryAt(ahead(90), radius, SEED).toForest > 20, `${countryAt(ahead(90), radius, SEED).toForest} m inside the forest`);
});

test('the mist of the coast is only worked out where a coast is in sight', () => {
  const recipe = volunaAt(RIFT_FRAME);
  const { salt, 'giant-forest': woods } = recipe.places(SEED);
  const seesFrom = ({ up, toward }: { readonly up: Vec3; readonly toward: Vec3 }, height: number, of = recipe): boolean => {
    const eye = scale(up, recipe.shape.radius + height);
    return createCoastSeen(buildPlanet(SEED, of))(eye, sidePlanes(multiply(perspectiveReversedInfinite(1, 1.6, 0.1), lookAt(eye, add(eye, toward), up))));
  };
  assert.ok(COAST_SEEN.inlandFrom >= WOOD_MIST.edge[1], 'the mist reaches farther inland than it is looked for');
  assert.ok(COAST_SEEN.rings.at(-1)! + COAST_SEEN.spot >= WOOD_MIST.reach, 'the mist is drawn farther than it is looked for');
  assert.ok(seesFrom(woods!, 3), 'no mist before the woods');
  assert.ok(!seesFrom(salt!, 3), 'mist worked out on the salt flat');
  assert.ok(!seesFrom(woods!, COAST_SEEN.highest + 1), 'mist worked out from high above');
  assert.ok(!seesFrom(woods!, 3, { ...recipe, biomes: {} }), 'mist on a planet without a coast of its own');
});

const bodyOf = (shader: string, called: string): string => {
  const from = shader.indexOf(`fn ${called}(`);
  return shader.slice(from, shader.indexOf('\n}', from));
};

test('no surface among the roots wears the shade of crowns that do not stand over it', () => {
  const plan = buildPlanet(SEED, recipe);
  const sunAt = bodyOf(rootsStoneWgsl(plan), 'sunAt');
  assert.match(sunAt, /let reaches = sunInGorge\(local\);/);
  assert.match(sunAt, /return reaches \* treeShadeWithin\(/);
  assert.doesNotMatch(bodyOf(rootsStoneWgsl(plan), 'sunInGorge'), /canopy|crowns/);
});

test('the air of the roots passes over a pixel once', () => {
  const air = bodyOf(rootsAirWgsl(buildPlanet(SEED, recipe), { isClosing: true }), 'airFragment');
  for (const called of ['plainToward', 'heavenToward', 'cloudsBefore', 'mistOver', 'fogOnLand', 'underCrowns', 'overSalt']) assert.equal(air.split(`${called}(`).length - 1, 1, called);
});

test('the air of the roots asks for nothing its pass does not bind', async () => {
  const pass = await readFile(new URL('../src/engine/gpu/roots-pass.ts', import.meta.url), 'utf8');
  const layoutOf = (label: string): string => pass.split('\n').slice(pass.split('\n').findIndex((line) => line.includes(label))).join('\n').split('] });')[0]!;
  const bound = [layoutOf('const ownLayout'), layoutOf('const screenLayout')].map((layout) => new Set([...layout.matchAll(/binding: (\d+)/g)].map(([, binding]) => binding!)));
  for (const [, group, binding] of rootsAirWgsl(buildPlanet(SEED, recipe), { isClosing: true }).matchAll(/@group\((\d)\) @binding\((\d+)\)/g)) assert.ok(bound[Number(group)]!.has(binding!), `group ${group} binding ${binding}`);
});

test('from the ground the air of the roots carries none of the land that closes over them', async () => {
  const [ground, aloft] = [false, true].map((isClosing) => rootsAirWgsl(plan, { isClosing })) as [string, string];
  for (const heavy of ['bareLand', 'landClosing', 'fn biomeAt', 'meadowColor']) assert.ok(!ground.includes(heavy), heavy);
  assert.ok(aloft.includes('landClosing('));
  assert.match(await readFile(new URL('../src/engine/gpu/roots-pass.ts', import.meta.url), 'utf8'), /setPipeline\(\(isLandClosing \? closingAir : air\)\.now\)/);
});

test('whatever can stand between the eye and the being thins out by the one shared veil, on both planets', () => {
  const entries = (shader: string): string[] => shader.split('@fragment').slice(1).map((entry) => entry.slice(0, entry.indexOf('\n}\n')));
  const occluders = { jungle: JUNGLE_WGSL, woods: woodDrawWgsl(plan), stone: rootsStoneWgsl(plan) };
  for (const [name, shader] of Object.entries(occluders)) {
    assert.ok(shader.includes(SIGHT_VEIL_WGSL), `${name} carries the shared veil`);
    for (const entry of entries(shader)) assert.match(entry, /hidesBeing\(/i, `${name}: ${entry.slice(0, 60)}`);
  }
  for (const entry of entries(occluders.stone)) assert.match(entry, /\bgroundHidesBeing\(in\.local, smoothed,/, 'the stone is the ground one stands on, so the veil may cut no hole in it');
  const forest = forestDrawWgsl({ recipe: FIRST_PLANET, seed: SEED });
  assert.match(forest, /fn veilAt\(world: vec3f\) -> f32 \{\s*return sightKeeps\(/);
  for (const shader of [...Object.values(occluders), forest]) assert.equal(shader.split('fn sightKeeps(').length, 2);
});
