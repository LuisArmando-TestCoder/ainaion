/** @central No elbow bends backwards, wherever the arm points. An elbow is judged by how far its upper arm would have to be turned about itself for that bend, so an arm spread sideways is judged as strictly as one that hangs. Every stance of the hoverboard, with either foot ahead and leaning either way, every blend between two of them and a hard turn on the real board are held to all joint limits. Add new stances to STANCES. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RIDING_STYLES, ridingPose, type RideFeel, type TrickName } from '../src/engine/anim/riding-poses.ts';
import { REST_POSE, SIDES, sideSign, type BodyPose, type Joint, type Side } from '../src/engine/body/anatomy.ts';
import { bentWithinRange, JOINT_LIMITS, limitExcess, worstExcess } from '../src/engine/body/joint-limits.ts';
import { blendedBodily } from '../src/engine/body/pose-blend.ts';
import { add, distanceBetween, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { UNDER_THE_FEET } from '../src/engine/physics/board-body.ts';
import { NO_RIDER_ASK } from '../src/engine/physics/hover-ride.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const MOST = { degrees: 1, blended: 5, perStep: 0.2 } as const;
const STEADY: RideFeel = { plank: UNDER_THE_FEET, lead: 'L', pace: 0.6, lean: 0, sliding: 0, crouch: 0, aloft: 0, falling: 0, spinning: 0, braking: 0, pull: { left: 0, ahead: 0 }, pressed: 0, clearance: 0.5, wobble: 0, seconds: 0, trick: null, tricking: 0, folds: 0, alsoGrabs: null, busy: { L: false, R: false } };
const TRICKS = ['prow', 'stern', 'toeward', 'heelward', 'crossed', 'weddle', 'spread', 'folded'] as const satisfies readonly (TrickName & keyof typeof RIDING_STYLES)[];

const STANCES: Readonly<Record<string, Partial<RideFeel>>> = {
  standing: {},
  racing: { pace: 1.6 },
  ...Object.fromEntries([-0.9, -0.5, 0.5, 0.9].map((lean) => [`leaning ${lean}`, { lean, pull: { left: -Math.sign(lean), ahead: 0 } }])),
  sliding: { sliding: 1, lean: 0.4 },
  braking: { braking: 1 },
  crouching: { crouch: 1 },
  floating: { aloft: 1 },
  spinning: { aloft: 1, spinning: 1 },
  alighting: { aloft: 1, falling: 1 },
  ...Object.fromEntries(TRICKS.map((trick) => [trick, { aloft: 1, trick, tricking: 1 }])),
};

const posed = (lead: Side, feel: Partial<RideFeel>): BodyPose => ridingPose({ ...STEADY, lead, ...feel });
const tooFar = (pose: BodyPose, most: number = MOST.degrees): string | null => {
  const { limit, degrees } = worstExcess(pose);
  return degrees > most ? `${limit.pivot} (${limit.kind}) is ${degrees.toFixed(0)} degrees too far` : null;
};

const withArm = (side: Side, upper: Vec3, lower: Vec3): BodyPose => {
  const mirrored = ([x, y, z]: Vec3): Vec3 => normalize([x * sideSign(side), y, z]);
  const reach = (from: Joint, to: Joint): number => distanceBetween(REST_POSE[from], REST_POSE[to]);
  const elbow = add(REST_POSE[`shoulder${side}`], scale(mirrored(upper), reach(`shoulder${side}`, `elbow${side}`)));
  const wrist = add(elbow, scale(mirrored(lower), reach(`elbow${side}`, `wrist${side}`)));
  return { ...REST_POSE, [`elbow${side}`]: elbow, [`wrist${side}`]: wrist, [`hand${side}`]: add(wrist, scale(mirrored(lower), reach(`wrist${side}`, `hand${side}`))) };
};
const turnedTooFar = (pose: BodyPose, side: Side): number => limitExcess(pose, JOINT_LIMITS.find(({ kind, pivot }) => kind === 'turn' && pivot === `elbow${side}`)!);

test('an arm spread sideways bends its elbow forward, up and down, but never back, on both sides alike', () => {
  for (const side of SIDES) {
    for (const lower of [[1, 0, 1], [1, 1, 0.3], [1, -1, 0.3]] as const) assert.equal(turnedTooFar(withArm(side, [1, 0, 0], lower), side), 0);
    const back = withArm(side, [1, 0, 0], [1, 0, -1]);
    assert.ok(turnedTooFar(back, side) > 30);
    assert.ok(turnedTooFar(bentWithinRange(back), side) < 1e-6);
  }
});

test('every stance on the board keeps every joint in its range, with either foot ahead and leaning either way', () => {
  for (const lead of SIDES) for (const [name, feel] of Object.entries(STANCES)) assert.equal(tooFar(posed(lead, feel)), null, `${name}, ${lead} ahead`);
});

test('every blend between two stances does too, as it is shown', () => {
  for (const lead of SIDES) {
    const poses = Object.entries(STANCES).map(([name, feel]) => ({ name, pose: posed(lead, feel) }));
    for (const from of poses) for (const to of poses) for (const share of [0.25, 0.5, 0.75]) assert.equal(tooFar(bentWithinRange(blendedBodily(from.pose, to.pose, share)), MOST.blended), null, `${from.name} to ${to.name}, ${lead} ahead`);
  }
});

test('in a hard turn on the real board the elbows bend the right way and no hand leaps', () => {
  for (const steer of [-1, 1]) {
    const simulation = createSimulation({ under: () => ({ radius: PLANET.radius }) }, [0, 0, 1], [0, 1, 0]);
    simulation.boarding.give();
    simulation.step({ forward: 0, turn: 0 }, STEP);
    simulation.turnRide();
    let before: { readonly body: BodyPose; readonly at: Vec3 } | null = null;
    for (let tick = 0; tick < 420; tick++) {
      simulation.step({ forward: 0, turn: 0, rider: { ...NO_RIDER_ASK, throttle: 1, steer: tick > 200 ? steer : 0 } }, STEP);
      const [body, at] = [simulation.body(), simulation.walker().position];
      if (tick > 120) assert.equal(tooFar(body), null, `steering ${steer} at ${tick}`);
      for (const side of SIDES) {
        const own = ({ body: shown, at: stood }: { readonly body: BodyPose; readonly at: Vec3 }): Vec3 => add(shown[`hand${side}`], scale(stood, -1));
        if (before && tick > 120) assert.ok(distanceBetween(own({ body, at }), own(before)) < MOST.perStep, `hand ${side} leaps at ${tick}`);
      }
      before = { body, at };
    }
  }
});
