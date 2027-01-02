/** @central The pink trees, in the ruins and in the court of the temple, are touched where their bark is drawn and nowhere else, while their ruin rises and while they grow; whoever walks at one meets its roots, comes near enough to open the way, and is never stopped in empty air. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { loneTreeWork, type SanctuaryModel, sanctuaryModel } from '../src/engine/mesh/sanctuary/model.ts';
import { createPaintedFlesh, type LoneTree } from '../src/engine/mesh/sanctuary/painted-flesh.ts';
import { SANCTUARY_VERTEX, stuffIn } from '../src/engine/mesh/sanctuary/brush.ts';
import type { Raise } from '../src/engine/mesh/index.ts';
import { AWAKENING } from '../src/engine/physics/awakening.ts';
import { createSimulation, type Ground, type WalkerIntent, withPlantedTrees } from '../src/engine/physics/index.ts';
import { diceOf } from '../src/engine/world/index.ts';
import { frameOfTree, fromTreeFloor } from '../src/engine/world/revealing-tree.ts';
import { fromSanctuary, sanctuariesOf, type Standing, thresholdHeight } from '../src/engine/world/sanctuary-site.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const FLOOR = 620;
const SEED = 11;
const MOST_ASKED = 80_000;
const GRAZES = 0.005;
const up = normalize([0.3, 1, 0.2]);
const lone: LoneTree = { tree: { at: scale(up, FLOOR), up, free: 9 }, seed: SEED };
const frame = frameOfTree(lone.tree);
const [sanctuary] = sanctuariesOf(WORLD_SEED);
const [RISING, GROWN, SUNK, LET_THROUGH] = [{ lift: -1.5, trunk: 0.6 }, { lift: 0, trunk: 1 }, { lift: -100, trunk: 1 }, { lift: 0, trunk: 0 }];

let ruins: readonly Standing[] = [];
const standsAs = (stands: Omit<Standing, 'sanctuary'>): void => {
  ruins = [{ sanctuary: sanctuary!, ...stands }];
};

const work = loneTreeWork(SEED, 'meadow');
work.chores.forEach((chore) => chore());
const models = { loneTree: work.finished(), sanctuary: sanctuaryModel(sanctuary!) };
const flesh = createPaintedFlesh({ ruins: () => ruins, lone: () => lone });
const raise = flesh.hearing((async ({ raises }: { readonly raises: keyof typeof models }) => models[raises]) as unknown as Raise);

function barkSpots({ mesh: { vertices, indices } }: SanctuaryModel, count: number): readonly Vec3[] {
  const [metres, bytes, roll] = [new Float32Array(vertices), new Uint8Array(vertices), diceOf(5, 1)];
  const floats = SANCTUARY_VERTEX.bytes / 4;
  const placeOf = (corner: number): Vec3 => [...metres.subarray(corner * floats, corner * floats + 3)] as unknown as Vec3;
  const faces = Array.from({ length: indices.length / 3 }, (_, face) => face * 3).filter((face) => stuffIn(bytes[indices[face]! * SANCTUARY_VERTEX.bytes + SANCTUARY_VERTEX.stroke + 2]!) === 'bark');
  return Array.from({ length: count }, () => {
    const face = faces[Math.floor(roll() * faces.length)]!;
    const [one, other] = [roll(), roll()].toSorted((a, b) => a - b) as [number, number];
    return [one, other - one, 1 - other].map((share, corner) => scale(placeOf(indices[face + corner]!), share)).reduce(add);
  });
}

const isFelt = (at: Vec3): boolean => flesh.freeAt(at, 1) < GRAZES;

test('nothing can be touched before the picture of a tree is there', async () => {
  const spots = barkSpots(models.loneTree, 50).map((spot) => fromTreeFloor(frame, spot));
  assert.ok(!spots.some(isFelt));
  await raise({ raises: 'loneTree', seed: SEED, biome: 'meadow' });
  await raise({ raises: 'sanctuary', plan: sanctuary!.plan, biome: 'meadow' });
  assert.ok(spots.some(isFelt));
});

test('the bark of the tree in the court is felt where it is drawn, from its roots to its boughs', () => {
  const missed = barkSpots(models.loneTree, 300).filter((spot) => !isFelt(fromTreeFloor(frame, spot)));
  assert.ok(missed.length <= 2, `${missed.length} of 300 places are not felt`);
});

test('the bark of a ruin is felt while the ruin rises and the tree grows, and is gone when the way opens', () => {
  const foot = thresholdHeight(sanctuary!);
  const spots = barkSpots(models.sanctuary, 200);
  const missedAs = (stands: typeof GROWN): number => {
    standsAs(stands);
    const { lift, trunk } = stands;
    return spots.filter(([x, y, z]) => !isFelt(fromSanctuary(sanctuary!, [x * trunk, foot + (y - foot) * trunk + lift, z * trunk]))).length;
  };
  assert.ok(missedAs(GROWN) <= 2);
  assert.ok(missedAs(RISING) <= 2);
  assert.equal(missedAs(SUNK), spots.length);
  standsAs(LET_THROUGH);
  assert.ok(!spots.some((spot) => isFelt(fromSanctuary(sanctuary!, spot))));
});

const bare: Ground = { under: () => ({ radius: FLOOR }), freeAt: (_, within) => within };
const ground = withPlantedTrees(bare, flesh);

test('whoever only asks for a height finds the trunk a post and no ground in the crown', () => {
  const heightAt = (x: number, z: number): number => ground.under(fromTreeFloor(frame, [x, 0, z])).radius - FLOOR;
  assert.ok(heightAt(0, 0) > 2);
  const around = Array.from({ length: 200 }, (_, step) => heightAt(Math.cos(step) * (2 + step / 40), Math.sin(step) * (2 + step / 40)));
  assert.ok(around.every((metres) => metres >= 0 && metres < 1.6), `something stands ${Math.max(...around).toFixed(1)} m high beside the trunk`);
  assert.ok(around.some((metres) => metres > 0.1), 'the roots are steps');
  assert.equal(heightAt(40, 0), 0);
});

const overhead = (position: Vec3, metres: number): Vec3 => scale(position, 1 + metres / length(position));
const nearestBark = (position: Vec3): number => Math.min(...[0.1, 0.4, 0.9, 1.4, 1.8].map((high) => flesh.freeAt(overhead(position, high), 5)));
const INTENT: WalkerIntent = { forward: 1.25, turn: 0, jump: false };

interface Walked {
  readonly closest: number;
  readonly end: Vec3;
}

function walkAt(turn: number, leaps: boolean): Walked {
  const start = fromTreeFloor(frame, [Math.cos(turn) * 9, 0, Math.sin(turn) * 9]);
  const simulation = createSimulation(ground, start, normalize(tangentPart(sub(lone.tree.at, start), normalize(start))));
  let closest = Infinity;
  for (let step = 0, stoodFor = 0; step < 400 && stoodFor < 5; step++) {
    const before = simulation.walker().position;
    const asked = flesh.asked();
    simulation.step({ ...INTENT, jump: leaps && step > 150 && step % 45 < 8 }, 1 / 60);
    assert.ok(flesh.asked() - asked < MOST_ASKED, `one step looks at ${flesh.asked() - asked} triangles`);
    const { position } = simulation.walker();
    stoodFor = !leaps && step > 60 && distanceBetween(position, before) < 1e-3 ? stoodFor + 1 : 0;
    assert.ok(stoodFor === 0 || nearestBark(position) < 0.5, `somebody is stopped ${nearestBark(position).toFixed(1)} m before the bark`);
    closest = Math.min(closest, Math.acos(Math.min(1, dot(normalize(position), up))) * FLOOR);
  }
  return { closest, end: simulation.walker().position };
}

const TURNS = [0, 1, 2, 3, 4, 5];

test('whoever walks at the tree is stopped by its bark alone', () => {
  for (const turn of TURNS) assert.ok(!flesh.holds(overhead(walkAt(turn, false).end, 0.9)), 'somebody stands within the trunk');
});

test('whoever steps over the roots comes near enough to touch the trunk, from every side', () => {
  const nearest = TURNS.map((turn) => walkAt(turn, true).closest);
  assert.ok(nearest.every((metres) => metres < AWAKENING.opensWithin), `the tree keeps people ${nearest.map((metres) => metres.toFixed(2)).join(', ')} m away`);
});
