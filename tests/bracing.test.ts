/** @central A hand that keeps him from falling. On ground so steep that his knees cannot agree, the hand on the high side goes out to it and stays on one point; on gentler ground no hand is asked for. A wall within easy reach takes the hand on its side, whatever it is and however it stands, and where walls stand on both sides each hand takes its own. While he walks on a slope the hand steps on from place to place, and it leaves walls that stand upright to the hand that strokes them. On every one of the GROUNDS the arm keeps within what an arm can do and well away from its ends, does not cut through the wall on its way, does not shake, does not leap, and what bears lies on the land and not in it. Add new ground to GROUNDS: all of it is held to the same limits. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type BodyPose, LIMB, sideSign, SIDES, type Side } from '../src/engine/body/anatomy.ts';
import { ARM_RANGE, ARM_TURNS, armExcess, armTurns } from '../src/engine/body/arm-joints.ts';
import { frameOf, toLocal } from '../src/engine/body/frames.ts';
import type { HandsPose } from '../src/engine/body/hands.ts';
import { add, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/vec3.ts';
import { BRACING, type Bracing, type BracingMeasures, costOf, createBracing, kneesApart, leanOnto, legStrain, type SearchFrom, searchFor } from '../src/engine/physics/bracing.ts';
import { createSimulation } from '../src/engine/physics/simulation.ts';
import { createFeel, solidIn } from '../src/engine/physics/surface.ts';
import { squeezeOf } from '../src/engine/physics/tight-places.ts';
import { createTouching, type HeldTouch } from '../src/engine/physics/touching.ts';
import { createBrushing } from '../src/engine/physics/brushing.ts';
import { createFending } from '../src/engine/physics/fending.ts';
import { type Ground as Land, PACES } from '../src/engine/physics/walker.ts';
import { EAST, type Local, ORIGIN, shapedTerrain } from './support/terrains.ts';

const TICK = 1 / 60;
const TICKS = 360;
const SETTLED = 100;
const TURNED_SIDE_ON = 200;
const FROM_THE_START = 3;
const DEGREE = Math.PI / 180;
const MOST = { strays: 0.002, misses: 0.1, meanMiss: 0.07, handMoves: 0.13, sinks: 0.06, shakes: 2, beyondRange: 1, wrung: 0.45, sideways: 20, cutsThrough: 0.08, lookups: 320 } as const;
const FINELY = 0.005;
const WRUNG_FROM = 0.65;
const SHAKE = { leastTurn: 4 * DEGREE, reversal: 0.5 } as const;

type Shape = (at: Local) => number;

const acrossSlope = (degrees: number): Shape => ({ north }) => north * Math.tan(degrees * DEGREE);
const between = (metres: number): Shape => ({ north }) => (Math.abs(north) > metres / 2 ? 6 : 0);

const facing = (degrees: number, metres = 0.42): Shape => ({ east, north }) => (east * Math.sin(degrees * DEGREE) + north * Math.cos(degrees * DEGREE) > metres ? 5 : 0);

interface Ground {
  readonly shape: Shape;
  readonly braces: readonly Side[];
  readonly bracesWalking: boolean;
  readonly settled?: number;
}

const GROUNDS: Readonly<Record<string, Ground>> = {
  'a slope of 45 degrees': { shape: acrossSlope(45), braces: ['R'], bracesWalking: true },
  'a slope of 50 degrees': { shape: acrossSlope(50), braces: ['R'], bracesWalking: true },
  'a slope that falls to the other side': { shape: ({ north }) => -north * Math.tan(48 * DEGREE), braces: ['L'], bracesWalking: true },
  'a slope under a cliff': { shape: ({ north }) => (north > 0.45 ? 6 : north * Math.tan(30 * DEGREE)), braces: ['R'], bracesWalking: false },
  'a steep way down beside a cliff': { shape: ({ east, north }) => -east * 0.84 + (north < -0.45 ? 5 : 0), braces: ['L'], bracesWalking: false, settled: TURNED_SIDE_ON },
  'uneven steep ground': { shape: ({ east, north }) => north * 0.9 + 0.15 * Math.sin(east * 3) + 0.1 * Math.sin(north * 5 + east * 7), braces: ['R'], bracesWalking: true },
  'a narrow way between walls': { shape: between(0.75), braces: ['L', 'R'], bracesWalking: false },
  'a way hardly wider than the shoulders': { shape: between(0.6), braces: ['L', 'R'], bracesWalking: false },
  'a crooked way between walls': { shape: ({ east, north }) => (Math.abs(north - 0.12 * Math.sin(east * 1.3)) > 0.4 + 0.05 * Math.sin(east * 4) ? 6 : 0), braces: ['L', 'R'], bracesWalking: false },
  'a slope of 30 degrees': { shape: acrossSlope(30), braces: [], bracesWalking: false },
  'level ground': { shape: () => 0, braces: [], bracesWalking: false },
  'level ground beside one wall': { shape: facing(0), braces: ['R'], bracesWalking: false },
  'level ground beside one wall to the left': { shape: facing(180), braces: ['L'], bracesWalking: false },
  'level ground before a wall met at a slant': { shape: facing(60), braces: ['R'], bracesWalking: false },
  'level ground before a wall met face on': { shape: facing(90), braces: ['L', 'R'], bracesWalking: false },
  'the corner of two walls': { shape: ({ east, north }) => (north > 0.45 || east > 0.5 ? 5 : 0), braces: ['L', 'R'], bracesWalking: false },
  'level ground beside a trunk': { shape: ({ east, north }) => (Math.hypot(east - 0.05, north - 0.75) < 0.3 ? 5 : 0), braces: ['R'], bracesWalking: false },
  'level ground beside a square pillar': { shape: ({ east, north }) => (Math.max(Math.abs(east), Math.abs(north - 0.6)) < 0.18 ? 5 : 0), braces: ['R'], bracesWalking: false },
  'level ground beside ragged rock': { shape: ({ east, north }) => (north > 0.45 + 0.07 * Math.sin(east * 9) ? 5 : 0), braces: ['R'], bracesWalking: false },
  'level ground beside a wall that leans away': { shape: ({ north }) => Math.max(0, north - 0.3) * 6, braces: ['R'], bracesWalking: false },
  'level ground beside a wall as high as the ribs': { shape: ({ north }) => (north > 0.42 ? 1.15 : 0), braces: ['R'], bracesWalking: false },
  'level ground beside a parapet': { shape: ({ north }) => (north > 0.42 ? 0.9 : 0), braces: ['R'], bracesWalking: false },
  'level ground beside a wall out of easy reach': { shape: facing(0, 0.8), braces: [], bracesWalking: false },
  'a wide way between walls': { shape: between(1.3), braces: [], bracesWalking: false },
};

interface Frame {
  readonly body: BodyPose;
  readonly hands: HandsPose;
  readonly held: Readonly<Record<Side, HeldTouch | null>>;
}

function stepping(land: Land, bracing: Bracing, sources: readonly Bracing[]): (forward: number) => Frame {
  const touching = createTouching([createFending(), ...sources, createBrushing()]);
  const simulation = createSimulation(land, ORIGIN, EAST, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, bracing, touching);
  return (forward) => {
    simulation.step({ forward, turn: 0 }, TICK);
    return { body: simulation.body(), hands: simulation.hands(), held: { L: touching.held('handL'), R: touching.held('handR') } };
  };
}

function filmed(shape: Shape, forward: number): readonly Frame[] {
  const bracing = createBracing();
  const step = stepping(shapedTerrain(shape), bracing, [bracing]);
  return Array.from({ length: TICKS }, () => step(forward)).slice(FROM_THE_START);
}

const bearing = ({ held }: Frame, side: Side): HeldTouch | null => {
  const touch = held[side];
  return touch && touch.purpose === 'brace' && touch.press > 0 && touch.share >= 1 && !touch.isStepping ? touch : null;
};

const handBesideShoulder = ({ body }: Frame, side: Side): Vec3 => sub(body[`wrist${side}`], body[`shoulder${side}`]);

const fromTheChest = ({ body }: Frame, side: Side): readonly Vec3[] => {
  const chest = frameOf(body, 'chest');
  return ([['shoulder', 'elbow'], ['elbow', 'wrist'], ['wrist', 'hand']] as const).map(([from, to]) => toLocal(chest, normalize(sub(body[`${to}${side}`], body[`${from}${side}`]))));
};

function depthIn(shape: Shape, point: Vec3, waysOut: readonly Vec3[]): number {
  const isSolid = solidIn(shapedTerrain(shape));
  let metres = 0;
  while (metres < 1 && waysOut.every((way) => isSolid(add(point, scale(way, metres))))) metres += FINELY;
  return metres;
}

function wrungBy({ body, hands }: Frame, side: Side): number {
  const turns = armTurns(body, side, hands[side].palm);
  return ARM_TURNS.reduce((sum, turn) => sum + Math.max(0, turns[turn] / ARM_RANGE[turn][turns[turn] < 0 ? 0 : 1] - WRUNG_FROM) ** 2, 0);
}

function shakesOf(film: readonly Frame[], side: Side): number {
  const bones = film.map((frame) => fromTheChest(frame, side));
  return bones.slice(2).filter((after, index) => after.some((bone, which) => {
    const [there, back] = [sub(bones[index + 1]![which]!, bones[index]![which]!), sub(bone, bones[index + 1]![which]!)];
    return length(there) > SHAKE.leastTurn && length(back) > SHAKE.leastTurn && dot(there, back) < -SHAKE.reversal * length(there) * length(back);
  })).length;
}

for (const [name, { shape, braces, bracesWalking, settled = SETTLED }] of Object.entries(GROUNDS)) {
  const standing = filmed(shape, 0);
  const walking = filmed(shape, PACES.walk);

  test(`standing on ${name}, ${braces.length === 0 ? 'no hand is asked for' : 'the right hand is out and stays where it is'}`, () => {
    SIDES.forEach((side) => {
      const touches = standing.slice(settled).map((frame) => bearing(frame, side));
      if (!braces.includes(side)) return assert.ok(touches.every((touch) => touch === null), `the ${side} hand went out`);
      assert.ok(touches.every((touch) => touch !== null), `the ${side} hand let go`);
      const places = touches.flatMap((touch) => (touch ? [touch] : []));
      assert.ok(Math.max(...places.map(({ at }) => distanceBetween(at, places[0]!.at))) < MOST.strays, 'it moved to another place');
      assert.ok(places.reduce((sum, { miss }) => sum + miss, 0) / places.length < MOST.meanMiss, 'the palm does not reach the place it bears on');
    });
  });

  test(`walking on ${name}, a hand ${bracesWalking ? 'steps from place to place' : 'is never planted'}`, () => {
    const places = SIDES.flatMap((side) => walking.map((frame) => bearing(frame, side)?.at ?? null)).filter((at) => at !== null);
    const steps = places.filter((at, index) => index > 0 && distanceBetween(at, places[index - 1]!) > MOST.strays).length;
    if (bracesWalking) assert.ok(steps >= 1, `${steps} steps`);
    else assert.equal(places.length, 0);
  });

  test(`on ${name} no bracing arm shakes, leaps or is wrung`, () => {
    [standing, walking].forEach((film) => SIDES.forEach((side) => {
      const out = film.filter(({ held }) => held[side]?.purpose === 'brace');
      if (out.length === 0) return;
      const shakes = shakesOf(film, side);
      assert.ok(shakes <= MOST.shakes, `the ${side} arm shook ${shakes} times`);
      const leap = Math.max(...film.slice(1).map((frame, index) => distanceBetween(handBesideShoulder(frame, side), handBesideShoulder(film[index]!, side))));
      assert.ok(leap < MOST.handMoves, `the ${side} hand leapt ${leap.toFixed(3)} m`);
      out.filter(({ held }) => held[side]!.share >= 1).forEach(({ body, hands }) => {
        const excess = armExcess(armTurns(body, side, hands[side].palm));
        assert.ok(excess.degrees < MOST.beyondRange, `${excess.turn} is ${excess.degrees.toFixed(1)} degrees beyond its range`);
      });
    }));
  });

  if (braces.length > 0) test(`standing on ${name} the arm is at ease where it bears, does not cut through the wall on its way there and keeps to its own side`, () => {
    standing.forEach((frame) => SIDES.forEach((side) => {
      const touch = frame.held[side];
      if (touch?.purpose !== 'brace') return;
      const inward = normalize(tangentPart(sub(frame.body.chest, touch.at), normalize(touch.at)));
      const deepest = Math.max(...(['elbow', 'wrist', 'hand'] as const).map((joint) => depthIn(shape, frame.body[`${joint}${side}`], [touch.normal, inward])));
      assert.ok(deepest < MOST.cutsThrough, `the ${side} arm goes ${(deepest * 100).toFixed(1)} cm through the wall`);
      const elbowOut = toLocal(frameOf(frame.body, 'chest'), sub(frame.body[`elbow${side}`], frame.body.chest))[0] * sideSign(side);
      assert.ok(elbowOut > 0, `the ${side} elbow crosses the body`);
    }));
    standing.slice(settled).forEach((frame) => braces.forEach((side) => assert.ok(wrungBy(frame, side) < MOST.wrung, `the ${side} arm is wrung by ${wrungBy(frame, side).toFixed(2)}`)));
    standing.slice(settled).forEach(({ body, hands }) => braces.forEach((side) => {
      const sideways = Math.abs(armTurns(body, side, hands[side].palm).toThumb) * (180 / Math.PI);
      assert.ok(sideways < MOST.sideways, `the ${side} wrist is bent ${sideways.toFixed(0)} degrees sideways`);
    }));
  });

  test(`a hand that bears on ${name} lies on the land and not in it`, () => {
    [standing, walking].flat().forEach((frame) => SIDES.forEach((side) => {
      const touch = bearing(frame, side);
      if (!touch) return;
      const under = Math.min(...(['wrist', 'hand'] as const).map((joint) => dot(sub(frame.body[`${joint}${side}`], touch.at), touch.normal)));
      assert.ok(under > -MOST.sinks, `the ${side} hand is ${(-under * 100).toFixed(1)} cm under the surface`);
    }));
  });
}

test('the strain of the legs grows with the slope and is the same whichever way he faces it', () => {
  const strainOn = (degrees: number, forward: Vec3): number => legStrain({ position: scale(ORIGIN, 420), forward }, shapedTerrain(acrossSlope(degrees))).strain;
  const strains = [0, 15, 30, 45, 55].map((degrees) => strainOn(degrees, EAST));
  assert.ok(strains.every((strain, index) => index === 0 || strain > strains[index - 1]!), strains.map((strain) => strain.toFixed(1)).join(' '));
  assert.ok(Math.abs(strainOn(45, EAST) - strainOn(45, [0, 1, 0])) < 1);
  assert.equal(kneesApart(0), 0);
});

test('a wall within easy reach asks for the hand beside it, two walls together ask for both', () => {
  assert.deepEqual(squeezeOf({ L: 0.35, R: 0.35 }), { L: 1, R: 1 });
  assert.deepEqual(squeezeOf({ L: Infinity, R: 0.7 }), { L: 0, R: 0 });
  const beside = squeezeOf({ L: Infinity, R: 0.2 });
  assert.ok(beside.R === 1 && beside.L === 0);
});

const FLOATING: readonly SearchFrom[] = [
  { root: [0, 0, 0], frame: { right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, 1] }, outward: 1, speed: 0, measures: BRACING },
  { root: [0, 0, 0], frame: { right: [0, 1, 0], up: [0, 0, 1], forward: [1, 0, 0] }, outward: 1, speed: 0, measures: BRACING },
  { root: [0, 0, 0], frame: { right: [0, 0, -1], up: [0, -1, 0], forward: [-1, 0, 0] }, outward: 1, speed: 0, measures: BRACING },
];

test('a limb finds the same hold whichever way up it is, so a floating body can use the search', () => {
  const looks: readonly Vec3[] = [[1, 0, 0], [0.9, -0.3, 0.3], [0.7, -0.5, 0.5]].map((look) => normalize(look as unknown as Vec3));
  const costs = FLOATING.map((from) => {
    const feel = createFeel((point) => dot(point, from.frame.right) > 0.4);
    const found = searchFor(from, looks, feel);
    assert.ok(found, 'nothing was found');
    assert.ok(Math.abs(costOf(from, found) - found.cost) < 1e-9);
    return found.cost;
  });
  assert.ok(Math.max(...costs) - Math.min(...costs) < 1e-3, costs.join(' '));
});

test('he leans toward a hold just out of easy reach, never away from it and never past his limit', () => {
  const [from] = FLOATING as readonly [SearchFrom, ...SearchFrom[]];
  const leans = [0.2, 0.4, 0.6, 0.8, 1.2].map((out) => leanOnto(from, [out, 0, 0])[0]);
  assert.ok(leans.every((lean, index) => lean >= 0 && (index === 0 || lean >= leans[index - 1]!)), leans.join(' '));
  assert.equal(leans[0], 0);
  assert.ok(leans.at(-1)! < LIMB.shoulderHalfWidth * 2);
});

test('looking for a hold and keeping it asks the land only a few times a step', () => {
  const lookups = (isBracing: boolean): number => {
    let count = 0;
    const terrain = shapedTerrain(acrossSlope(45));
    const counted = { ...terrain, under: (direction: Vec3) => (count++, terrain.under(direction)) };
    const bracing = createBracing();
    const step = stepping(counted, isBracing ? bracing : { ...bracing, stand: () => null }, isBracing ? [bracing] : []);
    Array.from({ length: TICKS }, () => step(0));
    return count / TICKS;
  };
  const more = lookups(true) - lookups(false);
  assert.ok(more < MOST.lookups, `${more.toFixed(0)} more lookups a step than without a hand`);
});

test('what is solid is told by the land itself', () => {
  const isSolid = solidIn(shapedTerrain(() => 0));
  assert.ok(isSolid(scale(ORIGIN, 419.9)) && !isSolid(scale(ORIGIN, 420.1)));
});

test('every body braces by its own measures', () => {
  const beside = (measures: BracingMeasures, metres: number): boolean => {
    const bracing = createBracing(measures);
    const step = stepping(shapedTerrain(facing(0, metres)), bracing, [bracing]);
    return Array.from({ length: TICKS }, () => step(0)).some((frame) => bearing(frame, 'R') !== null);
  };
  const unwilling: BracingMeasures = { ...BRACING, squeeze: { calls: 2, eases: 2 } };
  assert.ok(beside(BRACING, 0.42));
  assert.ok(!beside(unwilling, 0.42));
  assert.ok(beside(BRACING, 0.42), 'the measures of one body changed another');
});
