/** @central What a step costs beside stone. Somebody walks along the parapets of both stone bridges with a hand at the wall. Every question goes to the few triangles round the hand, however many stones the wall has, and no stone is laid while a step waits. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, length, scale, type Vec3 } from '../src/engine/math/index.ts';
import { createBridgeFlesh, createFeltWalls } from '../src/engine/mesh/index.ts';
import { masonryMesh } from '../src/engine/mesh/bridges/index.ts';
import { createBracing } from '../src/engine/physics/bracing.ts';
import { createBrushing } from '../src/engine/physics/brushing.ts';
import { createFending } from '../src/engine/physics/fending.ts';
import { createSimulation, type Ground } from '../src/engine/physics/index.ts';
import { createTouching } from '../src/engine/physics/touching.ts';
import { withStones } from '../src/engine/world/index.ts';
import { bridgeGround, deckAt, isMasonry } from '../src/engine/world/bridges/index.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { layingHere } from './support/laid-here.ts';
import { VOLUNA_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const WALK = { along: 0.1, over: 0.4, hand: 0.9, feels: 0.02, beside: 0.42, steps: 180, rests: 20, reach: 0.7, tick: 1 / 60 } as const;
const MOST_ASKED = 20_000;

async function assertLightSteps(nth: number): Promise<void> {
  const bridge = VOLUNA_OF_THE_WORLD.trails!.bridgesOf(WORLD_SEED).filter(isMasonry)[nth]!;
  const { foot, ahead, up, aside, long, level } = bridge;
  const at = (x: number, y: number, z: number): Vec3 => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))));
  const walls = createFeltWalls();
  const { indexWall, settled } = layingHere();
  await walls.hearing(indexWall)(Object.values(masonryMesh(bridge, WORLD_SEED)).map((mesh) => ({ mesh })), bridge);
  const bare = bridgeGround([bridge]);
  const built = withStones(bare, createBridgeFlesh([bridge], walls, WORLD_SEED));
  const [x, y] = [long * WALK.along, deckAt(bridge, long * WALK.along) + WALK.over];
  let side = level.half;
  while (bare.holds(at(x, y + WALK.hand, side))) side -= WALK.feels;
  let here = at(x, y, side - WALK.beside);
  const ground: Ground = { sea: 0, under: (direction) => ({ radius: Math.max(0, built.topUnder(direction, length(here), WALK.reach)) }), isSolid: built.touches, freeAt: built.freeAt };
  const simulation = createSimulation(ground, here, ahead, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, createTouching([createFending(), createBracing(), createBrushing()]));
  const asked: number[] = [];
  for (let step = 0; step < WALK.steps; step++) {
    here = simulation.walker().position;
    const before = walls.asked();
    simulation.step({ forward: step < WALK.rests ? 0 : 1, turn: 0 }, WALK.tick);
    asked.push(walls.asked() - before);
    await settled();
  }
  assert.ok(Math.max(...asked) > 0, 'nobody touched a stone');
  assert.ok(Math.max(...asked) < MOST_ASKED, `one step looks at ${Math.max(...asked)} triangles`);
}

test('a step beside the parapet of the stone bridge asks few triangles', () => assertLightSteps(0));

test('a step beside the wall of the fortress asks few triangles', () => assertLightSteps(1));
