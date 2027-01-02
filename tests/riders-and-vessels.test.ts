/** @central Whoever is borne by something stays on it in every picture between two steps: in a rowboat, on a whale, in the lift of the palace, behind the ship, and other people with their boards, at any speed and when time goes back. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boatsBetween, type BoatsNoted, notedBoats } from '../src/app/boats-shown.ts';
import { createCockpit } from '../src/app/cockpit.ts';
import { BODIES, EASY_HANDS } from '../src/engine/body/index.ts';
import { add, distanceBetween, mix, normalize, sub, type Vec3 } from '../src/engine/math/index.ts';
import { createPlayback, type Person } from '../src/engine/net/index.ts';
import { BOAT_ROW_FLOATS, createBoating, createSimulation, HANDS_OFF, ROWS_PER_BOAT, standingCraft } from '../src/engine/physics/index.ts';
import { AIRSHIP, createLift, liftPlan } from '../src/engine/world/airship/index.ts';
import { PLANET, TERRAIN } from '../src/engine/world/terrain-params.ts';
import { buildPlanet, createWhaleHerd, whaleAt, WORLD_SEED } from '../src/engine/world/index.ts';
import { stillWorld } from '../src/engine/physics/floating.ts';

const STEP = 1 / 60;
const BLENDS = [0.1, 0.5, 0.9];
const SEA = PLANET.radius + TERRAIN.seaLevel;

const HULL_AT = 4;
const hullIn = (rows: Float32Array): Vec3 => [...rows.subarray(HULL_AT, HULL_AT + 3)] as unknown as Vec3;

test('whoever rows or sails keeps to the bench, however fast the boat goes and turns', () => {
  const lake = { under: () => ({ radius: SEA - 3 }), sea: SEA };
  const boating = createBoating([{ up: [0, 0, 1], bow: [0, 1, 0] }], stillWorld(lake), []);
  const simulation = createSimulation(lake, normalize([1.4, 0, SEA]), [0, 1, 0], undefined, boating);
  const pull = { pull: 1, hard: true, hold: false } as const;
  const idle = { pull: 0, hard: false, hold: false } as const;
  const row = (seconds: number, oars: readonly [typeof pull | typeof idle, typeof pull | typeof idle], each = (): void => undefined): void => {
    for (let t = 0; t < seconds; t += STEP) {
      simulation.step({ forward: 0, turn: 0, oars, climbs: 0 }, STEP);
      each();
    }
  };
  row(0.3, [idle, idle]);
  assert.ok(simulation.stepAboard());
  row(14, [idle, idle]);
  for (const metresPerSecond of [0, 150]) {
    let gone = 0;
    const noted = (): BoatsNoted => {
      const { rider, rows } = notedBoats(boating, ROWS_PER_BOAT, simulation.seconds(), simulation.body().pelvis);
      for (let at = HULL_AT; at < rows.length; at += BOAT_ROW_FLOATS) rows[at]! += gone;
      return { rider: add(rider, [gone, 0, 0]), rows };
    };
    let before = noted();
    row(2, [pull, idle], () => {
      gone += metresPerSecond * STEP;
      const after = noted();
      for (const blend of BLENDS) {
        const bench = sub(hullIn(boatsBetween(before, after, blend).rows), mix(before.rider, after.rider, blend));
        const wanted = mix(sub(hullIn(before.rows), before.rider), sub(hullIn(after.rows), after.rider), blend);
        assert.ok(distanceBetween(bench, wanted) < 0.01, `${distanceBetween(bench, wanted)} m off the bench`);
      }
      before = after;
    });
  }
});

test('whoever clings to a whale is drawn where its hide is between two steps', () => {
  const { whales } = createWhaleHerd(buildPlanet(WORLD_SEED), [0, PLANET.radius, 0], 0);
  for (const whale of whales) {
    for (let seconds = 5; seconds < 400; seconds += 17) {
      const [from, to] = [whaleAt(whale, seconds).at, whaleAt(whale, seconds + STEP).at];
      for (const blend of BLENDS) assert.ok(distanceBetween(mix(from, to, blend), whaleAt(whale, seconds + STEP * blend).at) < 0.01);
    }
  }
});

test('whoever rides the lift stands on its floor, and goes back in time with it', () => {
  const lift = createLift(AIRSHIP);
  const { at: [x, z], floors } = liftPlan(AIRSHIP);
  let feet = floors.at(-1)!;
  const ride = (): void => {
    lift.step([[x, feet, z]], STEP);
    feet += lift.risen();
  };
  ride();
  lift.rideTo(0);
  for (let t = 0; t < 6; t += STEP) {
    const before = feet;
    ride();
    for (const blend of BLENDS) assert.ok(Math.abs(lift.shown(blend).foot[1] - (before + (feet - before) * blend)) < 1e-6);
  }
  assert.ok(feet < floors.at(-1)! - 0.5, 'the lift never moved');
  const [restore, kept] = [lift.keep(), feet];
  for (let step = 0; step < 3; step++) ride();
  const later = feet;
  restore();
  for (const blend of BLENDS) assert.ok(Math.abs(lift.shown(blend).foot[1] - (later + (kept - later) * blend)) < 1e-6);
});

test('the ship and the eye behind it keep together at every speed', () => {
  const space = { surfaceRadius: () => 400, seaRadius: 400, rooms: [] };
  const still = { at: [0, 0, 0], turn: [0, 0, 0, 1] } as const;
  const craft = { ...standingCraft(still), mode: 'flying' as const, at: [0, 3000, 0] as Vec3, velocity: [0, 0, 2000] as Vec3, throttle: 1, pace: 2000 };
  const cockpit = createCockpit(space, () => null);
  cockpit.resume({ craft, parked: standingCraft(still), isSeated: true, hasFlown: true });
  const walking = { eye: [0, 0, 0], target: [0, 0, 1], up: [0, 1, 0], fieldOfView: 1 } as const;
  const look = (): Vec3 => cockpit.look(walking, 1, { dragged: [0, 0], isDragging: false, back: false }, STEP).eye;
  let [eye, ship] = [look(), cockpit.pose(1).at];
  for (let t = 0; t < 2; t += STEP) {
    cockpit.step(HANDS_OFF, false, STEP);
    const [nextEye, nextShip] = [look(), cockpit.pose(1).at];
    for (const blend of BLENDS) {
      const apart = sub(mix(eye, nextEye, blend), cockpit.pose(blend).at);
      assert.ok(distanceBetween(apart, mix(sub(eye, ship), sub(nextEye, nextShip), blend)) < 0.01);
    }
    [eye, ship] = [nextEye, nextShip];
  }
});

test('other people keep their boards under their feet at 150 metres a second', () => {
  const { rest } = BODIES.female;
  const under: Vec3 = [0, -0.9, 0];
  const riderAt = (metres: number): Person => {
    const shift = sub([metres, 900, 0], rest.pelvis);
    const pose = Object.fromEntries(Object.entries(rest).map(([joint, at]) => [joint, add(at, shift)])) as unknown as Person['pose'];
    return { isShown: true, isAfoot: true, body: 'female', pose, hands: EASY_HANDS, forward: [1, 0, 0], headTurn: 0, chestSwell: 0, frame: 0, board: { at: add(pose.pelvis, under), turn: [0, 0, 0, 1] } };
  };
  for (const metresPerSecond of [20, 150]) {
    const playback = createPlayback();
    for (let step = 0; step < 240; step++) {
      if (step % 3 === 0) playback.hear({ seconds: step * STEP, person: riderAt(metresPerSecond * step * STEP) });
      playback.step(STEP);
      const shown = playback.shown();
      if (shown) assert.ok(distanceBetween(sub(shown.board!.at, shown.pose.pelvis), under) < 1e-6);
    }
  }
});
