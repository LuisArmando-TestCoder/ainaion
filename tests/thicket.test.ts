import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { BUSH_PAINTS } from '../src/engine/mesh/woodland/bushes.ts';
import { WOOD_KINDS, WOOD_MODELS, woodModelsPatiently } from '../src/engine/mesh/woodland/models.ts';
import { LEAF_FLOATS, MATTER, SOLID_FLOATS } from '../src/engine/mesh/woodland/parts.ts';
import { buildPlanet, createWoods, FIRST_PLANET, STORYBOOK_BIOMES, STORYBOOK_LAYERS, WORLD_SEED } from '../src/engine/world/index.ts';
import { BUSHES, type BushName, PINE_REACH, risesAt, THICKETS } from '../src/engine/world/woodland/index.ts';

const FAR = 9;
const NEIGHBOURS_WITHIN = 7;
const REDDEST_BARK = 1.4;
const PINE_TALL = 13;
const { radius } = FIRST_PLANET.shape;
const withoutThickets = Object.fromEntries(Object.entries(STORYBOOK_BIOMES).filter(([wood]) => wood !== 'flowering thicket'));
const woodsOf = (biomes: NonNullable<typeof FIRST_PLANET.biomes>) => createWoods(buildPlanet(WORLD_SEED, { ...FIRST_PLANET, biomes, layers: STORYBOOK_LAYERS }), { isClear: () => true, pathMetres: () => FAR });
const [woods, bare] = [woodsOf(STORYBOOK_BIOMES), woodsOf(withoutThickets)];
const risesOver = (up: Vec3): number => {
  const [x, y, z] = scale(up, radius);
  return risesAt({ x, y, z });
};
const spots = Array.from({ length: 3000 }, (_, index): Vec3 => {
  const height = 1 - (2 * (index + 0.5)) / 3000;
  const flat = Math.sqrt(1 - height * height);
  return normalize([flat * Math.cos(index * 2.399963), height, flat * Math.sin(index * 2.399963)]);
});
const hearts = spots.filter((up) => woods.thickness(up) > 0.6 && risesOver(up) > THICKETS.heart + THICKETS.soft).slice(0, 12);
const isBush = (kind: string): kind is BushName => kind in BUSHES;
const plantsNear = (from: typeof woods, up: Vec3) => (['standing', 'low'] as const).flatMap((storey) => from.plotsNear(up, NEIGHBOURS_WITHIN).flatMap((plot) => from.plotAt(plot, storey).plants)).filter((plant) => distanceBetween(plant.up, up) * radius < 2 * NEIGHBOURS_WITHIN);

test('several kinds of bush share a thicket', () => {
  assert.ok(hearts.length > 5, `${hearts.length} thickets`);
  const mixes = hearts.map((up) => new Set(plantsNear(woods, up).map(({ kind }) => kind).filter(isBush)).size);
  const mean = mixes.reduce((sum, kinds) => sum + kinds, 0) / mixes.length;
  assert.ok(mean >= 4, `${mixes.join(', ')} kinds`);
});

test('every kind of bush grows somewhere, and only where a thicket rises', () => {
  const grown = hearts.flatMap((up) => plantsNear(woods, up)).filter(({ kind }) => isBush(kind));
  assert.deepEqual(Object.keys(BUSHES).filter((kind) => !grown.some((bush) => bush.kind === kind)), []);
  grown.forEach(({ kind, up }) => assert.ok(risesOver(up) > THICKETS.edge - THICKETS.soft - 0.01, `${kind} at ${risesOver(up)}`));
});

test('a thicket takes no place from what stands in the other woods', () => {
  hearts.forEach((up) => {
    const standing = (from: typeof woods) => from.plotsNear(up, NEIGHBOURS_WITHIN).flatMap((plot) => from.plotAt(plot, 'standing').plants).filter(({ kind }) => !isBush(kind));
    assert.deepEqual(standing(woods), standing(bare));
  });
});

test('the bark of a bush is the brown of wood, never brick red', () => {
  const barks = Object.entries(BUSH_PAINTS).flatMap(([kind, paints]) => ('bark' in paints ? [{ kind, bark: paints.bark }] : []));
  assert.ok(barks.length > 4);
  barks.forEach(({ kind, bark: [red, green] }) => assert.ok(red / green < REDDEST_BARK, `${kind}: ${red / green}`));
});

test('a pine is clothed in needles, not a bare pole', () => {
  const { models, leaves } = hurried(woodModelsPatiently());
  const { firstLeaf, leaves: count } = models[WOOD_KINDS.indexOf('conifer') * WOOD_MODELS.variants]!;
  const needles = Array.from({ length: count }, (_, leaf) => (firstLeaf + leaf) * LEAF_FLOATS).reduce((area, at) => area + leaves[at + 3]! * leaves[at + 7]!, 0);
  assert.ok(needles > 6 * PINE_TALL * PINE_REACH, `${needles} square metres`);
});

test('the stems of a bush are cane, which yields to the being and clears the view of it', () => {
  const { models, corners } = hurried(woodModelsPatiently());
  WOOD_KINDS.filter(isBush).forEach((kind) => {
    const first = WOOD_KINDS.indexOf(kind) * WOOD_MODELS.variants;
    const [from, to] = [models[first]!.firstCorner, models[first + 1]!.firstCorner];
    for (let corner = from; corner < to; corner++) assert.equal(corners[corner * SOLID_FLOATS + 3], MATTER.cane, kind);
  });
});
