/** @central How he goes down a hill. On every steepness of HILLS he keeps the trunk over the feet and never arches back, turns his side to a steep hill while he still goes where he is sent, looks down by no more than a neck can, and never jolts from one frame to the next. Where the hill is steep enough to reach, the uphill hand lies on it; where it is not, both arms open. Stairs are not a hill: he takes them facing them. Add a hill to HILLS and all of it holds there too. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type BodyPose, SIDES, type Side } from '../src/engine/body/anatomy.ts';
import { frameOf } from '../src/engine/body/frames.ts';
import { cross, distanceBetween, dot, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { createBracing } from '../src/engine/physics/bracing.ts';
import { createBrushing } from '../src/engine/physics/brushing.ts';
import { CAREFUL_DESCENT, createDescending, type Descending, steepnessAhead } from '../src/engine/physics/descending.ts';
import { createFending } from '../src/engine/physics/fending.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { createTouching } from '../src/engine/physics/touching.ts';
import { EAST, type Local, ORIGIN, shapedTerrain } from './support/terrains.ts';

type Shape = (at: Local) => number;

const TICK = 1 / 60;
const TICKS = 360;
const SETTLED = 150;
const DEGREE = Math.PI / 180;
const MOST = { archedBack: 6, leaningOver: 25, neckBends: 60, jolt: 7, strays: 0.15 } as const;
const ARMS_OPEN = 1.15;

const falling = (degrees: number): Shape => ({ east }) => -east * Math.tan(degrees * DEGREE);
const stairs = (run: number, rise: number): Shape => ({ east }) => -Math.floor(east / run + 0.37) * rise;

interface Hill {
  readonly shape: Shape;
  readonly turned: readonly [least: number, most: number];
  readonly holdsOn: readonly Side[];
}

const HILLS: Readonly<Record<string, Hill>> = {
  'a hill of 15 degrees': { shape: falling(15), turned: [0, 20], holdsOn: [] },
  'a hill of 25 degrees': { shape: falling(25), turned: [0, 25], holdsOn: [] },
  'a hill of 35 degrees': { shape: falling(35), turned: [8, 45], holdsOn: [] },
  'a hill of 45 degrees': { shape: falling(45), turned: [40, 75], holdsOn: ['R'] },
  'a hill of 50 degrees': { shape: falling(50), turned: [45, 75], holdsOn: ['R'] },
  'a hill of 55 degrees': { shape: falling(55), turned: [45, 75], holdsOn: ['R'] },
  'a hill of 60 degrees': { shape: falling(60), turned: [45, 75], holdsOn: ['R'] },
  'uneven steep ground': { shape: ({ east, north }) => -east * 0.8 + 0.12 * Math.sin(east * 2.3) + 0.05 * Math.sin(east * 7 + north * 3), turned: [10, 75], holdsOn: [] },
  'a steep hill beside a wall to the left': { shape: ({ east, north }) => -east + (north < -0.45 ? 4 : 0), turned: [40, 75], holdsOn: ['L', 'R'] },
};

interface Frame {
  readonly pose: BodyPose;
  readonly forward: Vec3;
  readonly up: Vec3;
  readonly held: Readonly<Record<Side, boolean>>;
}

interface Walk {
  readonly frames: readonly Frame[];
  readonly strays: number;
}

function descend(shape: Shape, forward: number, descending: Descending = createDescending()): Walk {
  const bracing = createBracing();
  const touching = createTouching([createFending(), bracing, createBrushing()]);
  const body = createSimulation(shapedTerrain(shape), ORIGIN, EAST, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, bracing, touching, undefined, undefined, undefined, descending);
  const frames = Array.from({ length: TICKS }, (): Frame => {
    body.step({ forward, turn: 0 }, TICK);
    const { position, forward: ahead } = body.walker();
    const holds = (side: Side): boolean => (touching.held(`hand${side}`)?.share ?? 0) >= 1;
    return { pose: body.body(), forward: ahead, up: normalize(position), held: { L: holds('L'), R: holds('R') } };
  });
  const across = cross(normalize(ORIGIN), EAST);
  return { frames, strays: Math.abs(dot(sub(normalize(body.walker().position), normalize(ORIGIN)), across)) * 420 };
}

const angle = (one: Vec3, other: Vec3): number => Math.acos(Math.max(-1, Math.min(1, dot(one, other)))) / DEGREE;
const along = (from: Vec3, to: Vec3): Vec3 => normalize(sub(to, from));
const trunkAhead = ({ pose, forward }: Frame): number => Math.asin(dot(along(pose.pelvis, pose.neck), forward)) / DEGREE;
const trunkOff = ({ pose, up }: Frame): number => angle(along(pose.pelvis, pose.neck), up);
const neckBend = ({ pose }: Frame): number => angle(along(pose.neck, pose.head), along(pose.chest, pose.neck));
const hipsTurned = ({ pose, forward }: Frame): number => angle(frameOf(pose, 'pelvis').forward, forward);
const jolts = (frames: readonly Frame[]): readonly number[] =>
  frames.slice(1).map(({ pose }, index) => angle(along(pose.chest, pose.neck), along(frames[index]!.pose.chest, frames[index]!.pose.neck)));
const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const handsApart = ({ pose }: Frame): number => distanceBetween(pose.handL, pose.handR);

Object.entries(HILLS).forEach(([name, { shape, turned: [least, most], holdsOn }]) => {
  test(`he goes down ${name} like a careful person`, () => {
    const { frames, strays } = descend(shape, 1);
    const settled = frames.slice(SETTLED);
    const turned = mean(settled.map(hipsTurned));
    assert.ok(Math.max(...jolts(frames)) < MOST.jolt, `he jolted by ${Math.max(...jolts(frames)).toFixed(1)} degrees in a frame`);
    assert.ok(turned >= least && turned <= most, `his hips turned ${turned.toFixed(0)} degrees`);
    assert.ok(mean(settled.map(trunkAhead)) > -MOST.archedBack - (holdsOn.length ? MOST.leaningOver / 2 : 0), `the trunk leaned back ${mean(settled.map(trunkAhead)).toFixed(0)} degrees`);
    assert.ok(Math.max(...settled.map(trunkOff)) < MOST.leaningOver + (holdsOn.length ? 10 : 0), `the trunk leaned ${Math.max(...settled.map(trunkOff)).toFixed(0)} degrees off upright`);
    assert.ok(Math.max(...settled.map(neckBend)) < MOST.neckBends, `the neck bent ${Math.max(...settled.map(neckBend)).toFixed(0)} degrees`);
    assert.ok(strays < MOST.strays, `he strayed ${strays.toFixed(2)} m aside`);
    SIDES.forEach((side) => assert.equal(settled.filter(({ held }) => held[side]).length > settled.length * 0.7, holdsOn.includes(side), `hand ${side}`));
  });

  test(`standing on ${name} he settles and stays still`, () => {
    const last = descend(shape, 0).frames.slice(-30);
    assert.ok(Math.max(...jolts(last)) < 0.6);
  });
});

test('standing on a steep hill he steps round until his side is to it', () => {
  const { frames } = descend(falling(48), 0);
  assert.ok(hipsTurned(frames.at(-1)!) > 45, `his hips turned ${hipsTurned(frames.at(-1)!).toFixed(0)} degrees`);
});

test('with nothing to hold, both arms open wider the steeper it falls', () => {
  const [level, steep] = [0, 40].map((degrees) => mean(descend(falling(degrees), 1).frames.slice(SETTLED).map(handsApart))) as [number, number];
  assert.ok(steep > ARMS_OPEN && steep > level * 1.5, `${level.toFixed(2)} m apart on level ground, ${steep.toFixed(2)} m on the hill`);
});

test('the side that leads is chosen once and kept', () => {
  const sides = descend(falling(48), 1).frames.slice(SETTLED).map(({ pose, forward, up }) => Math.sign(dot(cross(up, forward), frameOf(pose, 'pelvis').forward)));
  assert.equal(new Set(sides).size, 1);
});

test('stairs are taken facing them, however steep', () => {
  [[0.38, 0.12], [0.34, 0.16], [0.26, 0.2], [0.3, 0.24]].forEach(([run, rise]) => {
    const settled = descend(stairs(run!, rise!), 1).frames.slice(SETTLED);
    const turned = mean(settled.map(hipsTurned));
    assert.ok(turned < 35, `he turned ${turned.toFixed(0)} degrees on stairs of ${rise} m`);
  });
});

test('only ground that falls evenly counts as a hill', () => {
  const walker = { position: ORIGIN.map((each) => each * 420) as unknown as Vec3, forward: EAST };
  const steepness = (shape: Shape): number => steepnessAhead(walker, shapedTerrain(shape)) / DEGREE;
  [20, 40, 55].forEach((degrees) => assert.ok(Math.abs(steepness(falling(degrees)) - degrees) < 1, `${degrees} degrees`));
  assert.ok(steepness(({ east }) => (east > 0.6 ? -3 : 0)) < 5, 'a ledge');
  assert.ok(steepness(stairs(0.3, 0.2)) < 12, 'a stair');
  assert.equal(steepness(({ east }) => east), 0, 'going up');
});

test('any other body or taste goes down by its own measures', () => {
  const bolder = createDescending({ ...CAREFUL_DESCENT, turns: { ...CAREFUL_DESCENT.turns, most: 0 } });
  const turned = mean(descend(falling(48), 1, bolder).frames.slice(SETTLED).map(hipsTurned));
  assert.ok(turned < 25, `it turned ${turned.toFixed(0)} degrees`);
});
