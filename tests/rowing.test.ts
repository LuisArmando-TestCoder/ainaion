import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderWater } from '../src/app/audio/bubbles.ts';
import { DRY_LIMB, limbSound, type Wetness } from '../src/app/audio/water-voice.ts';
import { createBoatHint, createRowersEyes, createRowingHands, handsFrom, HANDS_STILL, type HandsCommand } from '../src/app/rowing.ts';
import { STILL, steerIntent } from '../src/app/steering.ts';
import { SWIM } from '../src/engine/anim/swim.ts';
import { JOINTS, type BodyPose } from '../src/engine/body/anatomy.ts';
import { FIGURE_VERTEX_BYTES, parseFigureMesh } from '../src/engine/body/figure-mesh.ts';
import { frameOf } from '../src/engine/body/frames.ts';
import { DRAWN_BONES } from '../src/engine/body/hand-rig.ts';
import { worstExcess } from '../src/engine/body/joint-limits.ts';
import { boneDualQuaternions, skinVertex } from '../src/engine/body/skinning.ts';
import { add, cross, distanceBetween, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/vec3.ts';
import { BOAT_ROW_FLOATS, BOARDING, createBoating, type Boating, type OarCommands, ROWS_PER_BOAT } from '../src/engine/physics/boating.ts';
import { bladeAt, oarPlaced, overHull, hullPlaced, placedInside, placedPoint, PORT, portOf, STARBOARD } from '../src/engine/physics/rowboat.ts';
import { createSimulation, type Simulation } from '../src/engine/physics/simulation.ts';
import type { Ground } from '../src/engine/physics/walker.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { buildPlanet, surfaceRadius } from '../src/engine/world/planet.ts';
import { flowingWorld, type FloatingWater } from '../src/engine/physics/floating.ts';
import { mooringsOf, sanctuaryWaters, shoreSideOf, type KeptClear, type Mooring } from '../src/engine/world/moorings.ts';
import { halfBeamAt, insideAt, OAR, ROWBOAT, sheerAt } from '../src/engine/world/rowboat.ts';
import { PLANET, TERRAIN } from '../src/engine/world/terrain-params.ts';

const STEP = 1 / 60;
const SEA = PLANET.radius + TERRAIN.seaLevel;
const UP: Vec3 = [0, 0, 1];
const BOW: Vec3 = [0, 1, 0];
const PORT_WARD = cross(UP, BOW);
const MOORING: Mooring = { up: UP, bow: BOW };
const BESIDE = normalize([PORT_WARD[0] * 1.4, 0, SEA]);
const lake = (depth: number): Ground => ({ under: () => ({ radius: SEA - depth }), sea: SEA });
const SHORE_AT = 14;
const lakeWithShore: Ground = { under: (direction) => ({ radius: SEA + Math.max(-3, Math.min(2, (direction[1] * SEA - SHORE_AT) * 0.4)) }), sea: SEA };
const pull = (left: number, right: number, extra: Partial<HandsCommand> = {}): OarCommands => [{ pull: left, hard: false, hold: false, ...extra }, { pull: right, hard: false, hold: false, ...extra }];
const BOTH = pull(1, 1);

interface Outing {
  readonly simulation: Simulation;
  readonly boating: Boating;
  readonly row: (oars: OarCommands, seconds: number, each?: () => void) => void;
}

function outing(ground: Ground = lake(0.6), kept: readonly KeptClear[] = [], side: 1 | -1 = 1): Outing {
  const boating = createBoating([MOORING], ground, kept);
  const simulation = createSimulation(ground, [side * BESIDE[0], BESIDE[1], BESIDE[2]], BOW, undefined, boating);
  const row = (oars: OarCommands, seconds: number, each: () => void = () => undefined): void => {
    for (let t = 0; t < seconds; t += STEP) {
      simulation.step({ ...steerIntent(STILL, BOW, simulation.walker()), oars }, STEP);
      each();
    }
  };
  row(pull(0, 0), 0.3);
  return { simulation, boating, row };
}

function settled({ simulation, row }: Outing, isAboard: boolean, each?: () => void): number {
  let seconds = 0;
  do {
    row(pull(0, 0), STEP / 2, each);
    seconds += STEP;
  } while ((simulation.isBoarding() || simulation.isAboard() !== isAboard) && seconds < 20);
  assert.equal(simulation.isAboard(), isAboard);
  return seconds;
}

function aboard(ground?: Ground, kept?: readonly KeptClear[]): Outing {
  const out = outing(ground, kept);
  assert.ok(out.simulation.stepAboard(), 'the being could not step in');
  settled(out, true);
  out.row(pull(0, 0), 1.6);
  return out;
}

const mesh = parseFigureMesh(new Uint8Array(readFileSync('assets/figure.bin')));
const HAND_SKIN = Array.from({ length: mesh.vertexCount }, (_, v) => ({
  at: [mesh.positions[v * 3]!, mesh.positions[v * 3 + 1]!, mesh.positions[v * 3 + 2]!] as Vec3,
  bones: [...mesh.attributes.subarray(v * FIGURE_VERTEX_BYTES + 4, v * FIGURE_VERTEX_BYTES + 8)],
  weights: [...mesh.attributes.subarray(v * FIGURE_VERTEX_BYTES + 8, v * FIGURE_VERTEX_BYTES + 12)].map((weight) => weight / 255),
})).filter(({ bones }) => /^(hand|thumb|index|middle|ring|pinky)/.test(DRAWN_BONES[bones[0]!]!));

function handSkin(simulation: Simulation): readonly { readonly side: string; readonly at: Vec3 }[] {
  const frames = boneDualQuaternions(simulation.body(), 0, 0, simulation.hands());
  return HAND_SKIN.map(({ at, bones, weights }) => ({ side: DRAWN_BONES[bones[0]!]!.slice(-1), at: skinVertex(frames, { bones, weights }, at) }));
}

test('boats lie on large open water, wadeable from the shore, and never where a sanctuary is', () => {
  const planet = buildPlanet(7);
  const moorings = mooringsOf(planet);
  const sanctuaries = sanctuaryWaters(7, 0);
  assert.ok(moorings.length >= 8, `${moorings.length} boats`);
  assert.deepEqual(moorings, mooringsOf(planet));
  for (const mooring of moorings) {
    assert.ok(SEA - surfaceRadius(planet, mooring.up) > ROWBOAT.draft, 'a boat is aground');
    assert.ok(SEA - surfaceRadius(planet, shoreSideOf(planet, mooring)) < SWIM.depth, 'the shore side is too deep to wade');
    for (const { up, metres } of sanctuaries) assert.ok(distanceBetween(up, mooring.up) * SEA > metres, 'a boat lies on a sanctuary');
  }
});

test('rowing goes about twice as fast as swimming, and harder goes faster still', () => {
  const calm = aboard();
  calm.row(BOTH, 14);
  const cruise = calm.simulation.walker().speed;
  const hard = aboard();
  hard.row(pull(1, 1, { hard: true }), 14);
  assert.ok(cruise > SWIM.speed * 1.7 && cruise < 3, `${cruise} m/s`);
  assert.ok(hard.simulation.walker().speed > cruise * 1.15);
});

test('each oar is its own: one alone turns the bow away from its side, and both together keep it straight', () => {
  const turned = (oars: OarCommands): number => {
    const { boating, row } = aboard();
    const port = portOf(boating.boats()[0]!);
    row(oars, 6);
    return dot(boating.boats()[0]!.bow, port);
  };
  assert.ok(turned(pull(1, 0)) < -0.3, 'the port oar did not turn the bow to starboard');
  assert.ok(turned(pull(0, 1)) > 0.3, 'the starboard oar did not turn the bow to port');
  assert.ok(Math.abs(turned(BOTH)) < 0.12, 'both oars together turned the boat more than the breeze does');
  const spun = aboard();
  spun.row(pull(1, -1), 4);
  assert.ok(Math.abs(spun.boating.boats()[0]!.yawRate) > 0.3, 'opposite oars did not spin the boat');
  assert.ok(Math.abs(spun.simulation.walker().speed) < 0.5);
});

test('pushing backs the boat, and holding the blades in the water brakes it sooner than gliding', () => {
  const back = aboard();
  back.row(pull(-1, -1), 8);
  assert.ok(back.simulation.walker().speed < -0.8);
  const after = (oars: OarCommands): number => {
    const { simulation, row } = aboard();
    row(BOTH, 10);
    row(oars, 1.5);
    return simulation.walker().speed;
  };
  const held = after(pull(0, 0, { hold: true }));
  const glided = after(pull(0, 0));
  assert.ok(held < glided * 0.6, `${held} against ${glided}`);
  assert.ok(glided > 1);
});

test('the shore and the waters of a sanctuary stop the boat', () => {
  const deepest = (outingThere: Outing, reach: (boat: ReturnType<Boating['boats']>[number]) => number): number => {
    let worst = -Infinity;
    outingThere.row(pull(1, 1, { hard: true }), 20, () => {
      worst = Math.max(worst, reach(outingThere.boating.boats()[0]!));
    });
    return worst;
  };
  const bowTip = deepest(aboard(lakeWithShore), (boat) => lakeWithShore.under(normalize(placedPoint(hullPlaced(boat), [0, 0, ROWBOAT.bow]))).radius - SEA);
  assert.ok(bowTip < 0.15, `the bow climbed the shore by ${bowTip}`);
  const sanctuary: KeptClear = { up: normalize([0, 30, SEA]), metres: 12 };
  const inside = deepest(aboard(lake(3), [sanctuary]), (boat) => sanctuary.metres - distanceBetween(boat.up, sanctuary.up) * SEA);
  assert.ok(inside < 0, `the boat went ${inside} m over the sanctuary`);
});

test('rowing along a beach, an oar over the sand makes no splash, and every sound the oars make can be played', () => {
  const channel: Ground = { under: (direction) => ({ radius: SEA + Math.max(-0.6, Math.min(1, (Math.abs(direction[0]) * SEA - 2.1) * 2)) }), sea: SEA };
  const { simulation, boating, row } = aboard(channel);
  const random = createRng(3);
  const wetness = new Map<string, Wetness>();
  let overSand = 0;
  let splashed = 0;
  row(pull(1, 1, { hard: true }), 30, () => {
    const beached = boating.boats().flatMap((boat) => [PORT, STARBOARD].map((side) => ({ limb: side === PORT ? 'handL' : 'handR', height: channel.under(normalize(bladeAt(boat, side as 0 | 1))).radius - SEA }))).filter(({ height }) => height > 0.1);
    for (const limb of simulation.limbsInWater()) {
      const heard = limbSound(limb, wetness.get(limb.limb) ?? DRY_LIMB, STEP, random);
      wetness.set(limb.limb, heard.wetness);
      if (beached.some((oar) => oar.limb === limb.limb)) {
        overSand += 1;
        assert.ok(limb.under === 0 && limb.waterDepth === 0 && limb.crossing !== 'in', 'an oar splashed on dry sand');
      }
      if (heard.sound.bubbles.length === 0 && !heard.sound.slap) continue;
      splashed += 1;
      const samples = renderWater(8000, heard.sound.bubbles, heard.sound.slap, random);
      assert.ok(samples.length > 0 && samples.every(Number.isFinite), 'a splash came out empty');
    }
  });
  assert.ok(overSand > 60, `the oars were over the sand for only ${overSand} steps`);
  assert.ok(splashed > 0, 'the oars never made a sound');
});

test('no foot presses the ground while the being rides, in a boat or in the ship, and both feet press again after it', () => {
  const { simulation, boating, row } = aboard();
  const printed = simulation.footprints.count();
  row(BOTH, 5, () => assert.deepEqual([simulation.isOnFoot(), simulation.footDrags()], [false, []]));
  assert.equal(simulation.footprints.count(), printed);
  simulation.stepAboard();
  settled({ simulation, boating, row }, false);
  row(pull(0, 0), STEP / 2);
  assert.deepEqual([simulation.isOnFoot(), simulation.footDrags().length], [true, 2]);
  const { position, forward } = simulation.walker();
  for (let steps = 0; steps < 60; steps++) {
    simulation.ride(position, forward, STEP);
    assert.deepEqual([simulation.isOnFoot(), simulation.footDrags()], [false, []]);
  }
  row(pull(0, 0), STEP);
  assert.deepEqual([simulation.isOnFoot(), simulation.footDrags().length], [true, 2]);
});

test('the rower sits in the hull with both hands on the oars and every joint in range', () => {
  const { simulation, boating, row } = aboard();
  let widest = 0;
  let worst = 0;
  row(BOTH, 8, () => {
    const boat = boating.boats()[0]!;
    const body = simulation.body();
    const hull = hullPlaced(boat);
    for (const [hand, side] of [['L', PORT], ['R', STARBOARD]] as const) {
      const oar = oarPlaced(boat, side);
      const grip = placedPoint(hull, placedPoint(oar, [0, 0, -OAR.grip]));
      widest = Math.max(widest, distanceBetween(body[`wrist${hand}`], grip));
    }
    worst = Math.max(worst, worstExcess(body).degrees);
    assert.ok(overHull(boat, body.pelvis).beside === 0, 'the rower is out of the boat');
  });
  assert.ok(Math.hypot(...simulation.walker().position) > SEA, 'the camera would follow a point under the water');
  assert.ok(widest < 0.17, `a wrist is ${widest} m off the middle of its handle`);
  assert.ok(worst < 25, `a joint is ${worst} degrees past its limit`);
});

test('the fingers close round the handles through the whole stroke and never sink into them', () => {
  const { simulation, boating, row } = aboard();
  let deepest = 0;
  let loosest = 0;
  let steps = 0;
  row(BOTH, 5, () => {
    if (steps++ % 12) return;
    const boat = boating.boats()[0]!;
    const hull = hullPlaced(boat);
    const skin = handSkin(simulation);
    for (const [hand, side] of [['L', PORT], ['R', STARBOARD]] as const) {
      const oar = oarPlaced(boat, side);
      const middle = placedPoint(hull, placedPoint(oar, [0, 0, -OAR.grip]));
      const along = normalize(sub(placedPoint(hull, placedPoint(oar, [0, 0, 0])), middle));
      const outside = skin.filter((point) => point.side === hand && Math.abs(dot(sub(point.at, middle), along)) < 0.05).map((point) => length(cross(sub(point.at, middle), along)) - OAR.handle);
      deepest = Math.max(deepest, -Math.min(...outside));
      loosest = Math.max(loosest, Math.min(...outside));
    }
  });
  assert.ok(deepest < 0.005, `skin sinks ${deepest * 1000} mm into a handle`);
  assert.ok(loosest < 0.004, `a hand floats ${loosest * 1000} mm off its handle`);
});

for (const [where, depth, side, most] of [['the shallows, port side', 0.6, 1, 0.13], ['the shallows, starboard side', 0.3, -1, 0.13], ['deep water', 3, 1, 0.2]] as const) test(`from ${where}: in over the rail and out again without a jump, the boat heeling under the weight`, () => {
  const out = outing(lake(depth), [], side);
  const { simulation, boating } = out;
  let before: BodyPose = simulation.body();
  let farthest = 0;
  let heeled = 0;
  let deepest = 0;
  let steps = 0;
  let lowestRail = Infinity;
  const watch = (): void => {
    const body = simulation.body();
    farthest = Math.max(farthest, ...JOINTS.map((joint) => distanceBetween(body[joint], before[joint])));
    before = body;
    const boat = boating.boats()[0]!;
    const hull = hullPlaced(boat);
    heeled = Math.max(heeled, Math.abs(boat.roll.at));
    for (const along of [-1.4, 0, 1.4]) for (const across of [-1, 1]) lowestRail = Math.min(lowestRail, Math.hypot(...placedPoint(hull, [across * halfBeamAt(along), sheerAt(along), along])) - SEA);
    if (steps++ % 10 || !boating.isCrossing()) return;
    for (const { at } of handSkin(simulation)) {
      const [x, y, z] = placedInside(hull, at);
      if (Math.abs(z) < 1.5) deepest = Math.max(deepest, Math.min(0.038 - Math.abs(Math.abs(x) - halfBeamAt(z) + 0.008), 0.017 - Math.abs(y - sheerAt(z) - 0.003)));
    }
  };
  assert.ok(simulation.stepAboard());
  const tookIn = settled(out, true, watch);
  assert.ok(tookIn > 4 && tookIn < 15, `getting in took ${tookIn} s`);
  assert.ok(simulation.stepAboard());
  settled(out, false, watch);
  assert.ok(farthest < most, `a joint jumped ${farthest} m in one step`);
  assert.ok(heeled > 0.05 && heeled < 0.5, `the boat heeled ${heeled} radians`);
  assert.ok(lowestRail > 0, `the rail went ${-lowestRail} m under`);
  assert.ok(deepest < 0.012, `a hand sinks ${deepest * 1000} mm into the rail`);
  const { beside } = overHull(boating.boats()[0]!, simulation.walker().position);
  assert.ok(beside > 0 && beside < BOARDING.reach, `${beside} m from the hull`);
});

test('from behind the stern or before the bow the being goes round the hull to get in', () => {
  for (const [across, along] of [[0, -3.1], [0.2, 3.4], [-1.6, -2]] as const) {
    const ground = lake(0.6);
    const boating = createBoating([MOORING], ground, []);
    const simulation = createSimulation(ground, normalize([across, along, SEA]), PORT_WARD, undefined, boating);
    const row = (oars: OarCommands, seconds: number): void => {
      for (let t = 0; t < seconds; t += STEP) simulation.step({ ...steerIntent(STILL, BOW, simulation.walker()), oars }, STEP);
    };
    row(pull(0, 0), 0.3);
    assert.ok(simulation.stepAboard());
    settled({ simulation, boating, row }, true);
  }
});

test('getting out ends the way he faces, however the boat lies to the shore: he never spins round once he stands', () => {
  const DEGREE = Math.PI / 180;
  const facingOf = (simulation: Simulation): Vec3 => normalize(tangentPart(frameOf(simulation.body(), 'pelvis').forward, normalize(simulation.body().pelvis)));
  const turnBetween = (from: Vec3, to: Vec3): number => Math.acos(Math.min(1, dot(from, to))) / DEGREE;
  for (const depth of [0.05, 0.6, 1.6]) {
    for (const heading of [0, 70, 180, 250]) {
      for (const side of [1, -1] as const) {
        const bow = rotateAround(BOW, UP, heading * DEGREE);
        const port = cross(UP, bow);
        const shore: Ground = { under: (direction) => ({ radius: SEA - depth + Math.max(-1, Math.min(1, direction[1] * SEA * 0.2)) }), sea: SEA };
        const boating = createBoating([{ up: UP, bow }], shore, []);
        const simulation = createSimulation(shore, normalize(add(scale(UP, SEA), scale(port, side * 1.4))), scale(port, -side), undefined, boating);
        const row = (oars: OarCommands, seconds: number): void => {
          for (let t = 0; t < seconds; t += STEP) simulation.step({ forward: 0, turn: 0, oars }, STEP);
        };
        row(pull(0, 0), 0.3);
        assert.ok(simulation.stepAboard());
        settled({ simulation, boating, row }, true);
        row(pull(0, 0), 1.6);
        assert.ok(simulation.stepAboard());
        settled({ simulation, boating, row }, false);
        const name = `${depth} m deep, bow at ${heading}, side ${side}`;
        const stood = facingOf(simulation);
        assert.ok(turnBetween(stood, simulation.walker().forward) < 5, `${name}: he is taken to face ${turnBetween(stood, simulation.walker().forward).toFixed(0)} degrees away from where his body does`);
        for (let t = 0; t < 2; t += STEP) {
          row(pull(0, 0), STEP / 2);
          assert.ok(turnBetween(stood, facingOf(simulation)) < 8, `${name}: turned ${turnBetween(stood, facingOf(simulation)).toFixed(0)} degrees on his own, ${t.toFixed(2)} s after getting out`);
        }
      }
    }
  }
});

test('a boat left moving glides on, slows to the pace of the breeze, and can be boarded again', () => {
  const { simulation, boating, row } = aboard();
  row(BOTH, 8);
  assert.ok(simulation.stepAboard());
  const left = boating.boats()[0]!.up;
  row(pull(0, 0), 30);
  const boat = boating.boats()[0]!;
  assert.ok(distanceBetween(boat.up, left) * SEA > 1, 'it stopped dead');
  assert.ok(length(boat.velocity) < 0.5, `it still runs at ${length(boat.velocity)} m/s`);
  assert.ok(boating.nearest(boat.up) === boat && boating.inReach(scale(boat.up, SEA)));
});

test('the water never comes in: the open hull stays above the sea while rowing hard and turning', () => {
  const { boating, row } = aboard();
  let lowest = Infinity;
  row(pull(1, 0.2, { hard: true }), 10, () => {
    const hull = hullPlaced(boating.boats()[0]!);
    for (const along of [-1.5, 0, 1.4]) for (const across of [-1, 1]) lowest = Math.min(lowest, Math.hypot(...placedPoint(hull, [across * insideAt(along, ROWBOAT.floorAbove) * 0.95, ROWBOAT.floorAbove, along])) - SEA);
  });
  assert.ok(lowest > 0, `the floor went ${-lowest} m under`);
});

test('the oar on the left of the picture answers the left keys, and a turning camera never swaps them mid stroke', () => {
  const hands = createRowingHands();
  const left: HandsCommand = { ...HANDS_STILL, left: 1 };
  const astern = scale(BOW, -1);
  hands.oars(HANDS_STILL, BOW, BOW);
  assert.equal(hands.oars(left, BOW, BOW)[PORT].pull, 1);
  assert.equal(hands.oars(left, astern, BOW)[PORT].pull, 1);
  hands.oars(HANDS_STILL, astern, BOW);
  assert.equal(hands.oars(left, astern, BOW)[STARBOARD].pull, 1);
  assert.deepEqual(handsFrom(1, 1, -1), { left: 1, right: 0 });
});

test('the help shows beside a boat and fades once the rowing is under way', () => {
  const hint = createBoatHint();
  assert.equal(hint.step({ isAboard: false, isInReach: false }, STEP), 'none');
  assert.equal(hint.step({ isAboard: false, isInReach: true }, STEP), 'board');
  assert.equal(hint.step({ isAboard: true, isInReach: false }, STEP), 'row');
  assert.equal(hint.step({ isAboard: true, isInReach: false }, 60), 'none');
});

test('in first person the eyes go with the rower and face the stern', () => {
  const { simulation } = aboard();
  const eyes = createRowersEyes();
  const rower = { walker: simulation.walker(), head: simulation.body().head, isAboard: true };
  assert.ok(dot(eyes.facing(rower, 0.4, true), rower.walker.forward) < -0.99 || dot(eyes.facing(rower, 0, false), rower.walker.forward) < -0.99);
  assert.ok(distanceBetween(scale(normalize(eyes.standing(rower, 1)), Math.hypot(...rower.head)), rower.head) < 0.01);
});

test('every boat packs a hull and two oars, each a true turn and a place on the water', () => {
  const { boating } = outing();
  const rows = boating.pack(1, new Float32Array(ROWS_PER_BOAT * BOAT_ROW_FLOATS));
  for (let row = 0; row < ROWS_PER_BOAT; row++) {
    const turn = rows.subarray(row * BOAT_ROW_FLOATS, row * BOAT_ROW_FLOATS + 4);
    const at = rows.subarray(row * BOAT_ROW_FLOATS + 4, row * BOAT_ROW_FLOATS + 7);
    assert.ok(Math.abs(Math.hypot(...turn) - 1) < 1e-5);
    assert.ok(Math.abs(Math.hypot(...at) - SEA) < 1);
  }
});

const RIVER = { half: 4, runs: 1.2, falls: 6, leapsAt: 40 } as const;
const riverAt = (position: Vec3): FloatingWater | undefined => {
  const up = normalize(position);
  if (Math.abs(up[0] * SEA) > RIVER.half) return undefined;
  return { radius: SEA - (up[1] * SEA > RIVER.leapsAt ? RIVER.falls : 0), runs: scale(normalize(tangentPart(BOW, up)), RIVER.runs) };
};
const riverLand: Ground = {
  under: (direction) => ({ radius: SEA - (direction[1] * SEA > RIVER.leapsAt ? RIVER.falls : 0) + Math.max(-1, Math.min(1.5, (Math.abs(direction[0] * SEA) - RIVER.half) * 0.5)) }),
  flowAt: riverAt,
};
const onBank: Mooring = { up: normalize([RIVER.half + 0.9, 0, SEA]), bow: normalize([SEA, 0, -(RIVER.half + 0.9)]) };
const driftFor = (boating: Boating, seconds: number, each: () => void = () => undefined): void => {
  for (let t = 0; t < seconds; t += STEP) {
    boating.drift(t, STEP);
    each();
  }
};

test('a boat waits beached on the bank until somebody pushes it, and then the river carries it off', () => {
  const boating = createBoating([onBank], flowingWorld(() => riverLand), []);
  const [beached] = boating.boats();
  assert.ok(beached!.heave.at > 0.1 && beached!.pitch.at > 0.02, 'the bow does not lie on the bank');
  driftFor(boating, 20);
  assert.equal(boating.boats()[0], beached, 'the boat left by itself');
  const behind = scale(normalize([RIVER.half + 3.5, 0, SEA]), SEA);
  for (let push = 0; push < 90; push++) {
    boating.nudge({ position: behind, forward: normalize([-1, 0, 0]), speed: 1.2 });
    driftFor(boating, STEP);
  }
  driftFor(boating, 25);
  const boat = boating.boats()[0]!;
  assert.ok(boat.up[1] * SEA > 12, `the river carried it only ${(boat.up[1] * SEA).toFixed(1)} m`);
  assert.ok(dot(boat.velocity, BOW) < RIVER.runs * 1.1, 'it runs faster than the water');
});

test('a boat that comes to a fall goes down with the water and floats on below it', () => {
  const boating = createBoating([{ up: normalize([0, 30, SEA]), bow: BOW }], flowingWorld(() => riverLand), []);
  boating.nudge({ position: scale(normalize([0, 27.4, SEA]), SEA), forward: BOW, speed: 1.2 });
  let fastest = 0;
  driftFor(boating, 25, () => {
    fastest = Math.max(fastest, boating.boats()[0]!.sinking);
  });
  const boat = boating.boats()[0]!;
  assert.ok(Math.abs(boat.radius - (SEA - RIVER.falls)) < 0.01, 'it did not come down');
  assert.ok(fastest > 5, 'it was set down instead of falling');
  assert.ok(Math.abs(boat.heave.at) < 0.3 && [...boat.velocity, boat.yawRate].every(Number.isFinite));
});

test('a drifting boat asks the water only a few times a step, and a resting one never', () => {
  let asked = 0;
  const counted: Ground = { ...riverLand, flowAt: (position) => {
    asked++;
    return riverAt(position);
  } };
  const boating = createBoating(Array.from({ length: 24 }, (_, index) => ({ up: normalize([0, -index * 9, SEA]), bow: BOW })), flowingWorld(() => counted), []);
  asked = 0;
  driftFor(boating, 1);
  assert.equal(asked, 0);
  boating.boats().forEach(({ up }) => boating.nudge({ position: scale(normalize([up[0], up[1] - 2.6 / SEA, up[2]]), SEA), forward: BOW, speed: 1.2 }));
  driftFor(boating, 2);
  assert.ok(asked > 0 && asked / 24 / Math.round(2 / STEP) < 8, `${(asked / 24 / Math.round(2 / STEP)).toFixed(1)} times for each boat and step`);
});

test('whoever stands in a river breaks its current into ring after ring, and in still water makes none', () => {
  const ringsAround = (flowAt: Ground['flowAt']): number => {
    const simulation = createSimulation({ under: () => ({ radius: SEA - 0.35 }), sea: SEA, ...(flowAt && { flowAt }) }, UP);
    for (let step = 0; step < 8 / STEP; step++) simulation.step(steerIntent(STILL, simulation.walker().forward, simulation.walker()), STEP);
    return simulation.ripples.at(simulation.seconds()).filter(({ strength }) => strength > 0.5).length;
  };
  assert.ok(ringsAround(riverAt) >= 6);
  assert.equal(ringsAround(undefined), 0);
});
