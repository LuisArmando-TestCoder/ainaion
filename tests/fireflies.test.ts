/** @central Holds what fireflies promise: they wake one by one with the dusk over their own spot, glimmer before they climb, go back the same way, and melt into the distance without an edge. */
import { firstPlan } from '../src/engine/world/planets/first-planet.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearOfLens } from '../src/engine/mappings/lens/index.ts';
import { climbOf, glimmerOf, isNightNear, keptWithin, lightAfar, wokenShare } from '../src/engine/mappings/lights/index.ts';
import { areFirefliesOut, FIREFLIES, FIREFLY_FLOATS, FIREFLY_LAYERS, FIREFLY_ROOM, SOWN_BELOW_SUN, sunStepOf } from '../src/engine/world/fireflies.ts';
import { fireflyDrawWgsl, fireflyScatterWgsl, fireflyShowsWgsl } from '../src/engine/gpu/shaders/firefly.wgsl.ts';
import { sightWgsl } from '../src/engine/gpu/shaders/sight.wgsl.ts';
import { NEAR } from '../src/app/portal-views.ts';
import { PLANET, WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { layoutOf } from '../src/engine/world/grass-field.ts';
import { volunaAt } from '../src/engine/world/planets/voluna.ts';
import { RIFT_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const { nightfall, afar } = FIREFLIES;
const OWN = Array.from({ length: 101 }, (_, index) => index / 100);
const PIXEL = 0.00107;
const plan = firstPlan(WORLD_SEED);

test('fireflies lie dark by day, are all up at night, and wake one by one in between', () => {
  const upAt = (sun: number): number => OWN.filter((own) => wokenShare(nightfall, sun, own) > 0).length;
  assert.equal(upAt(0.3), 0);
  assert.ok(OWN.every((own) => wokenShare(nightfall, -0.3, own) === 1));
  const dusk = [0.14, 0.1, 0.05, 0, -0.05].map(upAt);
  dusk.slice(1).forEach((count, index) => assert.ok(count > dusk[index]!, 'the lower the sun, the more are awake'));
  assert.ok(dusk[0]! > 0 && dusk[0]! < 10, 'the first ones come alone');
});

test('a firefly glimmers on the ground before it climbs, and neither light nor height ever jumps', () => {
  assert.equal(climbOf(nightfall, nightfall.climbsFrom), 0);
  assert.ok(glimmerOf(nightfall, nightfall.climbsFrom) > 0.3);
  for (const along of [glimmerOf, climbOf]) for (let step = 1; step <= 100; step++) {
    const risen = along(nightfall, step / 100) - along(nightfall, (step - 1) / 100);
    assert.ok(risen >= 0 && risen < 0.04, `${along.name} jumps at ${step}`);
  }
});

test('nothing is sown by day, and the swarm is ready before the first one in reach wakes', () => {
  const sunAt = (height: number): [number, number, number] => [Math.sqrt(1 - height * height), height, 0];
  const centre: [number, number, number] = [0, PLANET.radius, 0];
  for (const layer of FIREFLY_LAYERS) {
    assert.ok(!areFirefliesOut(layer, centre, sunAt(0.95)));
    const reach = layer.fadeEnd / PLANET.radius;
    for (const height of [0, 0.2, 0.4, 0.6, 0.8]) {
      const darkest = Math.sin(Math.asin(height) - reach);
      if (wokenShare(nightfall, darkest, 0) > 0) assert.ok(areFirefliesOut(layer, centre, sunAt(height)), `${layer.name} missing at ${height}`);
    }
  }
  assert.ok(isNightNear(nightfall, -1, 0.1));
});

test('gardens hold several times more fireflies than open ground', () => {
  assert.ok(FIREFLIES.gardenShare > FIREFLIES.share * 3);
  assert.ok(FIREFLIES.gardenShare <= 1);
});

test('they start at the ground, fly between knee and reach height and glow warm, red over green over blue', () => {
  assert.ok(FIREFLIES.liesAtMetres < 0.05);
  assert.ok(FIREFLIES.lowestMetres > FIREFLIES.bobMetres && FIREFLIES.highestMetres < 3);
  const [red, green, blue] = FIREFLIES.glow;
  assert.ok(red > green && green > blue);
});

test('the scatter writes exactly the floats the draw reads for each firefly', () => {
  for (const layout of FIREFLY_LAYERS.map((layer) => layoutOf(layer, PLANET.radius))) {
    const fields = /struct Firefly \{([^}]*)\}/.exec(fireflyScatterWgsl(plan, layout))![1]!.match(/vec4f/g)!;
    assert.equal(fields.length * 4, FIREFLY_FLOATS);
    assert.ok(fireflyDrawWgsl(plan, layout).includes('struct Firefly {'));
  }
});

test('the light of a firefly fades exponentially with its distance from the camera, and nothing gathers it up again', () => {
  const [brightest] = FIREFLIES.glow;
  const seenAt = (metres: number, pixel = PIXEL): number => brightest * lightAfar(afar, metres, metres * pixel);
  for (let metres = 10; metres <= 240; metres++) assert.ok(seenAt(metres) <= seenAt(metres - 10) * Math.exp(-10 / afar.airMetres) + 1e-9, `fades too little before ${metres} m`);
  assert.ok(seenAt(30) > 1, 'those close by stay bright');
  assert.ok(seenAt(60) < 1 && seenAt(120) < 0.1, 'the far ones melt into the dark');
  assert.ok(seenAt(120) > FIREFLIES.faintest, 'and are not cut off on the way');
});

test('a firefly has dissolved before the near side of the picture could cut its glow, and does so without a jump', () => {
  const { byLens } = FIREFLIES;
  assert.equal(clearOfLens(byLens, 2 * NEAR + afar.size), 0);
  assert.equal(clearOfLens(byLens, byLens.clear), 1);
  for (let step = 1; step <= 100; step++) assert.ok(clearOfLens(byLens, step / 100) - clearOfLens(byLens, (step - 1) / 100) < 0.03, `jumps at ${step} cm`);
  assert.ok(fireflyDrawWgsl(plan, layoutOf(FIREFLY_LAYERS[0]!, PLANET.radius)).includes('in.kept <= interleaved('));
});

test('a firefly is left out only when it shines nowhere in the picture, with all the room it flies in', () => {
  for (const layout of FIREFLY_LAYERS.map((layer) => layoutOf(layer, PLANET.radius))) {
    const choosing = sightWgsl({ radii: [FIREFLY_ROOM], reaches: [layout.reachMetres * 2], each: 64, vectors: 2, argsEach: 4, casts: false, showsWgsl: fireflyShowsWgsl(layout) });
    assert.ok(choosing.includes('inPicture(root, radius) && shows(instance)'));
  }
  const strays = FIREFLIES.wanderMetres * Math.SQRT2;
  const onSteepGround = Math.hypot(strays, FIREFLIES.highestMetres + FIREFLIES.bobMetres + strays);
  assert.ok(FIREFLY_ROOM > onSteepGround + afar.leastPixels * (1 + afar.softens) * PIXEL * 120);
});

test('no ring shows where a layer ends: they thin out over half its reach, each at an edge of its own', () => {
  for (const { fadeEnd } of FIREFLY_LAYERS) {
    const left = (share: number): number => OWN.reduce((sum, own) => sum + keptWithin(afar, fadeEnd * share, fadeEnd, own), 0) / OWN.length;
    assert.equal(left(1), 0);
    for (let step = 1; step <= 20; step++) assert.ok(left((step - 1) / 20) - left(step / 20) < 0.13, `many go at once at ${step}`);
  }
});

test('on every planet the scatter brings along every question it asks about holes in the land', () => {
  const voluna = { recipe: volunaAt(RIFT_OF_THE_WORLD), seed: WORLD_SEED };
  for (const planet of [plan, voluna]) {
    const { openings = [], shafts = [], shape } = planet.recipe;
    const written = fireflyScatterWgsl(planet, layoutOf(FIREFLY_LAYERS[0]!, shape.radius));
    for (const { called } of [...openings, ...shafts.map(({ mouth }) => mouth)]) {
      assert.ok(written.includes(`fn ${called}(`), `${called} is asked and never written`);
      assert.ok(written.includes(`${called}(direction)`), `fireflies are sown over ${called}`);
    }
  }
});

test('no firefly is sown in daylight, and none can wake before the sun has moved on a step and they are sown anew', () => {
  assert.ok(fireflyScatterWgsl(plan, layoutOf(FIREFLY_LAYERS[1]!, PLANET.radius)).includes(`dot(direction, frame.sun.xyz) > ${SOWN_BELOW_SUN.toFixed(4)}`));
  assert.ok(SOWN_BELOW_SUN < 0.25);
  const sunAt = (angle: number): [number, number, number] => [0.6 * Math.cos(angle), Math.sin(angle), 0.8 * Math.cos(angle)];
  for (let step = 0; step < 400; step++) {
    const sown = sunAt(step / 200);
    let angle = step / 200;
    while (sunStepOf(sunAt(angle)) === sunStepOf(sown)) angle -= 0.0005;
    const last = sunAt(angle + 0.0005);
    for (const up of [[0, 1, 0], [0.6, 0, 0.8], [0.48, 0.6, 0.64]] as const) {
      const [before, now] = [sown, last].map((sun) => up[0] * sun[0] + up[1] * sun[1] + up[2] * sun[2]) as [number, number];
      if (wokenShare(nightfall, now, 0) > 0) assert.ok(before <= SOWN_BELOW_SUN + 1e-4, `left out at step ${step}`);
    }
  }
});
