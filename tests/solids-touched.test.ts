/** @central Holds what stands in the gardens and in the open sand to what is drawn of it: a hand meets a lamp post, a fence, a gate, a bench and a pillar where it is seen and nothing beside them, feet do not walk through them, and a step near them stays cheap. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, distanceBetween, length, normalize, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createSolidFlesh, SOLID_VERTEX_FLOATS, solidMesh } from '../src/engine/mesh/index.ts';
import { createBracing } from '../src/engine/physics/bracing.ts';
import { createBrushing } from '../src/engine/physics/brushing.ts';
import { createFending } from '../src/engine/physics/fending.ts';
import { createSimulation, type Ground, withFeltBuildings } from '../src/engine/physics/index.ts';
import { createTouching } from '../src/engine/physics/touching.ts';
import { worldOfFrame } from '../src/engine/world/bridges/index.ts';
import { allStanding, buildPlanet, GARDEN_FURNITURE, gardenFurnitureOn, lampPostsOn, laySandPillars, PILLARS, SAND_SOLIDS, type SolidKind, type StandingSolid, surfaceRadius, WORLD_SEED } from '../src/engine/world/index.ts';
import { diceOf } from '../src/engine/world/sanctuary-plan.ts';
import { missedOn, placesOn } from './support/drawn-places.ts';

const PLACES = 30;
const NORMAL = 3;
const TICK = 1 / 60;
const MOST_ASKED = 20_000;
const FAR = () => Infinity;

const planet = buildPlanet(WORLD_SEED);
const pillars = laySandPillars(planet, FAR);
const furniture = gardenFurnitureOn(planet);
const standing = allStanding([furniture, lampPostsOn(planet), pillars]);
const KINDS: Readonly<Record<string, SolidKind>> = { ...GARDEN_FURNITURE, ...SAND_SOLIDS };
const tally = { triangles: 0 };
const flesh = createSolidFlesh(KINDS, standing.near, tally);
const everything: readonly StandingSolid[] = [...furniture.all, ...pillars.all.flatMap(({ stones }) => stones)];
const firstOf = (kind: string): StandingSolid => everything.find((solid) => solid.kind === kind)!;

const trianglesOf = (kind: SolidKind): Float32Array => {
  const { vertices, indices } = solidMesh(kind, 0);
  const whole = Float32Array.from([...indices].flatMap((corner) => {
    const own = vertices.subarray(corner * SOLID_VERTEX_FLOATS, (corner + 1) * SOLID_VERTEX_FLOATS);
    return [own[0]!, own[1]!, own[2]!, own[4]!, own[5]!, own[6]!];
  }));
  return whole;
};

for (const kind of ['lamp post', 'fence', 'garden gate', 'bench', 'pillar base', 'pillar capital', 'fallen drum']) {
  test(`a hand meets the ${kind} where it is drawn`, () => {
    const solid = firstOf(kind);
    const along = KINDS[kind]!.stretches?.along ?? [0, 0, 0];
    const longer = ([x, y, z]: Vec3): Vec3 => [x * (1 + (solid.long - 1) * along[0]), y * (1 + (solid.long - 1) * along[1]), z * (1 + (solid.long - 1) * along[2])];
    const drawn = { mesh: trianglesOf(KINDS[kind]!), floats: 6, normalAt: NORMAL };
    const places = placesOn(drawn, PLACES, diceOf(WORLD_SEED, 5)).filter(({ at: [x, y, z] }) => y > 0.05 && (kind !== 'pillar base' || Math.hypot(x, z) > PILLARS.radius * 1.1));
    const missed = missedOn(drawn, places, (at, within) => flesh.outside(worldOfFrame(solid, longer(at)), within));
    assert.deepEqual(missed.map(({ at }) => at), []);
  });
}

test('the shaft of a pillar is solid as high as it stands, and the air beside and over it is free', () => {
  const { stones, height } = pillars.all.find(({ isBroken }) => isBroken)!;
  const at = (x: number, y: number): number => flesh.outside(worldOfFrame(stones[0]!, [x, y, 0]), 1);
  assert.ok(at(0, height - 0.1) < 0 && at(0, height + 0.1) > 0.08);
  const beside = at(0.8, height * 0.7);
  assert.ok(beside > 0.3 && beside < 0.45, `${beside.toFixed(2)} m free`);
});

test('nobody walks through a pillar, a lamp post or a gate, and a step beside them is light', () => {
  const ground = withFeltBuildings(
    { sea: 0, under: (direction) => ({ radius: Math.max(surfaceRadius(planet, direction), standing.topAt(direction)) }), freeAt: flesh.outside, wood: { isPost: () => false, holds: (point) => flesh.outside(point, 1e-4) < 0 } } satisfies Ground,
    { isFelt: () => true, topAt: standing.topAt, floorAt: (direction) => surfaceRadius(planet, direction) },
  );
  for (const kind of ['pillar shaft', 'lamp post']) {
    const { foot, ahead } = firstOf(kind);
    const from = normalize(add(foot, scale(ahead, 1.6)));
    const simulation = createSimulation(ground, from, scale(ahead, -1), undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, createTouching([createFending(), createBracing(), createBrushing()]));
    const asked = Array.from({ length: 120 }, () => {
      const before = tally.triangles;
      simulation.step({ forward: 1, turn: 0 }, TICK);
      const { position } = simulation.walker();
      const apart = distanceBetween(scale(normalize(position), length(foot)), foot);
      assert.ok(apart > 0.15, `in the middle of the ${kind}`);
      return tally.triangles - before;
    });
    assert.ok(Math.max(...asked) < MOST_ASKED, `one step beside the ${kind} looks at ${Math.max(...asked)} triangles`);
  }
});

test('where nothing is built the bare floor is never asked for, and one place is worked out once', () => {
  const asked = { floors: 0, tops: 0 };
  const standing = allStanding([{ near: ([x]) => (x > 0 ? [{} as StandingSolid] : []), topAt: () => { asked.tops += 1; return 2; } }]);
  const land = withFeltBuildings({ under: () => ({ radius: 1 }), sea: 0 }, { isFelt: () => true, topAt: standing.topAt, floorAt: () => { asked.floors += 1; return 1; } });
  const [away, beside]: readonly Vec3[] = [[-1, 0, 0], [1, 0, 0]];
  for (const direction of [away!, away!]) assert.ok(!land.wood!.isPost(direction) && land.beneathTrees!(direction).radius === 1);
  assert.deepEqual(asked, { floors: 0, tops: 0 });
  assert.ok(land.wood!.isPost(beside!) && land.beneathTrees!(beside!).radius === 1);
  assert.equal(asked.tops, 1);
});
