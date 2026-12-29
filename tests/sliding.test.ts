/** @central A slide is weight on a slope: it gathers what gravity gives and loses what the ground takes, bends downhill by itself, turns no harder than the feet can hold, stops when the being wants the other way, and the body leans along the push of the ground on it, with both feet down and every joint in range. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { massCentre } from '../src/engine/body/mass-centre.ts';
import { JOINTS, LIMB, SIDES, type BodyPose } from '../src/engine/body/anatomy.ts';
import { cross, dot, length, mix, normalize, sub, type Vec3 } from '../src/engine/math/vec3.ts';
import { slidden, type SlideMotion } from '../src/engine/anim/sliding.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import { NO_SKID, SLIDE, slideStep, type SlideAsk } from '../src/engine/physics/sliding.ts';
import { GRAVITY } from '../src/engine/gravity/pull.ts';
import { rightOf, upOf, type WalkerIntent } from '../src/engine/physics/walker.ts';
import { EAST, ORIGIN, shapedTerrain, type Local } from './support/terrains.ts';

const TICK = 1 / 60;
const RUN_UP = 95;
const SPRINT = { forward: 3.3, turn: 0 } as const;
const slope = (alongEast: number, alongNorth: number) => shapedTerrain(({ east, north }: Local) => alongEast * east + alongNorth * north);

function slideOver(ground: ReturnType<typeof slope>, ticks: number, during: (tick: number) => WalkerIntent, seen: (simulation: Simulation, tick: number) => void = () => {}): Simulation {
  const simulation = createSimulation(ground, ORIGIN, EAST);
  for (let tick = 0; tick < RUN_UP; tick++) simulation.step(SPRINT, TICK);
  for (let tick = 0; tick < ticks; tick++) {
    simulation.step({ ...during(tick), slide: true }, TICK);
    seen(simulation, tick);
  }
  return simulation;
}

const headingNorth = (simulation: Simulation): number => Math.asin(normalize(simulation.walker().forward)[1]);
const ask = (over: Partial<SlideAsk>): SlideAsk => ({ speed: 5, forward: 3.3, turn: 0, slope: 0, sideSlope: 0, gravity: GRAVITY, ...over });

test('a slope gives a slide what gravity gives, less what the ground takes', () => {
  for (const grade of [-0.2, -0.4, -0.7, 0.3]) {
    const gained = (slideStep(NO_SKID, ask({ slope: grade }), TICK).speed - 5) / TICK;
    const angle = Math.atan(grade);
    assert.ok(Math.abs(gained - (-GRAVITY * Math.sin(angle) - SLIDE.friction * Math.cos(angle))) < 0.01, `on a grade of ${grade} it gained ${gained.toFixed(2)} m/s each second`);
  }
});

test('on slick ground the slope alone says how fast it goes, up to what the ground allows', () => {
  const slick = { share: 1, swiftest: 90 };
  const coasting = slideStep(NO_SKID, ask({ forward: 0, speed: 40, slick }), TICK);
  assert.ok(Math.abs(coasting.speed - 40) < 1e-9, 'on the level nothing rubs');
  assert.ok(slideStep(NO_SKID, ask({ forward: 0, speed: 40, slope: -0.5, slick }), TICK).speed > 40, 'downhill it gains above the pace of a plain slide');
  assert.ok(slideStep(NO_SKID, ask({ speed: 200, slick }), TICK).speed <= 90, 'the ground sets the most');
  assert.ok(slideStep(NO_SKID, ask({ speed: 40 }), TICK).speed <= SLIDE.fastest, 'plain ground holds the old pace');
});

test('across a slope the slide bends downhill by itself, to whichever side falls', () => {
  const [left, right] = [0.35, -0.35].map((grade) => headingNorth(slideOver(slope(0, grade), 90, () => SPRINT)));
  assert.ok(left! < -0.4 && right! > 0.4, `it turned ${left!.toFixed(2)} and ${right!.toFixed(2)} rad`);
  assert.ok(Math.abs(left! + right!) < 0.03, 'the two sides are not alike');
});

test('no turn is harder than the feet can hold, and a hard one costs speed', () => {
  let skid = NO_SKID;
  let [speed, free] = [7, 7];
  for (let tick = 0; tick < 60; tick++) {
    const turned = slideStep(skid, ask({ speed, turn: 2.2 }), TICK);
    assert.ok((turned.turned / TICK) * turned.speed <= SLIDE.grip + 1e-6);
    [skid, speed, free] = [turned.skid, turned.speed, slideStep(NO_SKID, ask({ speed: free }), TICK).speed];
  }
  assert.ok(speed < free - 0.4, 'the hard turn cost nothing');
});

test('wanting the other way digs the feet in and stops the slide much sooner', () => {
  const secondsToStop = (over: Partial<SlideAsk>): number => {
    let [skid, speed, ticks] = [NO_SKID, 6, 0];
    while (speed > SLIDE.slowest && ticks < 1000) {
      ({ skid, speed } = slideStep(skid, ask({ ...over, speed }), TICK));
      ticks += 1;
    }
    return ticks * TICK;
  };
  assert.ok(secondsToStop({ forward: 0, turn: 0.1 }) < secondsToStop({}) * 0.4);
});

const FREE: SlideMotion = { aside: 0, ahead: -0.16, edge: 0, dig: 0, lead: 'L', sunk: 0 };
const MOTIONS: Readonly<Record<string, { readonly motion: SlideMotion; readonly grade: number }>> = {
  'on the level': { motion: FREE, grade: 0 },
  'down a slope': { motion: { ...FREE, ahead: 0.2 }, grade: -0.4 },
  'carving to one side': { motion: { ...FREE, aside: 0.6, edge: 1 }, grade: 0 },
  'carving to the other': { motion: { ...FREE, aside: -0.6, edge: -1 }, grade: 0 },
  braking: { motion: { ...FREE, ahead: -0.6, dig: 1 }, grade: 0 },
  'on the other foot': { motion: { ...FREE, lead: 'R', aside: 0.4, edge: 0.7 }, grade: -0.2 },
};

for (const [name, { motion, grade }] of Object.entries(MOTIONS)) {
  test(`${name}, the weight rests on the feet along the push of the ground, with both feet down`, () => {
    const body: BodyPose = slidden(motion, (_, forward) => grade * forward);
    const feet = sub(mix(body.ankleL, body.ankleR, 0.5), [0, LIMB.ankleHeight, 0]);
    const along = normalize(sub(massCentre(body), feet));
    const pushed = normalize([-motion.aside, 1, motion.ahead] as Vec3);
    assert.ok(Math.acos(Math.min(1, dot(along, pushed))) < 0.12, `the weight is ${Math.acos(dot(along, pushed)).toFixed(2)} rad off the push`);
    SIDES.forEach((side) => assert.ok(Math.abs(body[`ankle${side}`][1] - LIMB.ankleHeight - grade * body[`ankle${side}`][2]) < 0.05, `foot ${side} is off the ground by ${(body[`ankle${side}`][1] - LIMB.ankleHeight - grade * body[`ankle${side}`][2]).toFixed(3)} m`));
    assert.ok(worstExcess(body).degrees < 1.5, `a joint is ${worstExcess(body).degrees.toFixed(1)} degrees out of range`);
  });
}

test('in the running world the body leans into its turn, stays above the ground, and no joint is torn from its range', () => {
  const ground = slope(-0.3, 0);
  let [first, second] = [0, 0];
  slideOver(ground, 150, (tick) => ({ ...SPRINT, turn: tick < 60 ? 2.2 : -2.2 }), (simulation, tick) => {
    const [body, walker] = [simulation.body(), simulation.walker()];
    const lean = dot(sub(body.chest, mix(body.ankleL, body.ankleR, 0.5)), rightOf(walker));
    if (tick === 55) first = lean;
    if (tick === 145) second = lean;
    assert.ok(worstExcess(body).degrees < 4, `a joint is ${worstExcess(body).degrees.toFixed(1)} degrees out of range at ${tick}`);
    JOINTS.forEach((joint) => assert.ok(length(body[joint]) > ground.under(normalize(body[joint])).radius - 0.01, `${joint} is in the ground at ${tick}`));
  });
  assert.ok(first > 0.25 && second < -0.25, `it leaned ${first.toFixed(2)} and ${second.toFixed(2)} m`);
});

test('running down, the body stands square to the slope and not to the sky', () => {
  const simulation = slideOver(slope(-0.4, 0), 60, () => SPRINT);
  const [body, walker] = [simulation.body(), simulation.walker()];
  const tall = sub(massCentre(body), mix(body.ankleL, body.ankleR, 0.5));
  const tilt = Math.atan2(dot(tall, walker.forward), dot(tall, upOf(walker)));
  assert.ok(tilt > 0.12 && tilt < Math.atan(0.4) + 0.1, `it leaned ${tilt.toFixed(2)} rad`);
  assert.ok(length(cross(tall, walker.forward)) > 0.4);
});

test('a bump that throws him into the air does not end the slide', () => {
  const kicker = shapedTerrain(({ east }: Local) => -0.3 * east - (east > 12 ? 1.2 : 0));
  let flew = false;
  const simulation = slideOver(kicker, 200, () => SPRINT, (each) => (flew ||= !each.walker().grounded));
  assert.ok(flew && simulation.walker().slide === 1, 'he did not go on sliding after the bump');
});
