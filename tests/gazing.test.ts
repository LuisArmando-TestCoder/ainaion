import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLookingRound, LOOKING_ROUND } from '../src/app/looking-round.ts';
import { SIDES, type BodyPose } from '../src/engine/body/anatomy.ts';
import { frameOf } from '../src/engine/body/frames.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { distanceBetween, normalize, rotateAround, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { GAZE, LOOKING_AHEAD, sharedAmongJoints, stepGaze } from '../src/engine/physics/gazing.ts';
import { createSimulation, type Ground } from '../src/engine/physics/index.ts';
import { signedAngle } from '../src/engine/physics/turning.ts';

const STEP = 1 / 60;
const DEGREE = Math.PI / 180;
const FLAT: Ground = { under: () => ({ radius: 420 }) };
const TOP: Vec3 = [0, 0, 1];
const EAST: Vec3 = [1, 0, 0];
const SWAYS = 6 * DEGREE;
const SETTLES = 2 * DEGREE;

interface Looked {
  readonly body: BodyPose;
  readonly before: BodyPose;
  readonly planted: readonly string[];
  readonly neck: number;
  readonly spine: number;
  readonly hips: number;
  readonly gaze: number;
  readonly legs: Readonly<Record<'L' | 'R', number>>;
}

const flat = (v: Vec3, up: Vec3): Vec3 => normalize(tangentPart(v, up));

function watched(pace: number, seconds: number, aroundAt: (t: number) => number | null): readonly Looked[] {
  const simulation = createSimulation(FLAT, TOP, EAST);
  simulation.teleport(TOP, EAST);
  for (let t = 0; t < 2; t += STEP) simulation.step({ forward: pace, turn: 0 }, STEP);
  return Array.from({ length: Math.round(seconds / STEP) }, (_, tick) => {
    const before = simulation.body();
    const { forward, position } = simulation.walker();
    const around = aroundAt(tick * STEP);
    simulation.looksToward(around === null ? null : rotateAround(forward, normalize(position), around));
    simulation.step({ forward: pace, turn: 0 }, STEP);
    const [body, walker] = [simulation.body(), simulation.walker()];
    const up = normalize(walker.position);
    const [pelvis, chest] = [flat(frameOf(body, 'pelvis').forward, up), flat(frameOf(body, 'chest').forward, up)];
    const neck = simulation.headTurn();
    const hips = signedAngle(walker.forward, pelvis, up);
    const spine = signedAngle(pelvis, chest, up);
    const legs = Object.fromEntries(SIDES.map((side) => [side, signedAngle(flat(sub(body[`toe${side}`], body[`ankle${side}`]), up), pelvis, up)])) as Looked['legs'];
    return { body, before, planted: simulation.plantedFeet(), neck, spine, hips, gaze: hips + spine + neck, legs };
  });
}

const most = (looked: readonly Looked[], of: (each: Looked) => number): number => Math.max(...looked.map((each) => Math.abs(of(each))));
const inDegrees = (angle: number): string => `${(angle / DEGREE).toFixed(1)} degrees`;

test('each joint joins only when the one above it nears its limit, and none is asked for more than it has', () => {
  for (const walking of [0, 1]) {
    let last = sharedAmongJoints(0, walking);
    for (let around = 0; around <= Math.PI; around += DEGREE) {
      const now = sharedAmongJoints(around, walking);
      const other = sharedAmongJoints(-around, walking);
      const hips = walking ? GAZE.hipsWhileWalking : GAZE.reaches.pelvis;
      assert.ok(now.head <= GAZE.reaches.head && now.chest <= GAZE.reaches.chest && now.pelvis <= hips);
      assert.ok(now.head >= last.head - 1e-9 && now.chest >= last.chest - 1e-9 && now.pelvis >= last.pelvis - 1e-9);
      assert.ok(Math.abs(now.head + other.head) + Math.abs(now.chest + other.chest) + Math.abs(now.pelvis + other.pelvis) < 1e-9);
      if (now.head < GAZE.reaches.head - GAZE.joinsBefore) assert.ok(now.chest < 1e-9, `the chest turned with the head only ${inDegrees(now.head)} round`);
      if (now.chest < GAZE.reaches.chest - GAZE.joinsBefore) assert.ok(now.pelvis < 1e-9, `the hips turned with the chest only ${inDegrees(now.chest)} round`);
      last = now;
    }
    assert.ok(Math.abs(last.head - GAZE.reaches.head) + Math.abs(last.chest - GAZE.reaches.chest) < 1e-9);
  }
});

