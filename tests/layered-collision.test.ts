/** @central Holds the promises of layered collision: the sign of a body is right and its number never larger than the truth, however bodies are joined, a rough answer is the shape as it is drawn from there, a tree is met where it is drawn, and no wood ever lifts, drops or holds the one who stands beside it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boxOf, createFooting, drawnOf, FOOTING, hasRoom, hollowed, isWithin, type LayeredBody, limbBody, metTowards, placed, postOf, raised, remembered, together, turnedOf } from '../src/engine/mappings/collision/index.ts';
import { layLimb, limbLine, pixelFrom, WOOD_FORMS } from '../src/engine/mappings/geometry/index.ts';
import { add, anyPerpendicular, cross, distanceBetween, length, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { createWoodFlesh, WOOD_FLESH } from '../src/engine/mesh/index.ts';
import { diceOf } from '../src/engine/world/sanctuary-plan.ts';
import type { WoodPlant } from '../src/engine/world/woodland/index.ts';
import { CALM_AIR } from '../src/engine/world/breeze.ts';

const dice = diceOf(11, 0);
const within = (metres: number): number => (dice() * 2 - 1) * metres;
const LINE = limbLine({ points: [[0, 0, 0], [0.1, 1, 0], [0.3, 2, 0.2], [0.2, 3, 0.4]], girths: [0.5, 0.42, 0.36, 0.3] }, 0.4);
const asked = { form: WOOD_FORMS.trunk, seen: { first: pixelFrom(2.5), last: pixelFrom(18) }, bends: [0, 0.3, 0.6, 1], most: { around: 32, along: 56 } } as const;
const limb = limbBody(LINE, asked);
const box = boxOf([0, 0, 0], [0.5, 0.3, 0.8], 0.05);
const VASE = [[0, 0], [0.4, 0], [0.6, 0.5], [0.3, 1], [0, 1]] as const;
const RAIL = [[0, 0], [0.3, 0], [0.3, 0.1], [0.1, 0.1], [0.1, 0.6], [0, 0.6]] as const;
const wall = hollowed(boxOf([0, 1, 0], [2, 1, 0.2]), boxOf([0, 0.8, 0], [0.4, 0.8, 1]));
const post = postOf([0, 0, 0], [0.4, 1, 0], 0.2);

const BODIES: Readonly<Record<string, LayeredBody>> = {
  box,
  post,
  turned: turnedOf(VASE),
  drawn: drawnOf(RAIL, 0.7),
  raised: raised(box, 0.05, ([x, y, z]) => 0.05 * Math.sin(x * 9) * Math.cos(y * 7 + z * 8)),
  wall,
  together: together([box, post, placed(wall, { at: [1, 0, 1], ahead: normalize([1, 0, 1]), up: [0, 1, 0], size: 0.7 })]),
  limb,
  remembered: remembered(limb),
};

const somewhere = ({ middle, reach }: LayeredBody): Vec3 => {
  const spread = reach * (dice() < 0.5 ? 1.2 : 0.3);
  return add(middle, [within(spread), within(spread), within(spread)]);
};

test('no body says a point is farther from its skin than it is', () => {
  for (const [name, body] of Object.entries(BODIES)) {
    const felt = Array.from({ length: 500 }, () => somewhere(body)).map((at) => ({ at, outside: body.outside(at, Infinity) }));
    const [inside, outside] = [felt.filter((one) => one.outside < 0), felt.filter((one) => one.outside > 0)];
    assert.ok(inside.length > 5 && outside.length > 5, name);
    for (const one of inside) for (const other of outside) assert.ok(Math.abs(one.outside) + other.outside <= distanceBetween(one.at, other.at) + 1e-6, `${name} between ${one.at} and ${other.at}`);
  }
});

test('whoever asks no further than a given distance gets the same side', () => {
  for (const [name, body] of Object.entries(BODIES)) for (let each = 0; each < 200; each++) {
    const at = somewhere(body);
    const [whole, near] = [body.outside(at, Infinity), body.outside(at, 0.1)];
    assert.ok(Math.sign(whole) === Math.sign(near) && (near >= 0.1 || Math.abs(near) <= Math.abs(whole) + 1e-9 || whole < 0), `${name}: ${whole} and ${near}`);
  }
});

test('a place on the skin of one thing is inside the thing it stands in', () => {
  const [inner, outer] = [boxOf([0, 0, 0], [0.1, 0.1, 0.1]), boxOf([0.1, 0, 0], [0.05, 0.05, 0.05])];
  [[inner, outer], [outer, inner]].forEach((pair) => assert.ok(together(pair).outside([0.1, 0, 0], 1e-4) < 0));
});

test('a limb is met on the skin that is drawn', () => {
  const { rings, around, offsets } = layLimb(LINE, asked);
  for (let corner = around; corner < (rings.length - 1) * around; corner++) {
    const { at } = rings[Math.floor(corner / around)]!;
    const out = Array.from(offsets.subarray(corner * 3, corner * 3 + 3)) as unknown as Vec3;
    const [inner, outer] = [-0.005, 0.005].map((by) => add(at, scale(out, 1 + by / length(out)))) as [Vec3, Vec3];
    assert.ok(isWithin(limb, inner) && !isWithin(limb, outer), `corner ${corner}`);
  }
});

test('the top of a thing is found from above, and a box knows whether it has room', () => {
  const seat = boxOf([0, 0.4, 0], [0.3, 0.05, 0.3]);
  assert.ok(Math.abs(metTowards(seat, [0.1, 1, 0], [0, -1, 0], 2)! - 0.55) < 0.005);
  assert.equal(metTowards(seat, [1, 1, 0], [0, -1, 0], 2), undefined);
  assert.ok(hasRoom(seat, [0, 0.66, 0], [0.2, 0.2, 0.2]));
  assert.ok(!hasRoom(seat, [0, 0.6, 0], [0.2, 0.2, 0.2]));
  assert.ok(hasRoom(wall, [0, 0.8, 0], [0.39, 0.7, 0.5]) && !hasRoom(wall, [0.1, 0.8, 0], [0.39, 0.7, 0.5]));
});

const GROUND = 400;
const TREES = WOOD_FLESH.grows.map((kind): WoodPlant => {
  const up = normalize([0.3, 0.9, 0.2]);
  return { wood: 'golden valley', kind, size: 1, wide: 1, full: 1, up, foot: scale(up, GROUND), own: 0.6 };
});

test('feet stop at the bark from every side, and nobody is lifted, dropped or held', () => {
  for (const tree of TREES) {
    const trees = [tree];
    const { topOver } = createWoodFlesh({ treesNear: () => trees }, CALM_AIR);
    const east = anyPerpendicular(tree.up);
    for (let side = 0; side < 8; side++) {
      const turn = (side / 8) * 2 * Math.PI;
      const way = add(scale(east, Math.cos(turn)), scale(cross(tree.up, east), Math.sin(turn)));
      const spotAt = (metres: number): Vec3 => scale(normalize(add(tree.foot, scale(way, metres))), GROUND);
      let [metres, stood] = [4, spotAt(4)];
      while (metres > 0 && topOver(spotAt(metres - 0.3), stood) <= length(stood) + FOOTING.stepsOnto) {
        metres -= 0.02;
        const top = topOver(spotAt(metres), stood);
        assert.ok(top <= length(stood) + FOOTING.stepsOnto + 1e-6, `${tree.kind} lifts by ${top - length(stood)}`);
        stood = scale(spotAt(metres), Math.max(GROUND, top) / GROUND);
      }
      assert.ok(metres > 0.2, `${tree.kind} lets a person through`);
      for (const within of [0, 0.1, 0.2]) {
        const caught = spotAt(within);
        assert.ok(topOver(caught, caught) <= GROUND + FOOTING.stepsOnto, `${tree.kind} lifts who stands in it`);
      }
    }
  }
});

test('a low thing in the way is as high as it is drawn, and only what nobody gets onto is a wall', () => {
  const [stands, beside]: [Vec3, Vec3] = [[0, GROUND, 0], [0.5, GROUND, 0]];
  const besideThing = (top: number, over?: LayeredBody): number => {
    const low = boxOf([1, GROUND + top / 2 - 0.5, 0], [0.7, top / 2 + 0.5, 2], 0.02);
    return createFooting(() => (over ? together([low, over]) : low)).topOver(beside, stands) - GROUND;
  };
  for (const top of [0.5, 0.9, 1.6, 2.4]) assert.ok(Math.abs(besideThing(top) - top) < 0.02, `${top} m is felt as ${besideThing(top)} m`);
  assert.ok(besideThing(5) >= FOOTING.wall);
  assert.ok(besideThing(0.8, boxOf([1, GROUND + 2.2, 0], [0.7, 0.9, 2], 0.02)) >= FOOTING.wall);
});
