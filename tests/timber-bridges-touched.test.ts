/** @central Holds the wooden bridges to what is drawn of them: whatever is seen is met by a hand, the way over the planks is free, and whoever walks it gets across in light steps. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, length, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createBridgeFlesh, createFeltWalls } from '../src/engine/mesh/index.ts';
import { timberMesh } from '../src/engine/mesh/bridges/index.ts';
import { feltWorks } from '../src/engine/mesh/felt-works.ts';
import { createBracing } from '../src/engine/physics/bracing.ts';
import { createBrushing } from '../src/engine/physics/brushing.ts';
import { createFending } from '../src/engine/physics/fending.ts';
import { createSimulation, type Ground } from '../src/engine/physics/index.ts';
import { createTouching } from '../src/engine/physics/touching.ts';
import { bridgeGround, deckAt, isMasonry, localIn, withStones } from '../src/engine/world/bridges/index.ts';
import { diceOf } from '../src/engine/world/sanctuary-plan.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { WORK_VERTEX_FLOATS } from '../src/engine/mesh/work-shapes.ts';
import { missedOn, placesOn } from './support/drawn-places.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const PLACES = 60;
const NORMAL = 3;
const STRIDE = { tick: 1 / 60, reach: 0.7, steps: 300, edge: 0.4 } as const;
const OVER_THE_DECK = { from: 0.15, tall: 0.6, within: 0.8 } as const;
const MOST_ASKED = 20_000;

const wooden = VOLUNA_OF_THE_WORLD.trails!.bridgesOf(WORLD_SEED).filter((bridge) => !isMasonry(bridge));
const oneOfEach = [...new Map(wooden.map((bridge) => [bridge.level.name, bridge])).values()];

oneOfEach.forEach((bridge) => {
  const { long, level, foot, ahead, up, aside } = bridge;
  const inWorld = ([x, y, z]: Vec3): Vec3 => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));

  test(`a hand meets the ${level.name} bridge where it is drawn, and nothing over its planks`, () => {
    const roll = diceOf(WORLD_SEED, Math.round(long));
    const drawn = { mesh: timberMesh(bridge, WORLD_SEED), floats: WORK_VERTEX_FLOATS, normalAt: NORMAL };
    const { outside } = createBridgeFlesh([bridge], createFeltWalls(), WORLD_SEED);
    assert.deepEqual(missedOn(drawn, placesOn(drawn, PLACES, roll), (at, within) => outside(inWorld(at), within)), []);
    Array.from({ length: PLACES }, () => {
      const x = (roll() - 0.5) * long;
      const over: Vec3 = [x, deckAt(bridge, x) + OVER_THE_DECK.from + roll() * OVER_THE_DECK.tall, (roll() - 0.5) * 2 * level.half * OVER_THE_DECK.within];
      assert.ok(outside(inWorld(over), 1) > 0, `solid air at ${over}`);
    });
  });

  test(`whoever walks over the ${level.name} bridge gets across in light steps`, () => {
    const tally = { triangles: 0 };
    const wood = feltWorks(() => timberMesh(bridge, WORLD_SEED), tally);
    const built = withStones(bridgeGround([bridge]), { outside: (at, within) => wood.outside(localIn(bridge, at), within) });
    const starts = -long / 2 + STRIDE.edge;
    let here = inWorld([starts, deckAt(bridge, starts), level.half * 0.5]);
    const ground: Ground = { sea: 0, under: (direction) => ({ radius: Math.max(length(foot) - 9, built.topUnder(direction, length(here), STRIDE.reach)) }), isSolid: built.touches, freeAt: built.freeAt };
    const simulation = createSimulation(ground, here, ahead, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, createTouching([createFending(), createBracing(), createBrushing()]));
    const asked = Array.from({ length: STRIDE.steps }, () => {
      const before = tally.triangles;
      simulation.step({ forward: 1, turn: 0 }, STRIDE.tick);
      here = simulation.walker().position;
      return tally.triangles - before;
    });
    const [x, y] = localIn(bridge, here);
    assert.ok(x > starts + 3.5, `he came only ${x - starts} m far`);
    assert.ok(Math.abs(y - deckAt(bridge, x)) < 0.05, `he stands ${y - deckAt(bridge, x)} m off the planks`);
    assert.ok(Math.max(...asked) < MOST_ASKED, `one step looks at ${Math.max(...asked)} triangles`);
  });
});
