/** @central A giant's foot presses the ground the way the being's does, at its own scale: the print has the shape of that very foot, is deepest where the foot stands, pushes up a rim, sinks in smoothly, slowly fills, and can be walked through. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GIANT, LEG_NAMES } from '../src/engine/life/giant/plan.ts';
import { giantBone, parseGiant } from '../src/engine/life/giant/rig.ts';
import { add, cross, distanceBetween, length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { createGiants } from '../src/engine/physics/giants.ts';
import { createRippleField } from '../src/engine/physics/ripples.ts';
import { createSimulation, planetGround } from '../src/engine/physics/simulation.ts';
import { createTrodden, giantPrintIn, printStrength } from '../src/engine/physics/trodden.ts';
import { GIANT_PRINT, GIANT_SOLES, type GiantPrint, giantPrintsIn, nearPrint, pressedBy, pressedByAll, soleSquared } from '../src/engine/world/giant-print.ts';
import { WORLD_SEED } from '../src/engine/world/index.ts';
import { buildPlanet, surfaceRadius } from '../src/engine/world/planet.ts';

const asset = parseGiant(readFileSync('assets/giant.bin'));
const planet = buildPlanet(WORLD_SEED);
const STEP = 1 / 60;
const still = (): Vec3 => [0, 0, 0];
const SKIN_BYTES = 24;
const vertices = new DataView(asset.vertices.buffer, asset.vertices.byteOffset, asset.vertices.byteLength);
const skin = Array.from({ length: asset.vertices.length / SKIN_BYTES }, (_, index) => ({
  at: [0, 2, 4].map((offset) => vertices.getInt16(index * SKIN_BYTES + offset, true) / 32767) as unknown as Vec3,
  bone: vertices.getUint8(index * SKIN_BYTES + 16),
}));
const print = (sole: GiantPrint['sole'], more: Partial<GiantPrint> = {}): GiantPrint => ({ at: [0, 430, 0], forward: [1, 0, 0], sole, depth: 0.76, rim: 1, ...more });

function walkedFor(seconds: number, trodden = createTrodden()): { readonly trodden: typeof trodden; readonly giants: ReturnType<typeof createGiants> } {
  const giants = createGiants(asset, planet, [0, 1, 0], createRippleField());
  for (let step = 0; step < seconds / STEP; step++) giants.step(STEP, step * STEP, still, []);
  trodden.step(giants.each, giants.each[0]!.middle());
  return { trodden, giants };
}

test('each print covers the whole sole of its own foot and little more', () => {
  for (const leg of LEG_NAMES) {
    const toe = giantBone(asset, `${leg} toe`);
    const lowest = asset.bones[toe]!.at[1] + 0.012;
    const sole = skin.filter(({ at, bone }) => at[1] < lowest && (bone === toe || bone === toe - 1));
    assert.ok(sole.length > 20, `${leg} has no sole`);
    const covered = sole.filter(({ at }) => soleSquared(leg, at[2] - asset.bones[toe]!.at[2], at[0] - asset.bones[toe]!.at[0]) < 1);
    assert.ok(covered.length / sole.length > 0.97, `${leg}: only ${covered.length} of ${sole.length} points of the sole are inside its print`);
    assert.ok(GIANT_SOLES[leg].every(([fromX, fromZ, toX, toZ, wide]) => Math.max(Math.hypot(fromX, fromZ + GIANT_PRINT.centreBehind), Math.hypot(toX, toZ + GIANT_PRINT.centreBehind)) + wide < GIANT_PRINT.reach));
  }
});

test('a print is a hole with a pushed-up rim, and overlapping prints never dig deeper than the deepest', () => {
  const one = print('fore left');
  const spots = Array.from({ length: 1600 }, (_, index): Vec3 => [((index % 40) - 25) * 0.25, 430, (Math.floor(index / 40) - 20) * 0.25]);
  const heights = spots.map((spot) => pressedBy(one, spot, GIANT.height));
  assert.ok(Math.min(...heights) < -0.7);
  assert.ok(Math.max(...heights) > 0.08);
  assert.ok(Math.min(...spots.map((spot) => pressedByAll([one, print('hind left')], spot, GIANT.height))) >= -0.76);
  assert.ok(spots.every((spot) => pressedBy({ ...one, rim: 0 }, spot, GIANT.height) <= 0));
});

test('snow gives way more than sand, sand more than grass, and rock not at all', () => {
  const depths = (['snow', 'sand', 'grass', 'gravel', 'rock'] as const).map((kind) => giantPrintIn(kind).depth);
  depths.slice(1).forEach((depth, index) => assert.ok(depth < depths[index]!));
  assert.equal(depths.at(-1), 0);
});

test('a print fills in without a step and is gone before it is forgotten', () => {
  for (let age = 0; age < 600; age += 0.5) assert.ok(printStrength(age) - printStrength(age + 0.5) >= 0 && printStrength(age) - printStrength(age + 0.5) < 0.005);
  assert.ok(printStrength(120) > 0.4);
  assert.equal(printStrength(600), 0);
});

test('the sole and the ground under it sink together, with no jump on the way', () => {
  const { giants } = walkedFor(1);
  const [giant] = giants.each;
  let before = LEG_NAMES.map((leg) => giant!.footfall(leg, giant!.lastStep(leg)));
  for (let step = 0; step < 900; step++) {
    giants.step(STEP, step * STEP, still, [giant!.middle()]);
    const now = LEG_NAMES.map((leg) => giant!.footfall(leg, giant!.lastStep(leg)));
    now.forEach(({ at, print: soft, pressed, liftedFor }, index) => {
      const was = before[index]!;
      if (distanceBetween(at, was.at) < 1e-6) assert.ok((pressed - was.pressed) * soft.depth < 0.04 && pressed >= was.pressed);
      const toe = giant!.placed()!.places[giantBone(asset, `${LEG_NAMES[index]} toe`)]!;
      if (liftedFor > 0 || pressed <= 0) return;
      const standsAt = length(at) - soft.depth * pressed + GIANT.standsBelowToe[LEG_NAMES[index]!] * GIANT.height;
      assert.ok(Math.abs(length(toe) - standsAt) < 1e-6, `${LEG_NAMES[index]} floats over its print`);
    });
    before = now;
  }
});

test('a picture gets the nearest prints, and the farthest of them have already faded', () => {
  const { trodden } = walkedFor(3);
  const deepest = trodden.prints().reduce((most, one) => (one.depth > most.depth ? one : most));
  const packed = trodden.shown([deepest.at]);
  assert.equal(giantPrintsIn(packed), GIANT_PRINT.shown);
  const depths = Array.from({ length: GIANT_PRINT.shown }, (_, index) => packed[GIANT_PRINT.headerFloats + index * GIANT_PRINT.floats + 3]!);
  assert.ok(Math.max(...depths) > 0.4);
  assert.ok(depths.at(-1)! < 0.1);
});

test('the being walks down into the deepest print and out of the other side', () => {
  const { trodden, giants } = walkedFor(2);
  const { at, forward, depth } = trodden.prints().reduce((most, one) => (one.depth > most.depth ? one : most));
  const across = normalize(cross(forward, normalize(at)));
  trodden.step(giants.each, at);
  const feet = createSimulation(planetGround(planet, undefined, undefined, undefined, trodden), normalize(add(at, scale(across, 5))), scale(across, -1));
  const sunk = (): number => surfaceRadius(planet, normalize(feet.walker().position)) - length(feet.walker().position);
  let deepest = 0;
  for (let step = 0; step < 20 / STEP && (deepest < depth * 0.3 || sunk() > 0.05); step++) {
    feet.step({ forward: 1, turn: 0 }, STEP);
    deepest = Math.max(deepest, sunk());
  }
  assert.ok(deepest > depth * 0.3, `the being stayed on top of a print ${depth.toFixed(2)} m deep`);
  assert.ok(sunk() <= 0.05, 'the being never came out again');
});

test('the quick look at a print keeps every place its sole can reach, on any relief, and drops what lies far off', () => {
  const height = 30;
  const one = print('fore left');
  const up = normalize(one.at);
  const across = cross(one.forward, up);
  const reach = GIANT_PRINT.reach * height;
  for (let x = -1.2; x <= 1.2; x += 0.1) {
    for (let z = -1.2; z <= 1.2; z += 0.1) {
      for (const lift of [-reach, 0, reach]) {
        const point = add(add(add(one.at, scale(across, x * reach)), scale(one.forward, z * reach)), scale(up, lift));
        const inside = x * x * reach * reach + (z * reach + GIANT_PRINT.centreBehind * height) ** 2 <= reach * reach;
        if (inside) assert.ok(nearPrint(one, point, height), `dropped ${x.toFixed(1)}, ${z.toFixed(1)}, lift ${lift.toFixed(1)}`);
      }
    }
  }
  assert.equal(nearPrint(one, add(one.at, scale(across, 3 * reach)), height), false);
  assert.equal(pressedBy(one, add(one.at, scale(across, 3 * reach)), height), 0);
});
