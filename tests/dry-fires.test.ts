/** @central Holds every fire of the world to dry ground: no camp fire, basket or lamp post of the snow stands in the sea or nearer to it than the card allows, none burns in a cell the card leaves empty, and no candle or hearth of the temple, the house by the lake or the hotels lies under any water there. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Flame } from '../src/engine/mappings/fire/index.ts';
import { length, normalize, type Vec3 } from '../src/engine/math/index.ts';
import { bladeDirection, buildPlanet, CAVE_RIVER, hotelFires, layoutOf, openWaterOf, ownsBlade, PLANET, type Planet, RIFT_FRAME, rootSpace, seaRadiusOf, SNOW_WILD, SNOW_WILD_LAYER, snowStandOn, templeFires, templeOn, volunaAt, WORLD_SEED } from '../src/engine/world/index.ts';

const ROUNDING = 1e-6;
const BEYOND_THE_EDGE = 3;
const FACES = [0, 1, 2, 3, 4, 5];
const planet = buildPlanet(WORLD_SEED);

const underWaterOf = (land: Planet): ((flame: Flame) => boolean) => {
  const waterAt = openWaterOf(land);
  return ({ from }) => length(from) < Math.max(seaRadiusOf(land), waterAt(normalize(from))?.radius ?? 0);
};

test('no fire and no lamp post of the snow stands in the sea or burns where the card draws nothing', () => {
  const layout = layoutOf(SNOW_WILD_LAYER, PLANET.radius);
  const standOn = snowStandOn(planet, WORLD_SEED);
  const cells = Array.from({ length: Math.ceil(2 / layout.cellUv) + 2 * BEYOND_THE_EDGE }, (_, nth) => nth - BEYOND_THE_EDGE);
  const stands = FACES.flatMap((face) => cells.flatMap((x) => cells.flatMap((y) => {
    const stand = standOn(x, y, face);
    return stand ? [{ ...stand, isDrawn: ownsBlade(face, bladeDirection(face, x, y, 0.5, 0.5, layout)) }] : [];
  })));
  assert.ok(stands.length > 0);
  assert.deepEqual(stands.filter(({ foot, isDrawn }) => !isDrawn || length(foot) < seaRadiusOf(planet) + SNOW_WILD.aboveSea - ROUNDING), []);
});

test('no candle of the temple and no hearth of the house by the lake lies under water', () => {
  const voluna = buildPlanet(WORLD_SEED, volunaAt(RIFT_FRAME));
  const ofHouse = voluna.recipe.chalet!.firesOf(WORLD_SEED);
  assert.ok(ofHouse.length > 0);
  assert.deepEqual(templeFires(templeOn(planet)!).filter(underWaterOf(planet)), []);
  assert.deepEqual(ofHouse.filter(underWaterOf(voluna)), []);
});

test('no fire of a hotel lies under the running water of the caves', () => {
  const space = rootSpace({ foot: [0, PLANET.radius, 0] satisfies Vec3, inward: [0, 0, 1] });
  const fires = hotelFires(space).map(({ from }) => space.localOf(from));
  assert.ok(fires.length > 0);
  assert.deepEqual(fires.filter(([x, y, z]) => y < (CAVE_RIVER.waterAt(x, z)?.level ?? -Infinity)), []);
});
