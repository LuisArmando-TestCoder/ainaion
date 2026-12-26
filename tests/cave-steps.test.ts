/** @central Walking the caves never makes the body flicker: along the way, down their slopes, at the shores of their pools and into their rock, his hips never sink or rise for a single frame, no part of him leaps, and against the rock he stands still. The camera's line of sight ends at the rock and not a stride before it. Add a stretch to STRETCHES when a new place misbehaves. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JOINTS, type BodyPose, type Joint } from '../src/engine/body/anatomy.ts';
import { add, dot, hurried, length, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { createCaverns, createSimulation, type Ground, headingToward, PACES, type WalkerState } from '../src/engine/physics/index.ts';
import { caveFloorAt, caveSiteNear, caveSpace, chamberNamed, FIRST_HOME, layCaveFloorPatiently, planCave, planGallery, PLANET, shapeCave, shareInAir, type Spot, wayPoints } from '../src/engine/world/index.ts';

const TICK = 1 / 60;
const SECONDS = 6;
const SETTLED_AFTER = 30;
const STANDS_AFTER = 30;
const TURNS_BY = { gain: 8, most: 3 } as const;
const MOST = { hop: 0.08, leap: 0.45, tremble: 0.03 } as const;

const plan = planCave();
const shape = shapeCave(plan);
const floor = hurried(layCaveFloorPatiently(shape));
const site = caveSiteNear(FIRST_HOME, { radiusAt: () => PLANET.radius, sea: 0, mountains: [], rockAt: () => 0, isFree: () => true });
const space = caveSpace(site, shape.bounds);
const land: Ground = { under: () => ({ radius: PLANET.radius }), sea: 0 };
const caverns = createCaverns(space, shape, planGallery());
caverns.open(floor);
const way = wayPoints(plan).filter(([, , z]) => z > 2 && z < plan.gallery[2] - 2);

interface Stretch {
  readonly from: number;
  readonly pace: number;
  readonly towardRock?: number;
}

const dome = plan.places.find(({ chamber }) => chamber === chamberNamed('dripping'))!;
const fromDome = ([x, , z]: Spot): number => Math.hypot(x - dome.at[0], z - dome.at[2]) - dome.radius;
const intoDome = way.findIndex((at) => fromDome(at) < 5);
const outOfDome = way.findLastIndex((at) => fromDome(at) < -4);

const STRETCHES: Readonly<Record<string, Stretch>> = {
  'the slope where his hips used to sink': { from: 40 / 150, pace: PACES.walk },
  'the shore of a pool': { from: 136 / 150, pace: PACES.walk },
  'the first tunnel': { from: 0, pace: PACES.walk },
  'the path through the stalactites': { from: 0.31, pace: PACES.jog },
  'the hallway of the giant': { from: 0.6, pace: PACES.sprint },
  'the flooded dome': { from: 0.79, pace: PACES.jog },
  'over the step down into the water, walking': { from: intoDome / (way.length - 3), pace: PACES.walk },
  'over the step down into the water, sprinting': { from: intoDome / (way.length - 3), pace: PACES.sprint },
  'over the step up out of the water, walking': { from: outOfDome / (way.length - 3), pace: PACES.walk },
  'over the step up out of the water, sprinting': { from: outOfDome / (way.length - 3), pace: PACES.sprint },
  'the way around the book': { from: 0.94, pace: PACES.jog },
  'the middle of the way, jogging': { from: 0.5, pace: PACES.jog },
  'rock beside a ledge': { from: 0.07, pace: PACES.walk, towardRock: 1 },
  'rock with a step at its foot': { from: 95 / 150, pace: PACES.jog, towardRock: 95 * 2.399 },
  'the wall of the hallway, over the cushions': { from: 0.66, pace: PACES.sprint, towardRock: 4.1 },
};

interface Frame {
  readonly body: BodyPose;
  readonly walker: WalkerState;
}

function filmed({ from, pace, towardRock }: Stretch): readonly Frame[] {
  let next = Math.floor(from * (way.length - 3));
  const [x, y, z] = way[next]!;
  const start = space.worldOf([x, caveFloorAt(floor, x, z) ?? y, z]);
  const toward = (at: Vec3, across: number, inward: number): Vec3 => normalize(tangentPart(add(scale(space.across, across), scale(space.inward, inward)), normalize(at)));
  const wantedAt = (at: Vec3): Vec3 => {
    if (towardRock !== undefined) return toward(at, Math.sin(towardRock), Math.cos(towardRock));
    const [hereX, , hereZ] = space.localOf(at);
    while (next < way.length - 1 && Math.hypot(way[next]![0] - hereX, way[next]![2] - hereZ) < 1) next += 1;
    return toward(at, way[next]![0] - hereX, way[next]![2] - hereZ);
  };
  const simulation = createSimulation(land, start, wantedAt(start), undefined, undefined, undefined, undefined, caverns);
  return Array.from({ length: SECONDS / TICK }, () => {
    const walker = simulation.walker();
    const turn = Math.max(-TURNS_BY.most, Math.min(TURNS_BY.most, headingToward(walker, wantedAt(walker.position)) * TURNS_BY.gain));
    simulation.step({ forward: pace, turn }, TICK);
    return { body: simulation.body(), walker: simulation.walker() };
  });
}

const moved = (before: Frame, after: Frame, joint: Joint): Vec3 => sub(after.body[joint], before.body[joint]);
const leaptBy = (before: Frame, after: Frame, joint: Joint): number => {
  const inTheWorld = moved(before, after, joint);
  return Math.min(length(inTheWorld), length(sub(inTheWorld, sub(after.walker.position, before.walker.position))));
};

for (const [place, stretch] of Object.entries(STRETCHES)) {
  test(`${place}: his body never sinks, leaps or trembles between frames`, () => {
    const frames = filmed(stretch);
    assert.equal(frames.some(({ walker }) => walker.blocked), stretch.towardRock !== undefined, 'he met rock where none was meant, or none where it was');
    let stopped = 0;
    frames.slice(SETTLED_AFTER).forEach((third, index) => {
      const [first, second] = [frames[index + SETTLED_AFTER - 2]!, frames[index + SETTLED_AFTER - 1]!];
      stopped = third.walker.blocked ? stopped + 1 : 0;
      const up = normalize(third.walker.position);
      const hop = Math.abs(dot(sub(moved(second, third, 'pelvis'), moved(first, second, 'pelvis')), up));
      assert.ok(hop < MOST.hop, `his hips jerked ${(hop * 100).toFixed(0)} cm in frame ${index + SETTLED_AFTER}`);
      for (const joint of JOINTS) {
        const leap = leaptBy(second, third, joint);
        assert.ok(leap < MOST.leap, `the ${joint} leapt ${(leap * 100).toFixed(0)} cm in frame ${index + SETTLED_AFTER}`);
        const [there, back] = [moved(first, second, joint), moved(second, third, joint)];
        const isTrembling = stopped > STANDS_AFTER && dot(there, back) < 0 && Math.min(length(there), length(back)) > MOST.tremble;
        assert.ok(!isTrembling, `the ${joint} trembles in frame ${index + SETTLED_AFTER}`);
      }
    });
  });
}

test('a line of sight ends at the rock, wherever between two looks the rock begins', () => {
  for (let wall = 0.4; wall < 6.8; wall += 0.13) {
    const metres = 7 * shareInAir((x) => x < wall, [0, 0, 0], [7, 0, 0]);
    assert.ok(metres <= wall && wall - metres < 0.02, `rock at ${wall.toFixed(2)} m, seen at ${metres.toFixed(2)} m`);
  }
});
