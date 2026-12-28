import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, dot, normalize, scale, sub } from '../src/engine/math/vec3.ts';
import { buildPlanet, FAR_PLAIN, rootSpace, WORLD_SEED } from '../src/engine/world/index.ts';
import { GORGE } from '../src/engine/world/roots/gorge.ts';
import type { Spot } from '../src/engine/world/roots/root-plan.ts';
import { hazeBetween, hazeOverStone, isHiddenByHaze, RIFT_HAZE } from '../src/engine/world/roots/rift-haze.ts';
import { RIFT_OF_THE_WORLD, VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';
import { SHADERS } from '../verify/shader-sources.ts';

const covers = (eye: Spot, there: Spot): number => 1 - Math.exp(-hazeBetween(eye, there));
const EYES: readonly Spot[] = [[0, 5, 10], [-115, 70, 177], [50, 100, 235], [35, -110, 78]];
const TURNS = Array.from({ length: 24 }, (_, turn) => (turn * Math.PI) / 12);

test('in the rift the near roots are clear and the far side is sunken in haze', () => {
  for (const [x, y, z] of EYES) {
    assert.ok(covers([x, y, z], [x, y, z + 12]) < 0.08);
    assert.ok(covers([x, y, z], [x, y, z + 110]) > 0.7);
    assert.ok(covers([x, y, z], [x, y, z + 230]) > 0.96);
  }
});

test('straight up from the rift the sky stays open', () => {
  for (const [x, , z] of EYES) assert.ok(covers([x, 40, z], [x + 20, 400, z]) < 0.1);
});

test('no haze of the rift lies over the plain', () => {
  for (const z of [-300, 0, 400]) assert.equal(hazeBetween([200, FAR_PLAIN + 2, z], [-200, FAR_PLAIN + 1, z + 60]), 0);
});

test('stone is left out only where the haze covers every part of it', () => {
  const radius = 14;
  const unseen = 1 - Math.exp(-RIFT_HAZE.hidesFrom / (1 - RIFT_HAZE.uneven));
  let hidden = 0;
  for (const eye of EYES) for (const turn of TURNS) for (const metres of [90, 170, 260, 420]) for (const up of [-120, -40, 40, 110, 165]) {
    const centre: Spot = [eye[0] + metres * Math.cos(turn), up, eye[2] + metres * Math.sin(turn)];
    if (!isHiddenByHaze(eye, centre, radius)) continue;
    hidden += 1;
    for (const around of TURNS) for (const lift of [-1, -0.6, 0, 0.6, 1]) {
      const wide = radius * Math.sqrt(1 - lift * lift);
      const part: Spot = [centre[0] + wide * Math.cos(around), centre[1] + radius * lift, centre[2] + wide * Math.sin(around)];
      assert.ok(1 - Math.exp(-hazeOverStone(eye, part)) >= unseen - 1e-9, `${centre.join()} shows from ${eye.join()}`);
    }
  }
  assert.ok(hidden > 300);
});

const FROM_ABOVE: readonly Spot[] = [[0, 190, -60], [40, 176, 20], [-60, 200, 120], [20, 230, 0], [0, 172, 250]];

test('where hidden stone is not drawn, the haze over the emptiness covers it, from within the rift and from over its rim', () => {
  const space = rootSpace({ foot: scale([0, 1, 0], 4767), inward: [0, 0, 1] });
  const unseen = 1 - Math.exp(-RIFT_HAZE.hidesFrom / (1 - RIFT_HAZE.uneven));
  let hiddenFromAbove = 0;
  for (const eye of [...EYES, ...FROM_ABOVE]) for (const turn of TURNS) for (const metres of [120, 170, 260, 420]) for (const up of [-120, -80, -40, 0, 40, 110]) {
    const centre: Spot = [eye[0] + metres * Math.cos(turn), up, eye[2] + metres * Math.sin(turn)];
    if (!isHiddenByHaze(eye, centre, 14)) continue;
    if (eye[1] > GORGE.rim) hiddenFromAbove += 1;
    const from = space.worldOf(eye);
    const emptiness = space.localOf(add(from, scale(normalize(sub(space.worldOf(centre), from)), RIFT_HAZE.emptyFrom)));
    assert.ok(covers(eye, emptiness) >= unseen, `a hole shows toward ${centre.join()} from ${eye.join()}: ${covers(eye, emptiness).toFixed(3)}`);
  }
  assert.ok(hiddenFromAbove > 100, `${hiddenFromAbove}`);
});

test('the picture reckons the haze over emptiness past the shell of the land, which the eye looks through from above', () => {
  for (const name of ['root mist', 'closing root mist']) {
    const air = SHADERS[name]!;
    assert.match(air, new RegExp(`var metres = max\\(${RIFT_HAZE.emptyFrom}(\\.0+)?, toLand\\);`));
    assert.match(air, /select\(hazeOverStone\(local\), hazeBefore\(local\), isSky\)/);
  }
});

test('the fortress across the far end keeps a faint outline in the haze, all along its span', () => {
  const planet = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
  const { radius } = planet.recipe.shape;
  const { up, across, inward } = RIFT_OF_THE_WORLD;
  const { up: middle, ahead } = planet.recipe.trails!.bridgesOf(WORLD_SEED).find(({ level }) => level.name === 'fortress')!;
  for (const metres of [-120, -60, 0, 60, 120]) {
    const at = add(scale(middle, radius), scale(ahead, metres));
    const spot: Spot = [(dot(at, across) * radius) / dot(at, up), 140, (dot(at, inward) * radius) / dot(at, up)];
    const covered = 1 - Math.exp(-hazeOverStone([0, 70, 60], spot));
    assert.ok(covered > 0.82 && covered < 0.94, `${covered.toFixed(3)} covered ${metres} m along`);
    assert.ok(!isHiddenByHaze([0, 70, 60], spot, 14));
  }
});
