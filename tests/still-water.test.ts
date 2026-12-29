/** @central Every still water is one system, and where a river runs into the salt lake the two are one sheet: there is no strip without water between them, whoever stands in it is seen down to the feet, and nothing round the being is left out. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROOTS_LOOK, rootsAirWgsl } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { scale } from '../src/engine/math/vec3.ts';
import { type MirrorOfWater, STILL_WATERS, type StillWater } from '../src/engine/techniques/index.ts';
import { buildPlanet, heightOf, WORLD_SEED } from '../src/engine/world/index.ts';
import { smoothstep } from '../src/engine/world/noise.ts';
import { directionIn } from '../src/engine/world/rivers/country.ts';
import { SALAR, salarIn } from '../src/engine/world/roots/salar.ts';
import { RIFT_OF_THE_WORLD, VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const plan = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
const { recipe: { rivers, shape: { radius }, terrain: { seaLevel } } } = plan;
const ground = heightOf(plan.recipe);
const EYE_METRES = 6;
const look = ROOTS_LOOK.salt;
const shareOf = ({ least, by }: MirrorOfWater, facing: number): number => least + (1 - least) * (1 - facing) ** by;
const mirrorShare = (water: StillWater, depth: number, facing: number): number => {
  const thick = smoothstep(...water.thickens, depth);
  return shareOf({ least: water.thin.least + (water.thick.least - water.thin.least) * thick, by: water.thin.by + (water.thick.by - water.thin.by) * thick }, facing);
};

const salt = salarIn(RIFT_OF_THE_WORLD, SALAR.filmDeep);

const mouths = rivers!.netOf(WORLD_SEED).lines.filter((line) => Math.abs(line.at(-1)!.level - seaLevel) < 0.1);

const lakeShareAt = (depth: number, inland: number): number => {
  const lowLand = 1 - smoothstep(...look.fillsInland, inland);
  return lowLand * smoothstep(0, look.fillsOver, Math.max(depth - look.slack.metres - EYE_METRES * look.slack.perMetre, 0) * lowLand);
};

test('from the river to the salt lake there is water at every step', () => {
  assert.equal(mouths.length, 2);
  for (const line of mouths) {
    for (const { at, level, leaves } of line.slice(-24)) {
      const up = directionIn(rivers!.country, at);
      const depth = level - ground(...scale(up, radius), WORLD_SEED);
      const covered = 1 - leaves * (1 - lakeShareAt(depth, salt.inlandMetres(up)));
      assert.ok(covered > 0.8, `${at.map(Math.round)}: water covers ${covered.toFixed(2)} of the bed, ${depth.toFixed(2)} m under it`);
    }
  }
});

test('whoever wades is seen under the water, and a finger of water over salt still mirrors the sky', () => {
  for (const [name, water] of Object.entries(STILL_WATERS)) assert.ok(mirrorShare(water, 0.6, 0.8) < 0.72, name);
  assert.ok(mirrorShare(STILL_WATERS.salar, 0.6, 0.8) < 0.25);
  assert.ok(mirrorShare(STILL_WATERS.salar, 0.03, 0.8) > 0.95);
});

test('nothing round the being is left out of the water', () => {
  const air = rootsAirWgsl(plan, { isClosing: true });
  const bodyOf = (called: string): string => air.slice(air.indexOf(`fn ${called}(`)).split('\n}\n')[0]!;
  for (const called of ['filmBefore', 'underFilm', 'overSalt']) assert.doesNotMatch(bodyOf(called), /roots\.being/, called);
  assert.match(bodyOf('filmBefore'), /metresToBall\(direction, FILM_RADIUS\)/);
});
