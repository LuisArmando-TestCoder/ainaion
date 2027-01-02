/** @central A body sits and lies down with its own weight: it balances over its feet until it lets go, falls the last part, is taken up by the seat as a spring, and comes to rest limp, on everything that says how far it gives. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ledBack, type Reclining, lyingStance, isSinking } from '../src/engine/anim/lying.ts';
import { reachedPose } from '../src/engine/anim/reaching.ts';
import { ledDown, type SeatSize, sittingStance } from '../src/engine/anim/sitting.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { massCentre } from '../src/engine/body/mass-centre.ts';
import { SOFTNESS, type Softness } from '../src/engine/mappings/levels/0/seats-beds-tables.ts';
import { distanceBetween } from '../src/engine/math/index.ts';
import { laidAt, settledAt, type Seated, stepLaid, stepSettled } from '../src/engine/physics/index.ts';

const STEP = 1 / 60;
const SECONDS = { down: 1.7, lies: 3.1, rests: 4, up: 1.25 };
const LANE = { side: 1, edge: 0.3, across: 0.5, along: 0 } as const;
const made = Object.keys(SOFTNESS) as readonly Softness[];
const seatOf = (on: Softness): SeatSize => ({ tall: 0.45 - SOFTNESS[on], deep: 0.2, isLow: false, leans: 5 });

interface Moment {
  readonly share: number;
  readonly body: Seated;
}

function sitting(on: Softness, seconds: number, shareAt: (time: number) => number, from?: Seated, isRising = false): readonly Moment[] {
  const seat = seatOf(on);
  let body = from ?? settledAt(ledDown(shareAt(0), seat));
  return Array.from({ length: Math.round(seconds / STEP) }, (_, nth) => {
    const share = shareAt((nth + 1) * STEP);
    body = stepSettled(body, ledDown(share, seat), ledDown(1, seat), { gives: SOFTNESS[on], gravity: 9.81, isRising }, STEP);
    return { share, body };
  });
}

const goesDown = (on: Softness): readonly Moment[] => sitting(on, SECONDS.down + SECONDS.rests, (time) => Math.min(1, time / SECONDS.down));
const poseOf = (on: Softness, { share, body }: Moment) => reachedPose(sittingStance(share, seatOf(on), 0, body.shown)).pose;
const sinksTo = (on: Softness): number => Math.min(...goesDown(on).map(({ body }) => body.shown.hips));

test('until it lets go, the centre of gravity stays over the feet, and afterwards it is over the seat', () => {
  for (const on of made) {
    const moments = goesDown(on);
    const held = moments.filter(({ body }) => !body.hips.isLoose);
    for (const moment of held) {
      const pose = poseOf(on, moment);
      const ahead = massCentre(pose)[2] - pose.ankleR[2];
      assert.ok(ahead > -0.05 && ahead < 0.2, `${on}: ${ahead.toFixed(2)} m from the heel at ${moment.share.toFixed(2)}`);
    }
    assert.ok(massCentre(poseOf(on, moments.at(-1)!))[2] < seatOf(on).deep, `${on}: at rest it is not over the seat`);
  }
});

test('the last part is a fall, which a soft seat takes up deeper than a hard one', () => {
  const sinks = [...made].sort((one, other) => SOFTNESS[one] - SOFTNESS[other]).map(sinksTo);
  for (let nth = 1; nth < sinks.length; nth++) assert.ok(sinks[nth]! < sinks[nth - 1]!, `${sinks.map((metres) => metres.toFixed(3)).join(', ')}`);
  assert.ok(sinks.at(-1)! < -0.012 && sinks[0]! > -0.01);
});

test('it comes to rest, limp, with no joint bent too far and nothing that leaps', () => {
  for (const on of made) {
    const moments = goesDown(on);
    const { body } = moments.at(-1)!;
    assert.ok(Math.abs(body.shown.hips) < 1e-3 && Math.abs(body.hips.speed) < 1e-3 && body.shown.limp === 1, on);
    let before = poseOf(on, moments[0]!);
    for (const moment of moments) {
      const pose = poseOf(on, moment);
      assert.ok(worstExcess(pose).degrees < 3, `${on} bends ${worstExcess(pose).degrees.toFixed(1)} at ${moment.share.toFixed(2)}`);
      assert.ok(distanceBetween(pose.pelvis, before.pelvis) < 0.03 && distanceBetween(pose.wristR, before.wristR) < 0.09, `${on} leaps at ${moment.share.toFixed(2)}`);
      before = pose;
    }
  }
});

test('getting up in the middle of the fall goes on from where the body is', () => {
  for (const on of made) {
    const down = goesDown(on);
    const caught = down[down.findIndex(({ body }) => body.hips.isLoose) + 4]!;
    const up = sitting(on, SECONDS.up, (time) => Math.max(0, caught.share - time / SECONDS.up), caught.body, true);
    let before = caught.body.shown;
    for (const { body } of up) {
      assert.ok(Math.abs(body.shown.hips - before.hips) < 0.03 && Math.abs(body.shown.lean - before.lean) < 5, on);
      before = body.shown;
    }
    assert.ok(Math.abs(up.at(-1)!.body.shown.lean) < 1);
  }
});

test('lying down follows the same rule: back and heels drop the last part and come to rest', () => {
  const seat = seatOf('soft');
  const surface = { gives: SOFTNESS.soft, gravity: 9.81, isRising: false };
  let laid = laidAt(ledBack(0, seat));
  const least: { trunk: number; heels: number } = { trunk: 1, heels: 1 };
  let before = reachedPose(lyingStance(0, seat, LANE)).pose;
  for (let time = STEP; time < SECONDS.lies + SECONDS.rests; time += STEP) {
    const share = Math.min(1, time / SECONDS.lies);
    laid = stepLaid(laid, ledBack(share, seat), surface, isSinking(share), STEP);
    const shown: Reclining = laid.shown;
    [least.trunk, least.heels] = [Math.min(least.trunk, shown.trunk), Math.min(least.heels, shown.heels)];
    const pose = reachedPose(lyingStance(share, seat, LANE, 0, undefined, shown)).pose;
    assert.ok(distanceBetween(pose.head, before.head) < 0.06 && distanceBetween(pose.ankleR, before.ankleR) < 0.06, `leaps at ${share.toFixed(2)}`);
    assert.ok(worstExcess(pose).degrees < 3, `bends ${worstExcess(pose).degrees.toFixed(1)} at ${share.toFixed(2)}`);
    before = pose;
  }
  assert.ok(least.trunk < -0.005 && least.heels < -0.005 && Math.abs(laid.shown.trunk) < 1e-3 && Math.abs(laid.shown.heels) < 1e-3, JSON.stringify(least));
});
