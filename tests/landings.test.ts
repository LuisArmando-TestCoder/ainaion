/** @central Every way of coming down from a height, checked on the real simulated body. `felled` drops the being onto a slope with any speed and returns each step; add a landing to LANDINGS and a fall that asks for it to FALLS, and all the tests below cover it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { targetPose } from '../src/engine/anim/gait.ts';
import { RELAXED } from '../src/engine/anim/joint-springs.ts';
import { alighted, giveOn, LANDING_KINDS, shapeOf, type AlightMotion, type LandingKind } from '../src/engine/anim/landings.ts';
import { CONTACT_RADIUS, JOINTS, LIMB, SIDES, type BodyPose, type Joint, type Side } from '../src/engine/body/anatomy.ts';
import { JOINT_LIMITS, limitExcess } from '../src/engine/body/joint-limits.ts';
import { massCentre } from '../src/engine/body/mass-centre.ts';
import { GRAVITY } from '../src/engine/gravity/pull.ts';
import { distanceBetween, length, normalize, scale, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { COMING_DOWN, isDown, keptAhead, landingFor, metOn, shockOf, suitability, type Approach } from '../src/engine/physics/landing.ts';
import { OPEN_GROUND } from '../src/engine/physics/landing-ground.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import type { WalkerState } from '../src/engine/physics/walker.ts';
import { EAST, ORIGIN, shapedTerrain } from './support/terrains.ts';

const STEP = 1 / 60;
const SETTLES_IN = 4;

interface Fall {
  readonly down: number;
  readonly ahead: number;
  readonly slope: number;
  readonly pitch?: number;
  readonly forward?: number;
}

const FALLS: Readonly<Record<LandingKind, Fall>> = {
  ironMan: { down: 50, ahead: 0, slope: 0 },
  superman: { down: 50, ahead: 0, slope: 0 },
  slam: { down: 50, ahead: 0, slope: 0 },
  spider: { down: 20, ahead: 0, slope: -0.2 },
  precision: { down: 5.5, ahead: 0, slope: 0 },
  tap: { down: 8.5, ahead: 0, slope: 0 },
  skid: { down: 6, ahead: 9, slope: -0.1, forward: 1 },
  roll: { down: 9, ahead: 5, slope: 0, forward: 3.3 },
  diveRoll: { down: 45, ahead: 5, slope: 0, pitch: 2.6, forward: 3.3 },
};

interface Frame {
  readonly walker: WalkerState;
  readonly body: BodyPose;
  readonly noises: Simulation['noises'] extends () => infer Heard ? Heard : never;
}

const kindBefore = (kind: LandingKind): LandingKind => LANDING_KINDS[(LANDING_KINDS.indexOf(kind) + LANDING_KINDS.length - 1) % LANDING_KINDS.length]!;

function felled(kind: LandingKind, { down, ahead, slope, pitch = 0, forward = 0 }: Fall, seconds = SETTLES_IN, jumpsAt = Infinity): readonly Frame[] {
  const simulation = createSimulation(shapedTerrain(({ east }) => slope * east), ORIGIN, EAST);
  const self = simulation.self();
  const height = 0.5 * down;
  const start = Math.sqrt(Math.max(0, down ** 2 - 2 * GRAVITY * height));
  const position = scale(self.walker.position, 1 + height / length(self.walker.position));
  simulation.embody({ ...self, walker: { ...self.walker, position, grounded: false, fallSpeed: start, speed: ahead, pitch, lastLanding: kindBefore(kind) } });
  let downFor = 0;
  return Array.from({ length: Math.round((seconds + 1) / STEP) }, () => {
    downFor += isDown(simulation.walker().landing) ? STEP : 0;
    simulation.step({ forward, turn: 0, jump: downFor > jumpsAt }, STEP);
    return { walker: simulation.walker(), body: simulation.body(), noises: simulation.noises() };
  });
}

const landingsIn = (frames: readonly Frame[]): ReadonlySet<LandingKind> => new Set(frames.flatMap(({ walker }) => (walker.landing ? [walker.landing.kind] : [])));

const landed = (kind: LandingKind, lead: Side): AlightMotion => ({ kind, lead, formed: 1, arrived: 1, armsArrived: 1, risen: 0, looksUp: 0, centre: -shapeOf(kind).sinks, turned: 0, isDown: true });

const groundOf = (slope: number) => (_: number, forward: number): number => slope * forward;

const planeOf = (across: number, along: number) => (side: number, forward: number): number => across * side * LIMB.hipHalfWidth + along * forward;
const SLOPES = [-0.5, -0.25, 0, 0.25, 0.5].flatMap((across) => [-0.5, -0.25, 0, 0.25, 0.5].map((along) => [across, along] as const));
const GENTLE = SLOPES.map(([across, along]) => [across * 0.6, along * 0.6] as const).filter(([across, along]) => Math.hypot(across, along) < 0.25);

const clearance = (pose: BodyPose, joint: Joint, slope: number): number => pose[joint][1] - slope * pose[joint][2] - CONTACT_RADIUS[joint];

LANDING_KINDS.forEach((kind) => {
  const frames = felled(kind, FALLS[kind]);

  test(`${kind}: the fall that asks for it gets it, and ends with the being on their feet`, () => {
    assert.deepEqual([...landingsIn(frames)], [kind]);
    const last = frames.at(-1)!;
    assert.equal(last.walker.landing, null);
    assert.ok(last.walker.grounded);
    assert.ok(length(last.body.head) - length(last.walker.position) > 1.3, 'the head is not back up');
  });

  test(`${kind}: the body rests on the ground, on any slope and with either side leading`, () => {
    SIDES.forEach((lead) =>
      [-0.4, -0.1, 0, 0.15, 0.4].forEach((slope) => {
        const pose = alighted(targetPose(0, 0), landed(kind, lead), groundOf(slope), RELAXED);
        const lowest = Math.min(...JOINTS.map((joint) => clearance(pose, joint, slope)));
        assert.ok(Math.abs(lowest) < 0.02, `it is ${lowest.toFixed(3)} m from ground that climbs ${slope}`);
        JOINT_LIMITS.forEach((limit) => assert.ok(limitExcess(pose, limit) < 1, `${limit.pivot} bends too far`));
      }),
    );
  });

  test(`${kind}: on any slope the hips stay level and the trunk as upright as on flat ground`, () => {
    const uprightOn = (across: number, along: number): { readonly hips: number; readonly trunk: number } => {
      const pose = alighted(targetPose(0, 0), landed(kind, 'L'), planeOf(across, along), RELAXED);
      const [dx, dy, dz] = sub(pose.neck, pose.pelvis);
      return { hips: Math.abs(pose.hipL[1] - pose.hipR[1]), trunk: Math.atan2(Math.hypot(dx, dz), dy) };
    };
    const flat = uprightOn(0, 0);
    SLOPES.forEach(([across, along]) => {
      const { hips, trunk } = uprightOn(across, along);
      assert.ok(hips < 0.005, `the hips tip ${hips.toFixed(3)} m on ${across}, ${along}`);
      assert.ok(trunk - flat.trunk < 0.24, `the trunk tips ${(trunk - flat.trunk).toFixed(2)} on ${across}, ${along}`);
    });
  });

  test(`${kind}: on a gentle slope feet and hands reach the ground they are meant for`, () => {
    const { lead, other } = shapeOf(kind).landed.arms;
    const carrying: readonly Joint[] = ['toeL', 'toeR', ...('plants' in lead ? ['handL' as const] : []), ...('plants' in other ? ['handR' as const] : [])];
    GENTLE.forEach(([across, along]) => {
      const pose = alighted(targetPose(0, 0), landed(kind, 'L'), planeOf(across, along), RELAXED);
      carrying.forEach((joint) => {
        const gap = pose[joint][1] - across * pose[joint][0] - along * pose[joint][2] - CONTACT_RADIUS[joint];
        assert.ok(gap < 0.1, `${joint} hangs ${gap.toFixed(3)} m over ${across}, ${along}`);
      });
    });
  });

  test(`${kind}: the hands that carry the body touch flat ground`, () => {
    const { lead, other } = shapeOf(kind).landed.arms;
    const pose = alighted(targetPose(0, 0), landed(kind, 'L'), groundOf(0), RELAXED);
    const carrying: readonly Joint[] = [...('plants' in lead ? ['handL' as const] : []), ...('plants' in other ? ['handR' as const] : [])];
    carrying.forEach((hand) => assert.ok(clearance(pose, hand, 0) < 0.03, `${hand} hangs ${clearance(pose, hand, 0).toFixed(3)} m above the ground`));
  });

  test(`${kind}: the springs never throw the body about once it is down`, () => {
    const held = frames.filter(({ walker }) => walker.landing?.stage === 'holding' && walker.landing.held > 0.35);
    const local = ({ walker, body }: Frame): readonly number[] => JOINTS.map((joint) => distanceBetween(body[joint], walker.position));
    held.slice(1).forEach((frame, index) => {
      const before = local(held[index]!);
      local(frame).forEach((distance, joint) => assert.ok(Math.abs(distance - before[joint]!) < 0.05, `${JOINTS[joint]} leaps`));
    });
  });

  test(`${kind}: the weight never jumps up or down once the fall is taken`, () => {
    const heights = frames.map(({ walker, body }) => ({ landing: walker.landing, height: length(massCentre(body)) }));
    heights.slice(1).forEach(({ landing, height }, index) => {
      if (!isDown(landing) || landing.held < COMING_DOWN.settledAfter) return;
      const moved = Math.abs(height - heights[index]!.height);
      assert.ok(moved < 0.17, `the weight moves ${moved.toFixed(2)} m in one frame while ${landing.stage}`);
    });
  });
});

test('the posture follows the slope without a jump, so ground that gives way under him never throws him about', () => {
  LANDING_KINDS.forEach((kind) => {
    const gives = Array.from({ length: 121 }, (_, index) => giveOn(kind, 'L', planeOf(0, (index - 60) / 100)));
    gives.slice(1).forEach((give, index) => (['higher', 'ahead', 'bent', 'aside'] as const).forEach((part) => assert.ok(Math.abs(give[part] - gives[index]![part]) < 0.05, `${kind} leaps ${part} at a slope of ${(index - 60) / 100}`)));
  });
});

test('ground met head on takes the whole fall, and a slope lets part of it glance on', () => {
  const flat = metOn({ down: 30, ahead: 0, slope: 0, sideSlope: 0, pitch: 0, ...OPEN_GROUND });
  assert.deepEqual([flat.into, Math.abs(flat.along)], [30, 0]);
  const down = metOn({ down: 30, ahead: 0, slope: -1, sideSlope: 0, pitch: 0, ...OPEN_GROUND });
  assert.ok(Math.abs(down.into - 30 / Math.SQRT2) < 1e-9);
  assert.ok(down.along > 0, 'a fall onto a downhill slope is thrown downhill');
});

test('friction holds a steep fall, a shallow one slides on, and no landing makes speed out of nothing', () => {
  const steep: Approach = { down: 50, ahead: 5, slope: 0, sideSlope: 0, pitch: 0, ...OPEN_GROUND };
  assert.equal(Math.abs(keptAhead('ironMan', steep)), 0);
  const shallow: Approach = { down: 6, ahead: 12, slope: 0, sideSlope: 0, pitch: 0, ...OPEN_GROUND };
  assert.ok(keptAhead('skid', shallow) > 8 && keptAhead('skid', shallow) < 12);
  assert.ok(keptAhead('roll', shallow) <= 12);
});

test('the legs bear a short fall, and what they cannot bear goes into the ground, more the harder it is', () => {
  assert.equal(shockOf(5.5, 0.4), 0);
  const shocks = [15, 30, 55, 90].map((into) => shockOf(into, 0.4));
  shocks.slice(1).forEach((shock, index) => assert.ok(shock > shocks[index]!));
  assert.ok(shocks.every((shock) => shock <= 1));
});

test('an ordinary jump never asks for a hard landing', () => {
  assert.equal(landingFor({ down: COMING_DOWN.from - 0.1, ahead: 3, slope: 0, sideSlope: 0, pitch: 0, ...OPEN_GROUND }), null);
});

test('every landing that suits a fall gets its turn', () => {
  const approach: Approach = { down: 50, ahead: 0, slope: 0, sideSlope: 0, pitch: 0, ...OPEN_GROUND };
  const fitting = LANDING_KINDS.filter((kind) => suitability(kind, metOn(approach)) >= COMING_DOWN.suits);
  const seen: LandingKind[] = [];
  fitting.forEach(() => seen.push(landingFor(approach, seen.at(-1) ?? null)!));
  assert.deepEqual([...seen].sort(), [...fitting].sort());
  assert.ok(fitting.length >= 3);
});

test('any fall, however fast, steep or tumbling, finds a landing', () => {
  [6, 12, 30, 55, 90].forEach((down) =>
    [-5, 0, 4, 12, 30].forEach((ahead) =>
      [-1, -0.3, 0, 0.3, 1].forEach((slope) =>
        [0, 1.5, 2.6].forEach((pitch) => {
          const approach: Approach = { down, ahead, slope, sideSlope: 0.2, pitch, isClear: ahead < 12, isEven: true };
          if (metOn(approach).into >= COMING_DOWN.from) assert.notEqual(landingFor(approach), null);
        }),
      ),
    ),
  );
});

test('a hard landing thuds once, louder the harder it is, and presses feet and hand into the ground', () => {
  const thuds = (frames: readonly Frame[]): readonly number[] => frames.flatMap(({ noises }) => noises.filter(({ kind }) => kind === 'thud').map(({ strength }) => strength));
  const [hard, soft] = [thuds(felled('ironMan', FALLS.ironMan)), thuds(felled('ironMan', { down: 15, ahead: 0, slope: 0 }))];
  assert.deepEqual([hard.length, soft.length], [1, 1]);
  assert.ok(hard[0]! > soft[0]!);
});

test('the being can jump out of a landing as soon as it is taken', () => {
  const frames = felled('ironMan', FALLS.ironMan, SETTLES_IN, 0.8);
  const leaves = frames.findIndex(({ walker }, index) => index > 0 && frames[index - 1]!.walker.grounded && !walker.grounded);
  assert.ok(leaves > 0, 'the jump never leaves the ground');
  assert.equal(frames[leaves]!.walker.landing, null);
});

test('a fall into the sea is no landing', () => {
  const ground = shapedTerrain(() => -20);
  const sea = length(createSimulation(ground, ORIGIN, EAST).walker().position) + 15;
  const simulation = createSimulation({ ...ground, sea }, ORIGIN, EAST);
  const self = simulation.self();
  const position: Vec3 = scale(normalize(self.walker.position), sea + 10);
  simulation.embody({ ...self, walker: { ...self.walker, position, grounded: false, swim: 0, wading: 0, fallSpeed: 30 } });
  for (let frame = 0; frame < 120; frame++) {
    simulation.step({ forward: 0, turn: 0 }, STEP);
    assert.ok(!isDown(simulation.walker().landing));
  }
});