test('a look a little either side of straight back stays over the same shoulder', () => {
  let gaze = LOOKING_AHEAD;
  for (let t = 0; t < 2; t += STEP) gaze = stepGaze(gaze, 170 * DEGREE, STEP);
  for (let t = 0; t < 4; t += STEP) {
    gaze = stepGaze(gaze, (180 + 12 * Math.sin(5 * t)) * DEGREE - 2 * Math.PI * Number(Math.sin(5 * t) > 0), STEP);
    assert.ok(gaze.around > 150 * DEGREE, `the look swung round to ${inDegrees(gaze.around)}`);
  }
});

for (const way of [1, -1]) {
  const side = way > 0 ? 'one' : 'the other';
  test(`standing, he looks back over ${side} shoulder with head, chest and hips, over feet that stay where they are`, () => {
    const looked = watched(0, 4, (t) => (t < 3 ? way * 175 * DEGREE : null));
    const back = looked[Math.round(2.9 / STEP)]!;
    assert.ok(way * back.gaze > 128 * DEGREE, `he turned only ${inDegrees(way * back.gaze)}`);
    assert.ok(way * back.neck > 60 * DEGREE && way * back.spine > 22 * DEGREE && way * back.hips > 22 * DEGREE, `neck ${inDegrees(back.neck)}, spine ${inDegrees(back.spine)}, hips ${inDegrees(back.hips)}`);
    assert.ok(looked.every(({ planted }) => planted.length === 2), 'a foot was lifted');
    const slid = Math.max(...SIDES.map((foot) => distanceBetween(looked[0]!.body[`toe${foot}`], back.body[`toe${foot}`])));
    assert.ok(slid < 0.005, `a foot slid ${(slid * 1000).toFixed(1)} mm`);
    assert.ok(Math.abs(looked.at(-1)!.gaze) < 20 * DEGREE, 'he did not look ahead again');
  });
}

for (const [name, pace] of [['standing', 0], ['walking', 1], ['running', 3.3]] as const) {
  test(`${name}, no joint passes its limit or jumps while he looks all the way round and back`, () => {
    const looked = watched(pace, 9, (t) => (t < 7 ? Math.sin(t * 1.4) * 1.05 * Math.PI : null));
    const [neck, spine, hips] = [most(looked, (each) => each.neck), most(looked, (each) => each.spine), most(looked.filter(({ planted }) => planted.length === 2), (each) => Math.max(...Object.values(each.legs)))];
    assert.ok(neck <= GAZE.reaches.head + 1e-9, `the neck turned ${inDegrees(neck)}`);
    assert.ok(spine <= (pace === 0 ? GAZE.reaches.chest + SWAYS : GAZE.spineWithItsSwing + SETTLES), `the spine turned ${inDegrees(spine)}`);
    if (pace === 0) assert.ok(hips <= GAZE.reaches.pelvis + 12 * DEGREE + SWAYS, `a hip turned ${inDegrees(hips)}`);
    const excess = Math.max(...looked.map(({ body }) => worstExcess(body).degrees));
    assert.ok(excess < 15, `a joint is ${excess.toFixed(1)} degrees past its limit`);
    const quickest = Math.max(...looked.map(({ body, before }) => Math.max(...(['shoulderL', 'shoulderR', 'hipL', 'hipR', 'kneeL', 'kneeR'] as const).map((joint) => distanceBetween(sub(body[joint], body.pelvis), sub(before[joint], before.pelvis))))));
    assert.ok(quickest < 0.16, `a joint leapt ${(quickest * 100).toFixed(1)} cm`);
    assert.ok(most(looked, (each) => each.gaze) > (pace === 0 ? 128 : 100) * DEGREE);
  });
}

test('seen from outside he looks round only once the view is turned by hand, and looks ahead again when he sets off', () => {
  const still = { ahead: 0, aside: 0 };
  const look = createLookingRound();
  const outside = { isFirstPerson: false };
  assert.equal(look.step({ turned: 0, isLooking: false, move: still, ...outside }, STEP), false);
  assert.equal(look.step({ turned: 0.4, isLooking: true, move: still, ...outside }, STEP), true);
  assert.equal(look.step({ turned: 0, isLooking: false, move: still, ...outside }, 60), true);
  assert.equal(look.step({ turned: 0, isLooking: false, move: { ahead: 1, aside: 0 }, ...outside }, STEP), false);
  assert.equal(look.step({ turned: -0.4, isLooking: true, move: { ahead: 1, aside: 0 }, ...outside }, STEP), true);
  assert.equal(look.step({ turned: 0, isLooking: false, move: { ahead: 1, aside: 0 }, ...outside }, LOOKING_ROUND.walksOnFor + STEP), false);
  assert.equal(look.step({ turned: 0, isLooking: false, move: still, isFirstPerson: true }, STEP), true);
});
