/** @central No tree of Voluna vanishes because it is far. These tests stand in several places of the world, look round to the farthest reach of the woods, and hold that wherever a wood grows something of it is drawn. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFarLists, farPaintsOf } from '../src/engine/gpu/far-woods-painter.ts';
import { FAR_WOODS_LOOK, GROVE_FLOATS, GROVE_TRAITS } from '../src/engine/gpu/shaders/far-woods.wgsl.ts';
import { createWoodLists } from '../src/engine/gpu/wood-lists.ts';
import { add, anyPerpendicular, cross, distanceBetween, hurried, normalize, rotateAround, scale, type Vec3 } from '../src/engine/math/index.ts';
import { sidePlanes } from '../src/engine/math/frustum.ts';
import { lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { woodModelsPatiently } from '../src/engine/mesh/woodland/models.ts';
import { HOVER } from '../src/engine/physics/hover-ride.ts';
import { buildPlanet, createWoods, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';
import type { ElementRule } from '../src/engine/world/placement-rules.ts';
import { TREE_HABIT } from '../src/engine/world/plant-age.ts';
import { FAR_WOODS, HABITAT, STORYBOOK_BIOMES, WOODS } from '../src/engine/world/woodland/index.ts';
import { assertShortSteps } from './support/short-steps.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const planet = buildPlanet(WORLD_SEED, VOLUNA_OF_THE_WORLD);
const { radius } = planet.recipe.shape;
const grown = () => createWoods(planet, { isClear: () => true, pathMetres: () => Number.POSITIVE_INFINITY });
const woods = grown();
const home = planet.recipe.places(WORLD_SEED)['giant-forest']!.up;
const walked = (from: Vec3, metres: number, turn: number): Vec3 => normalize(add(from, scale(rotateAround(anyPerpendicular(from), from, turn), metres / radius)));
const EYES = [home, walked(home, 900, 1), walked(home, 1600, 3), walked(home, 1500, 5)];
const PAINTS = farPaintsOf(() => [0, 0, 0]);
const SEEN = { rings: 9, turns: 36, thick: 0.95, beside: 45, spots: 150, leaves: 5 } as const;

const rulesIn = (wood: string): Readonly<Record<string, ElementRule>> => STORYBOOK_BIOMES[wood as keyof typeof STORYBOOK_BIOMES].elements;

const feetFrom = (up: Vec3, planes: ReturnType<typeof sidePlanes> = []): readonly Vec3[] => {
  hurried(woods.far.growAround(up, () => true));
  const lists = createFarLists(woods);
  const count = lists.gather(scale(up, surfaceRadius(planet, up) + 2), planes, PAINTS);
  return Array.from({ length: count }, (_, row): Vec3 => [lists.rows()[row * GROVE_FLOATS]!, lists.rows()[row * GROVE_FLOATS + 1]!, lists.rows()[row * GROVE_FLOATS + 2]!]);
};

test('wherever a wood grows inside the view, something of it is drawn', () => {
  let looked = 0;
  for (const up of EYES) {
    const feet = feetFrom(up);
    for (let ring = 0; ring < SEEN.rings; ring++) for (let turn = 0; turn < SEEN.turns; turn++) {
      const metres = WOODS.reach.standing + ((ring + 0.5) / SEEN.rings) * (FAR_WOODS_LOOK.goesOut[0] - WOODS.reach.standing);
      const spot = walked(up, metres, (turn / SEEN.turns) * 2 * Math.PI);
      if (woods.thickness(spot) < SEEN.thick || woods.trailMetres(spot) < FAR_WOODS.offTrail) continue;
      looked++;
      const ground = scale(spot, surfaceRadius(planet, spot));
      assert.ok(feet.some((foot) => distanceBetween(foot, ground) < SEEN.beside), `a wood ${metres.toFixed(0)} m away draws nothing`);
    }
  }
  assert.ok(looked > SEEN.spots, `${looked} places in the woods`);
});

test('every kind of tree that a wood sows is seen from far', () => {
  const trees = Object.entries(HABITAT).flatMap(([wood, { sown }]) => Object.keys(sown).filter((kind) => rulesIn(wood)[kind]?.habit === TREE_HABIT));
  assert.deepEqual([...new Set(trees)].sort(), [...FAR_WOODS.kinds].sort());
});

test('the far woods are there before the trees nearby end, and reach as far as they are grown', () => {
  const [from, until] = FAR_WOODS_LOOK.comesIn;
  assert.ok(from < until && until <= WOODS.reach.standing);
  assert.ok(FAR_WOODS_LOOK.goesOut[1] <= FAR_WOODS.within);
});

test('every tree that is grown one by one draws leaves out to where the far woods begin', () => {
  const { models } = hurried(woodModelsPatiently());
  const plants = woods.plotsNear(home, 40).flatMap((plot) => woods.plotAt(plot, 'standing').plants).filter(({ kind }) => (FAR_WOODS.kinds as readonly string[]).includes(kind));
  assert.ok(plants.length > 20);
  for (const detail of [0, 1]) for (const plant of plants.slice(0, 40)) {
    const eye = add(plant.foot, scale(anyPerpendicular(plant.up), WOODS.reach.standing));
    const runs = createWoodLists().sort([{ middle: plant.foot, reach: 20, plants: [plant] }], [], { eye, planes: [], detail }, models);
    assert.ok(runs.length === 1 && runs[0]!.leaves >= SEEN.leaves, `${plant.kind} shows ${runs[0]?.leaves ?? 0} leaves`);
  }
});

test('no grove in the picture is left out', () => {
  const up = EYES[0]!;
  const eye = scale(up, surfaceRadius(planet, up) + 40);
  const all = feetFrom(up);
  for (let turn = 0; turn < 8; turn++) {
    const ahead = rotateAround(anyPerpendicular(up), up, turn * 0.785);
    const m = multiply(perspectiveReversedInfinite(1, 16 / 9, 0.05), lookAt(eye, add(eye, ahead), up));
    const kept = new Set(feetFrom(up, sidePlanes(m)).map(String));
    const along = (row: number, [x, y, z]: Vec3): number => m[row]! * x + m[4 + row]! * y + m[8 + row]! * z + m[12 + row]!;
    const seen = all.filter((foot) => along(3, foot) > 0 && Math.abs(along(0, foot)) < along(3, foot) && Math.abs(along(1, foot)) < along(3, foot));
    assert.ok(seen.every((foot) => kept.has(String(foot))));
    assert.ok(kept.size < all.length * 0.7, 'what is behind the eye is not drawn');
  }
});

test('the far woods grow in steps so short that no picture waits for them, and keep off the paths', () => {
  assertShortSteps('far woods', () => grown().far.growAround(home, () => true), 400);
  hurried(woods.far.growAround(home, () => true));
  const groves = woods.far.plotsNear(home).flatMap((plot) => woods.far.grownAt(plot)!.groves);
  assert.ok(groves.length > 3000, `${groves.length} groves`);
  groves.forEach(({ up }) => assert.ok(woods.trailMetres(up) >= FAR_WOODS.offTrail));
  assert.ok(cross(home, groves[0]!.up).every(Number.isFinite));
});

test('no far grove stands where the ground is taken, as in a town', () => {
  const everywhere = woods.far.plotsNear(home).flatMap((plot) => woods.far.grownAt(plot)?.groves ?? []);
  const taken = everywhere[0]!.up;
  const reach = 60;
  const isTaken = (up: Vec3, metres: number): boolean => distanceBetween(up, taken) * radius < reach + metres;
  const beside = createWoods(planet, { isClear: (up, metres) => !isTaken(up, metres), pathMetres: () => Number.POSITIVE_INFINITY });
  hurried(beside.far.growAround(home, () => true));
  const groves = beside.far.plotsNear(home).flatMap((plot) => beside.far.grownAt(plot)!.groves);
  assert.ok(everywhere.some(({ up }) => isTaken(up, 0)) && groves.length > 3000);
  assert.ok(groves.every(({ up }) => !isTaken(up, FAR_WOODS.offBuilt)));
});

const RIDE = { pictures: 240, perSecond: 60, steps: 4, looksEvery: 30 } as const;

test('at the top speed of the board a grove stays until the trees of its own place are grown, whatever their kind', () => {
  const riding = grown();
  hurried(riding.growAhead(home));
  const lists = createFarLists(riding);
  let up = home;
  let work = riding.growthWanted(up);
  let standIns = 0;
  for (let picture = 1; picture <= RIDE.pictures; picture++) {
    up = walked(up, HOVER.paces.top / RIDE.perSecond, 0);
    work = riding.growthWanted(up) ?? work;
    for (let step = 0; step < RIDE.steps; step++) work?.next();
    if (picture % RIDE.looksEvery > 0) continue;
    const count = lists.gather(scale(up, surfaceRadius(planet, up) + 2), [], PAINTS);
    for (let row = 0; row < count; row++) {
      const at = row * GROVE_FLOATS;
      const [x, y, z] = lists.rows().subarray(at, at + 3) as unknown as Vec3;
      const foot = normalize([x, y, z]);
      if (distanceBetween(foot, up) * radius > FAR_WOODS_LOOK.comesIn[1]) continue;
      const isStandingIn = (lists.rows()[at + GROVE_TRAITS.at]! & GROVE_TRAITS.standsIn) > 0;
      assert.equal(isStandingIn, !riding.grownAt(riding.plotUnder(foot), 'standing'));
      standIns += Number(isStandingIn);
    }
  }
  assert.ok(standIns > 100, `${standIns} groves stood in for trees to come`);
});

test('what stands around the one who looks is never forgotten, however many places are grown ahead', () => {
  const kept = grown();
  hurried(kept.growthWanted(home)!);
  for (let place = 1; place * WOODS.reach.standing ** 2 * Math.PI < 2 * WOODS.remembers * WOODS.plotMetres ** 2; place++) hurried(kept.growNear(walked(home, 700 * place, 0), WOODS.reach.standing));
  const gone = kept.plotsNear(home, WOODS.reach.standing).filter((plot) => !kept.grownAt(plot, 'standing'));
  assert.equal(gone.length, 0);
});
