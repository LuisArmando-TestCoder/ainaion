/** @central Holds the promises of layered geometry: a shape has less and less relief as the pixel grows, a near level ends exactly where the next one begins, nothing is laid twice in two ways, and every tree that stands today is made of it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isWithin, limbBody } from '../src/engine/mappings/collision/index.ts';
import { formIn, createLimbFamily, layLimb, limbLine, pixelFrom, SINKS, skinOn, surfaceOn, WOOD_FORMS, trianglesOfLimb, type LaidLimb, type WoodForm } from '../src/engine/mappings/geometry/index.ts';
import { coarseLoft } from '../src/engine/mesh/coarse-loft.ts';
import { handedDown, PLACELESS } from '../src/engine/mappings/places/index.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { add, distanceBetween, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { limbLoft } from '../src/engine/world/limb-loft.ts';
import { ringPoint } from '../src/engine/world/loft.ts';

const LINE = limbLine({ points: [[0, 0, 0], [0.1, 2, 0], [0.3, 4, 0.2], [0.2, 6, 0.4]], girths: [0.5, 0.42, 0.36, 0.3] }, 0.4);
const MOST = { around: 64, along: 200 } as const;
const laid = (form: WoodForm, first: number, last: number): LaidLimb => layLimb(LINE, { form: WOOD_FORMS[form], seen: { first: pixelFrom(first), last: pixelFrom(last) }, bends: [0, 1], most: MOST });
const FORMS = Object.keys(WOOD_FORMS) as readonly WoodForm[];

test('the farther a limb is laid for, the fewer corners it has', () => {
  for (const form of FORMS) {
    const counts = [2, 8, 30, 90].map((metres) => laid(form, metres, metres * 3)).map(({ rings, around }) => rings.length * around);
    counts.slice(1).forEach((count, index) => assert.ok(count <= counts[index]!, `${form}: ${counts.join()}`));
  }
});

test('a corner never sinks by more than a vertex can hold', () => {
  for (const form of FORMS) for (const metres of [2, 7, 17]) assert.ok(laid(form, metres, metres * 3).sinks.every((sunk) => Math.abs(sunk) <= SINKS.span), `${form} from ${metres} m`);
});

test('a level that has sunk lies on the skin of the next one', () => {
  for (const form of FORMS) {
    const near = laid(form, 3, 12);
    const next = layLimb(LINE, { form: WOOD_FORMS[form], seen: { first: pixelFrom(12), last: pixelFrom(12) }, bends: near.rings.map(({ share }) => share), most: { around: near.around, along: 1 } });
    near.rings.forEach(({ share }, row) => {
      const other = next.rings.findIndex((ring) => Math.abs(ring.share - share) < 1e-9);
      if (other < 0 || next.around !== near.around) return;
      const reach = (limb: LaidLimb, at: number): number => Math.hypot(...limb.offsets.subarray(at * 3, at * 3 + 3));
      assert.ok(Math.abs(reach(near, row * near.around) - near.sinks[row * near.around]! - reach(next, other * next.around)) < 1e-3, `${form} at ${share}`);
    });
  }
});

test('every corner is a number and every normal is a unit that faces out', () => {
  for (const form of FORMS) {
    const { offsets, normals } = laid(form, 2, 10);
    for (let at = 0; at < offsets.length; at += 3) {
      const [out, normal] = [offsets, normals].map((list) => [list[at]!, list[at + 1]!, list[at + 2]!]) as [number[], number[]];
      assert.ok(Math.abs(Math.hypot(...normal) - 1) < 1e-4);
      assert.ok(out.reduce((sum, value, axis) => sum + value * normal[axis]!, 0) >= 0);
    }
  }
});

test('a limb that became a loft still has the skin of the limb, and a plainer one stays within what it may move', () => {
  const limb = { points: LINE.rings.map(({ at }) => at), girths: LINE.rings.map(({ girth }) => girth), form: 'bough', own: 0.4 } as const;
  const loft = limbLoft(limb);
  const skin = surfaceOn(limbLine(limb, limb.own), WOOD_FORMS.bough);
  const foot = ringPoint(loft.rings[1]!, 0, loft.sides);
  assert.ok(distanceBetween(foot, skin(0, 0)) < 0.03);
  const plain = coarseLoft(loft, 0.05);
  assert.ok(plain.rings.length * plain.sides < loft.rings.length * loft.sides);
  for (const ring of plain.rings) assert.ok(ring.relief === undefined || ring.relief.length === plain.sides);
  assert.deepEqual(plain.rings.at(-1)!.at, loft.rings.at(-1)!.at);
});

test('the flesh of a limb ends where its skin is seen', () => {
  for (const form of FORMS) {
    const [body, skin] = [limbBody(LINE, { form: WOOD_FORMS[form], seen: { first: pixelFrom(1), last: pixelFrom(1) }, bends: LINE.rings.map((_, index) => index / (LINE.rings.length - 1)), most: MOST }), skinOn(LINE, WOOD_FORMS[form])];
    for (const share of [0.2, 0.45, 0.7]) for (const angle of [0.3, 1.9, 3.3, 5.1]) {
      const { at } = skin(share, angle);
      const out = scale(add(at, scale(LINE.ringAt(share).at, -1)), 1 / distanceBetween(at, LINE.ringAt(share).at));
      assert.ok(isWithin(body, add(at, scale(out, -0.03))) && !isWithin(body, add(at, scale(out, 0.03))), `${form} at ${share}, ${angle}`);
    }
  }
});

test('a form is as written where nobody has spoken, and stands higher on an old tree than on a young one', () => {
  for (const form of FORMS) {
    assert.deepEqual(formIn(WOOD_FORMS[form], PLACELESS).map(({ stands }) => stands), WOOD_FORMS[form].map(({ stands }) => stands));
    const [young, old] = [-0.8, 0.8].map((aged) => formIn(WOOD_FORMS[form], handedDown(PLACELESS, { aged })));
    young!.forEach(({ name, stands }, layer) => assert.ok(stands <= old![layer]!.stands, `${form} ${name}`));
  }
});

test('a limb that still runs inside its parent does not push through its skin', () => {
  const within = limbLine({ points: LINE.rings.map(({ at }) => at), girths: LINE.rings.map(({ girth }) => girth * 0.3) }, 0.2);
  const family = createLimbFamily();
  [LINE, within].forEach((line) => family.add({ line, form: WOOD_FORMS.trunk }));
  assert.equal(hurried(family.joints(() => ({ first: pixelFrom(2), last: pixelFrom(8) }), MOST)).length, 0);
});

test('a square of skin is split along the way the folds wind, so no ridge is cut into teeth', () => {
  const { rings, around, offsets } = layLimb(LINE, { form: WOOD_FORMS.trunk, seen: { first: pixelFrom(2), last: pixelFrom(10) }, bends: [0, 1], most: { around: 24, along: 40 } });
  const skin = surfaceOn(LINE, WOOD_FORMS.trunk);
  const cornerAt = (index: number): Vec3 => add(rings[Math.floor(index / around)]!.at, [offsets[index * 3]!, offsets[index * 3 + 1]!, offsets[index * 3 + 2]!]);
  const strays = (row: number, one: number, other: number): number => {
    const middle = scale(add(cornerAt(row * around + one), cornerAt((row + 1) * around + other)), 0.5);
    return distanceBetween(middle, skin((rings[row]!.share + rings[row + 1]!.share) / 2, ((one + other) / 2 / around) * Math.PI * 2));
  };
  const squares = Array.from({ length: (rings.length - 1) * around }, (_, index) => [Math.floor(index / around), index % around] as const).filter(([, side]) => side < around - 1);
  const drawn = trianglesOfLimb({ rings, around });
  const edges = new Set(Array.from({ length: drawn.length / 3 }, (_, face) => drawn.slice(face * 3, face * 3 + 3)).flatMap(([a, b, c]) => [[a, b], [b, c], [c, a]].map(([from, to]) => `${Math.min(from!, to!)}-${Math.max(from!, to!)}`)));
  const split = squares.map(([row, side]) => edges.has(`${row * around + side + 1}-${(row + 1) * around + side}`));
  const sumOf = (isDrawn: boolean): number => squares.reduce((sum, [row, side], index) => sum + (split[index] === isDrawn ? strays(row, side + 1, side) : strays(row, side, side + 1)), 0);
  assert.ok(sumOf(true) < sumOf(false), `${sumOf(true)} ${sumOf(false)}`);
});
