/** @central Holds the towns of Voluna to what they are: a few houses in a clearing, low among the hills, that keep every rule of TOWN_RULES, let the path through, stop whoever walks into a wall, carry whoever lands on a roof, and have panes to light. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, distanceBetween, dot, length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { buildPlanet, surfaceRadius, TOWNS, WORLD_SEED } from '../src/engine/world/index.ts';
import { HOUSE, houseParts } from '../src/engine/world/towns.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const planet = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
const { radius } = planet.recipe.shape;
const land = planet.recipe.towns!;
const towns = land.townsOf(WORLD_SEED);
const ground = land.groundOf(WORLD_SEED);
type Town = (typeof towns)[number];
const placeIn = ({ foot, up, ahead, aside }: Town, [x, y, z]: Vec3): Vec3 => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));

test('there are towns, far from each other, each of a few houses in a clearing', () => {
  assert.ok(towns.length >= 2 && towns.length <= TOWNS.most, `${towns.length} towns`);
  towns.forEach((town, index) => {
    assert.ok(town.houses.length >= TOWNS.houses[0] && town.houses.length <= TOWNS.houses[1]);
    assert.ok(planet.recipe.clearings!.measure(town.up, WORLD_SEED) > TOWNS.open);
    towns.slice(index + 1).forEach((other) => assert.ok(distanceBetween(town.up, other.up) * radius >= TOWNS.apart));
  });
});

test('every sill lies over the land under its house, and the stone under it reaches the land', () => {
  for (const town of towns) for (const house of town.houses) for (const [x, z] of [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    const [cos, sin] = [Math.cos(house.turn), Math.sin(house.turn)];
    const [front, side] = [x * house.long, z * house.wide];
    const at = normalize(placeIn(town, [house.at[0] + front * cos - side * sin, 0, house.at[1] + front * sin + side * cos]));
    const over = dot(scale(at, surfaceRadius(planet, at)), town.up) - length(town.foot) - house.sill;
    assert.ok(over < 0 && over > -HOUSE.sinks, `the land lies ${over.toFixed(2)} m from the sill`);
  }
});

test('a wall stops whoever walks into it, a roof carries whoever lands on it, and the path stays free', () => {
  for (const town of towns) {
    for (const house of town.houses) {
      const [x, z] = house.at;
      assert.ok(ground.holds(placeIn(town, [x, house.sill + 1, z])));
      const over = placeIn(town, [x, house.sill + 14, z]);
      assert.ok(ground.topUnder(normalize(over), length(over), 0) > length(town.foot) + house.sill + house.tall);
    }
    for (const metres of [-28, -10, 0, 10, 28]) assert.ok(!ground.holds(placeIn(town, [metres, 1.2, 0])) || planet.recipe.trails!.metres.measure(normalize(placeIn(town, [metres, 0, 0])), WORLD_SEED) > TOWNS.offPath);
  }
});

test('every house has panes to light on all four sides, and a door', () => {
  for (const house of towns.flatMap(({ houses }) => houses)) {
    const parts = houseParts(house);
    assert.ok(parts.filter(({ stone }) => stone === 'pane').length >= 6);
    assert.equal(parts.filter(({ stone }) => stone === 'iron').length, 1);
  }
});
