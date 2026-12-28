/** @central The great cave holds together: its vine is gentle enough to walk down and its passage stays open to the old caves, and no air is heard to move in it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { greatAir } from '../src/engine/world/roots/great-cave.ts';
import { normalize, length, type Vec3 } from '../src/engine/math/index.ts';
import { createWindField } from '../src/engine/physics/index.ts';
import { windVoice } from '../src/app/audio/wind-voice.ts';
import { createShelter, greatCaveShelter, greatFloor, passageAt, planRoots, rootsShelter, rootSpace, type Spot } from '../src/engine/world/index.ts';
import { RIFT_OF_THE_WORLD } from './support/voluna-of-the-world.ts';

const STEEPEST_WALK = Math.tan(Math.PI / 4);
const HEAD = 1.8;
const STRIDES = 6;
const { descent, pass } = planRoots();

test('the vine swirls down into the cave gently enough to walk, whatever its steps', () => {
  const climbs = descent.points.slice(STRIDES).flatMap(({ at }, index) => {
    const before = descent.points[index]!.at;
    const metres = Math.hypot(at[0] - before[0], at[2] - before[2]);
    return metres > 0 ? [Math.abs(at[1] - before[1]) / metres] : [];
  });
  assert.ok(Math.max(...climbs) < STEEPEST_WALK * 0.75, `it climbs ${Math.max(...climbs).toFixed(2)} m a metre`);
});

test('from the foot of the vine to the old caves the floor is gentle and there is air over the head', () => {
  for (let z = descent.points.at(-1)!.at[2]; z < pass[2] - 2; z += 1) {
    const { x } = passageAt(z);
    const floor = greatFloor(x, z);
    assert.ok(greatAir(x, floor + HEAD, z) > 0, `shut at ${z.toFixed(0)}`);
    assert.ok(Math.abs(greatFloor(passageAt(z + 1).x, z + 1) - floor) < STEEPEST_WALK, `a step at ${z.toFixed(0)}`);
  }
});

test('no wind is heard in the great cave even in a gale, it fades on the way down, and the rift keeps its own', () => {
  const room = rootSpace({ foot: RIFT_OF_THE_WORLD.up, inward: RIFT_OF_THE_WORLD.inward });
  const shelter = createShelter(() => [rootsShelter(room), greatCaveShelter(room)], () => 0);
  const hissAt = (spot: Spot): number => {
    const at: Vec3 = room.worldOf(spot);
    const field = createWindField(() => length(at), normalize(at), 7, undefined, shelter);
    field.blowHard(true);
    for (let elapsed = 0; elapsed < 8; elapsed += 1 / 30) field.step({ position: at, velocity: [0, 0, 0] }, 1 / 30);
    return Math.max(windVoice(length(field.over(at)), 'rock').hissLevel, windVoice(length(field.at(at)), 'rock').rumbleLevel);
  };
  const inRift = hissAt([0, -140, 60]);
  assert.ok(inRift > 0.05, `${inRift} in the rift`);
  for (const z of [84, 118, 208, 290, 330]) {
    const inCave = hissAt([passageAt(z).x, greatFloor(passageAt(z).x, z) + HEAD, z]);
    assert.ok(inCave < inRift / 100, `${inCave} at ${z}`);
  }
  const onTheWay = hissAt([0, -178, 118]);
  assert.ok(onTheWay < inRift && onTheWay > inRift / 100, `${onTheWay} on the way down`);
});
