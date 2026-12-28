/** @central Whoever walks the paths and the bridges of Voluna sees where they lead. These tests lay the real bodies of the plants where the woods of the world sow them and look into the room of a walker over every step of the way. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWoodLists, detailSeen, leavesShown, WOOD_SEEN } from '../src/engine/gpu/wood-lists.ts';
import { WOOD_PAINT } from '../src/engine/gpu/shaders/wood-plants.wgsl.ts';
import { add, anyPerpendicular, cross, distanceBetween, dot, hurried, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/index.ts';
import { modelOf, WOOD_KINDS, WOOD_MODELS, type WoodKind, woodModelsPatiently } from '../src/engine/mesh/woodland/models.ts';
import { LEAF_FLOATS, SHAPE, SOLID_FLOATS } from '../src/engine/mesh/woodland/parts.ts';
import { buildPlanet, createWoods, directionIn, GROUND_MAP, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';
import { deckTopAt } from '../src/engine/world/bridges/index.ts';
import { GROWN_BODIES, HABITAT, shareBesideWay, WAYSIDE, type WoodPlant } from '../src/engine/world/woodland/index.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const WALKER = { half: 0.85, over: 0.75, tall: 2 } as const;
const SHARE_AT = 8;
const LOOKED_AT = { ways: 10, bridges: 10, around: 9 } as const;
const planet = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
const { radius } = planet.recipe.shape;
const trails = planet.recipe.trails!;
const { country } = planet.recipe.rivers!;
const { models, leaves, corners } = hurried(woodModelsPatiently());
const woods = createWoods(planet, { isClear: (up, metres) => trails.isClearOfBridges(up, metres, WORLD_SEED), pathMetres: () => GROUND_MAP.reach });

function tipsOf(model: number): readonly Vec3[] {
  const { firstLeaf, leaves: count, firstCorner } = models[model]!;
  const until = models[model + 1]?.firstCorner ?? corners.length / SOLID_FLOATS;
  const blades = Array.from({ length: count }, (_, index): Vec3 => {
    const [x, y, z, long, alongX, alongY, alongZ] = leaves.subarray((firstLeaf + index) * LEAF_FLOATS) as unknown as readonly [number, number, number, number, number, number, number];
    return [x + alongX * long, y + alongY * long, z + alongZ * long];
  });
  return [...blades, ...Array.from({ length: until - firstCorner }, (_, index) => corners.subarray((firstCorner + index) * SOLID_FLOATS, (firstCorner + index) * SOLID_FLOATS + 3) as unknown as Vec3)];
}

const tips = WOOD_KINDS.flatMap((_, kind) => Array.from({ length: WOOD_MODELS.variants }, (__, variant) => tipsOf(kind * WOOD_MODELS.variants + variant)));

function inTheWay({ kind, own, foot, up, size, wide }: WoodPlant, feet: readonly Vec3[]): number {
  const near = feet.filter((at) => distanceBetween(at, foot) < GROWN_BODIES[kind]!.aside * wide + 4);
  if (near.length === 0) return 0;
  const east = anyPerpendicular(up);
  const north = cross(up, east);
  const turn = own * WOOD_MODELS.variants * 2 * Math.PI;
  const ahead = add(scale(east, Math.cos(turn)), scale(north, Math.sin(turn)));
  const side = normalize(cross(up, ahead));
  return tips[modelOf(kind as WoodKind, own)]!.filter(([x, y, z]) => {
    const point = add(foot, add(scale(ahead, x * wide), add(scale(up, y * size), scale(side, z * wide))));
    return near.some((at) => {
      const away = sub(point, at);
      const height = dot(away, normalize(at));
      return height > WALKER.over && height < WALKER.tall && length(sub(away, scale(normalize(at), height))) < WALKER.half;
    });
  }).length;
}

function plantsAround(up: Vec3, metres: number): readonly WoodPlant[] {
  return (['standing', 'low'] as const).flatMap((storey) => woods.plotsNear(up, metres).flatMap((plot) => woods.plotAt(plot, storey).plants)).filter((plant) => distanceBetween(plant.up, up) * radius < metres + 6);
}

const everyFew = <Item>(all: readonly Item[], count: number): readonly Item[] => Array.from({ length: count }, (_, index) => all[Math.floor(((index + 0.5) * all.length) / count)]!);

test('the body kept for every plant of the woods holds all of its leaves', () => {
  for (const kind of new Set(Object.values(HABITAT).flatMap(({ sown }) => Object.keys(sown)))) {
    const { aside, tall } = GROWN_BODIES[kind]!;
    const own = tips.slice(modelOf(kind as WoodKind, 0), modelOf(kind as WoodKind, 0) + WOOD_MODELS.variants).flat();
    const [reaches, rises] = own.reduce(([out, high], [x, y, z]) => [Math.max(out, Math.hypot(x, z)), Math.max(high, y)], [0, 0]);
    assert.ok(reaches <= aside && rises <= tall, `${kind} reaches ${reaches.toFixed(2)} aside and ${rises.toFixed(2)} up`);
  }
});

test('nothing tall stands in the way on the paths of Voluna', () => {
  const steps = trails.webOf(WORLD_SEED).loops.flatMap(({ line }) => line).map((at) => directionIn(country, at)).filter((up) => woods.thickness(up) > 0.5 && woods.wayMetres(up) < 0.3);
  assert.ok(steps.length > 200, `${steps.length} steps in the woods`);
  let met = 0;
  for (const middle of everyFew(steps, LOOKED_AT.ways)) {
    const feet = steps.filter((up) => distanceBetween(up, middle) * radius < LOOKED_AT.around).map((up) => scale(up, surfaceRadius(planet, up)));
    const plants = plantsAround(middle, LOOKED_AT.around);
    met += plants.length;
    const blocking = plants.map((plant) => ({ kind: plant.kind, size: plant.size, metres: woods.wayMetres(plant.up), leaves: inTheWay(plant, feet) })).filter((one) => one.leaves > 0);
    assert.deepEqual(blocking, []);
  }
  assert.ok(met > 1000, `${met} plants looked at`);
});

test('nothing stands over the deck of a bridge, nor before it', () => {
  for (const bridge of everyFew(trails.bridgesOf(WORLD_SEED).filter(({ level }) => level.name !== 'fortress'), LOOKED_AT.bridges)) {
    const reach = bridge.long / 2 + 1;
    const feet = Array.from({ length: Math.ceil(reach * 2) }, (_, index) => {
      const up = normalize(add(bridge.foot, scale(bridge.ahead, index + 0.5 - reach)));
      return scale(up, Math.max(surfaceRadius(planet, up), deckTopAt(bridge, up)));
    });
    const blocking = plantsAround(bridge.up, reach + 3).map((plant) => ({ kind: plant.kind, size: plant.size, metres: woods.wayMetres(plant.up), leaves: inTheWay(plant, feet) })).filter((one) => one.leaves > 0);
    assert.deepEqual(blocking, [], bridge.level.name);
  }
});

test('the nearer a plant stands to the way the smaller it grows, and far from it nothing is held back', () => {
  for (const kind of ['bottlebrush', 'goldenCane', 'croton', 'fern', 'lupin']) {
    const shares = Array.from({ length: 40 }, (_, step) => shareBesideWay(kind, { stem: 0.2, from: 0 }, { tall: 1, wide: 1 }, step * 0.25));
    shares.forEach((share, step) => assert.ok(step === 0 || share >= shares[step - 1]!, `${kind} at ${step * 0.25} m`));
    assert.equal(shares.at(-1), 1);
  }
  assert.equal(shareBesideWay('bottlebrush', { stem: 0.3, from: 0 }, { tall: 1.5, wide: 1.5 }, WAYSIDE.free + 0.5), 0);
});

test('however hard the machine struggles, no leaf near the eye is blown up', () => {
  const grownBy = (metres: number, detail: number): number => leavesShown(metres, 1, detailSeen(detail)) ** -WOOD_PAINT.fewerGrow;
  for (const detail of [0, 0.25, 0.5, 1]) {
    for (const metres of [0.5, 1, 2]) assert.equal(grownBy(metres, detail), 1);
    const widestSeen = Math.max(...Array.from({ length: 45 }, (_, step) => grownBy(step + 1, detail) / (step + 1)));
    assert.ok(widestSeen <= 1.001, `a leaf seems ${widestSeen.toFixed(2)} times as wide as at one metre`);
  }
  assert.ok(detailSeen(0) >= WOOD_SEEN.leastDetail);
});

test('no leaf of any kind is ever drawn larger than a leaf of its kind can be', () => {
  const SEEN_FROM = [0.7, 1.5, 3, 6, 12, 25, 45] as const;
  const MOST = { near: 1, widerPerMetre: 0.22 } as const;
  const [up, reach] = [[0, 1, 0] as Vec3, 1000];
  const longest = (kind: string, own: number): number => {
    const { firstLeaf, leaves: count } = models[modelOf(kind as WoodKind, own)]!;
    return Array.from({ length: count }, (_, index) => leaves.subarray((firstLeaf + index) * LEAF_FLOATS, (firstLeaf + index + 1) * LEAF_FLOATS)).reduce((most, leaf) => (Math.floor(leaf[15]!) === SHAPE.leaf ? Math.max(most, leaf[3]!) : most), 0);
  };
  for (const [wood, { sown }] of Object.entries(HABITAT)) for (const [kind, { sizes: [, size] }] of Object.entries(sown)) {
    const plant: WoodPlant = { wood: wood as WoodPlant['wood'], kind, size, wide: size, full: 1, up, foot: scale(up, reach), own: 0.1 };
    for (const detail of [0, 0.5, 1]) for (const metres of SEEN_FROM) {
      const lists = createWoodLists();
      const runs = lists.sort([{ middle: plant.foot, reach: 20, plants: [plant] }], [], { eye: [metres, reach, 0], planes: [], detail }, models);
      if (runs.length === 0) continue;
      const share = lists.plants()[SHARE_AT]!;
      const drawn = longest(kind, plant.own) * size * share ** -WOOD_PAINT.fewerGrow;
      assert.ok(drawn <= MOST.near + MOST.widerPerMetre * Math.max(0, metres - 3), `a leaf of ${kind} is ${drawn.toFixed(2)} m long from ${metres} m at detail ${detail}`);
    }
  }
});
