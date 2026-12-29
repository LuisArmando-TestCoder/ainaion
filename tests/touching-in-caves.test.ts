/** @central Hands on the real walls of the caves, which slant, bulge and hang over. He walks from the middle of the way into the wall at both sides: a hand meets it, no arm trembles, and once he has come to rest a hand either lies at the stone or has come home. Add a place to PLACES when a wall somewhere is met badly. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SIDES, type Side } from '../src/engine/body/anatomy.ts';
import { add, hurried, normalize, rotateAround, scale, tangentPart } from '../src/engine/math/index.ts';
import { createBrushing } from '../src/engine/physics/brushing.ts';
import { createFending } from '../src/engine/physics/fending.ts';
import { createCaverns, createSimulation, type Ground, PACES } from '../src/engine/physics/index.ts';
import { createTouching } from '../src/engine/physics/touching.ts';
import { caveFloorAt, caveSiteNear, caveSpace, FIRST_HOME, layCaveFloorPatiently, planCave, planGallery, PLANET, shapeCave, wayPoints } from '../src/engine/world/index.ts';
import { type ArmFrame, armTurnsBetween, type Shown, tremblingArms } from './support/arm-turns.ts';

const TICK = 1 / 60;
const TICKS = 420;
const AT_REST_FOR = 60;
const VEERS = 0.7;
const MOST_MISSED = 0.05;
const PLACES = [0.4, 0.55, 0.78, 0.95] as const;

const plan = planCave();
const shape = shapeCave(plan);
const floor = hurried(layCaveFloorPatiently(shape));
const space = caveSpace(caveSiteNear(FIRST_HOME, { radiusAt: () => PLANET.radius, sea: 0, mountains: [], rockAt: () => 0, isFree: () => true }), shape.bounds);
const land: Ground = { under: () => ({ radius: PLANET.radius }), sea: 0 };
const caverns = createCaverns(space, shape, planGallery());
caverns.open(floor);
const way = wayPoints(plan);

function walkedIntoTheWall(place: number, veers: number) {
  const from = Math.round(place * (way.length - 2));
  const [[x, y, z], next] = [way[from]!, way[from + 1]!];
  const start = space.worldOf([x, caveFloorAt(floor, x, z) ?? y, z]);
  const along = normalize(tangentPart(add(scale(space.across, next[0] - x), scale(space.inward, next[2] - z)), normalize(start)));
  const touching = createTouching([createFending(), createBrushing()]);
  const simulation = createSimulation(land, start, rotateAround(along, normalize(start), veers), undefined, undefined, undefined, undefined, caverns, undefined, undefined, undefined, undefined, undefined, undefined, touching);
  let before: Shown = { body: simulation.body(), hands: simulation.hands() };
  let restedFor = 0;
  const missed: number[] = [];
  const frames = Array.from({ length: TICKS }, (): ArmFrame => {
    simulation.step({ forward: PACES.walk, turn: 0 }, TICK);
    const now = { body: simulation.body(), hands: simulation.hands() };
    const turns = armTurnsBetween(before, now, TICK);
    before = now;
    const held: Readonly<Record<Side, ReturnType<typeof touching.held>>> = { L: touching.held('handL'), R: touching.held('handR') };
    restedFor = simulation.walker().blocked ? restedFor + 1 : 0;
    if (restedFor > AT_REST_FOR) missed.push(...SIDES.flatMap((side) => (held[side]?.press ? [held[side].miss] : [])));
    return { turns, isTouching: (side) => held[side] !== null };
  });
  return { frames, missed };
}

for (const place of PLACES) {
  test(`into the walls of the cave ${place} along the way: no arm trembles, and what rests lies at the stone`, () => {
    const walks = [-VEERS, VEERS].map((veers) => walkedIntoTheWall(place, veers));
    assert.ok(walks.some(({ frames }) => frames.some(({ isTouching }) => SIDES.some(isTouching))), 'no hand ever went out');
    walks.forEach(({ frames, missed }) => {
      assert.deepEqual(tremblingArms(frames), []);
      const worst = Math.max(0, ...missed);
      assert.ok(worst < MOST_MISSED, `a resting hand hung ${(worst * 100).toFixed(1)} cm from the stone`);
    });
  });
}
