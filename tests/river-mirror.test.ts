/** @central Holds the banks to the water beside them: whoever stands at a reach has the mirror at the height of that reach, it lets go as they walk away or climb, and it never goes under the water with a diver. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { MIRROR_SEEN, riverMirror } from '../src/engine/gpu/salt-mirror.ts';
import { buildPlanet, WORLD_SEED } from '../src/engine/world/index.ts';
import { directionIn } from '../src/engine/world/rivers/country.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const voluna = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
const rivers = voluna.recipe.rivers!;
const { radius } = voluna.recipe.shape;
const mirrorAt = riverMirror(rivers, voluna);
const reaches = rivers.netOf(WORLD_SEED).lines.flatMap((line) => line.filter((_, index) => index % 9 === 4)).map(({ at }) => directionIn(rivers.country, at));
const over = (up: Vec3, metres: number): ReturnType<typeof mirrorAt> => mirrorAt(scale(up, radius + rivers.riverAt(up, WORLD_SEED)!.level + metres));

test('whoever stands at a reach sees its banks in it, at the height of its water', () => {
  assert.ok(reaches.length > 10);
  for (const up of reaches) {
    const { share, radius: level } = over(up, 1.7);
    assert.equal(share, 1);
    assert.equal(level, radius + rivers.riverAt(up, WORLD_SEED)!.level);
  }
});

test('the mirror lets go up in the air, under water and far from any river', () => {
  for (const up of reaches) for (const metres of [-0.5, MIRROR_SEEN.river.above[1]]) assert.equal(over(up, metres).share, 0);
  assert.equal(mirrorAt(scale(reaches[0]!, -radius)).share, 0);
});
