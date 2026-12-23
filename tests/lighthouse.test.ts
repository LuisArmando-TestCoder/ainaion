import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { STEP_UP } from '../src/engine/physics/walker.ts';
import { LIGHTHOUSE, lighthouseBlocks, lighthouseLantern, lighthouseNear, lighthouseWallHeight } from '../src/engine/world/lighthouse.ts';
import { meadowHomeNear, pastureOf } from '../src/engine/world/home.ts';
import { ringAround } from '../src/engine/world/places.ts';
import { buildPlanet, surfaceRadius } from '../src/engine/world/planet.ts';
import { fromRuinFrame, ruinTopUnder, stoneAt, type Ruin } from '../src/engine/world/ruins.ts';
import { startDirection } from '../src/engine/physics/simulation.ts';
import { sunDirection } from '../src/engine/world/sky.ts';
import { PLANET, TERRAIN, WORLD_SEED } from '../src/engine/world/terrain-params.ts';

const R = PLANET.radius;
const FLAT: Ruin = { origin: [0, R, 0], right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, 1], blocks: lighthouseBlocks(), look: 'banded' };
const floorAt = (x: number, z: number): number => {
  const direction = normalize(fromRuinFrame(FLAT, [x, 0, z]));
  const flatGround = R / direction[1];
  return ruinTopUnder(FLAT, direction, flatGround) * direction[1] - R;
};
const stairRadius = LIGHTHOUSE.outerRadius - LIGHTHOUSE.wallThickness - LIGHTHOUSE.stairWidth / 2;
const onStair = (turn: number): readonly [number, number] => [Math.sin(turn) * stairRadius, Math.cos(turn) * stairRadius];
const CLOSE = 0.02;

test('the doorway is open at walking height and closed by a lintel above', () => {
  const inWall = LIGHTHOUSE.outerRadius - LIGHTHOUSE.wallThickness / 2;
  assert.ok(!stoneAt(FLAT.blocks, [0.1, 1, inWall]), 'the doorway is blocked');
  assert.ok(stoneAt(FLAT.blocks, [0.1, LIGHTHOUSE.doorHeight + 0.5, inWall]), 'no lintel over the door');
  assert.ok(stoneAt(FLAT.blocks, [inWall, 1, 0.1]), 'the wall is missing away from the door');
  assert.ok(Math.abs(floorAt(0.1, inWall)) < CLOSE, 'the floor under the lintel is the ground');
});

test('from the door the floor is level into the shaft', () => {
  for (let z = LIGHTHOUSE.outerRadius + 1; z > LIGHTHOUSE.columnRadius + 0.6; z -= 0.25) assert.ok(Math.abs(floorAt(0.1, z)) < CLOSE, `a step at ${z} m from the centre`);
});

test('the stair climbs one turn from the floor to the gallery in steps the being can take', () => {
  let before = floorAt(...onStair(0));
  assert.ok(Math.abs(before) < CLOSE, 'the stair does not start at the floor');
  for (let turn = 0; turn < Math.PI * 2 - 0.2; turn += 0.01) {
    const here = floorAt(...onStair(turn));
    assert.ok(here - before <= STEP_UP + CLOSE, `a step of ${(here - before).toFixed(2)} m at ${turn.toFixed(2)} rad`);
    assert.ok(here >= before - CLOSE, `the stair drops at ${turn.toFixed(2)} rad`);
    before = here;
  }
  assert.ok(lighthouseWallHeight() - before <= STEP_UP + CLOSE, `the last tread is ${(lighthouseWallHeight() - before).toFixed(2)} m below the gallery`);
});

test('the top of the wall is a gallery, and the lantern stands above it on the middle column', () => {
  const inWall = LIGHTHOUSE.outerRadius - LIGHTHOUSE.wallThickness / 2;
  assert.ok(Math.abs(floorAt(inWall, 0.1) - lighthouseWallHeight()) < CLOSE);
  const lantern = lighthouseLantern();
  assert.ok(lantern.from > lighthouseWallHeight());
  assert.ok(stoneAt(FLAT.blocks, [0.1, (lantern.from + lantern.to) / 2, 0.1]));
  assert.ok(stoneAt(FLAT.blocks, [0.1, lighthouseWallHeight() / 2, 0.1]), 'nothing carries the lantern');
});

test('in the real world the lighthouse stands on level shore and its door faces home', () => {
  const planet = buildPlanet(WORLD_SEED);
  const home = meadowHomeNear(startDirection(sunDirection(0)), pastureOf(planet));
  const radiusUnder = (direction: Vec3): number => surfaceRadius(planet, direction);
  const lighthouse = lighthouseNear(home, radiusUnder)!;
  assert.ok(lighthouse, 'no shore was found for the lighthouse');
  const aboveSea = Math.hypot(...lighthouse.origin) - (R + TERRAIN.seaLevel);
  assert.ok(aboveSea >= LIGHTHOUSE.shoreAbove && aboveSea <= LIGHTHOUSE.shoreBelow, `${aboveSea.toFixed(2)} m above the sea`);
  const toHome = scale(home, R).map((value, axis) => value - lighthouse.origin[axis]!);
  assert.ok(toHome[0]! * lighthouse.forward[0] + toHome[1]! * lighthouse.forward[1] + toHome[2]! * lighthouse.forward[2] > 0, 'the door faces away from home');
  assert.ok(ringAround(normalize(lighthouse.origin), LIGHTHOUSE.seaWithinMetres, 12).some((around) => radiusUnder(around) < R + TERRAIN.seaLevel), 'the sea is not beside it');
});
