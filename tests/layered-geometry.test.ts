/** @central Holds the promises of layered geometry: a shape has less and less relief as the pixel grows, a near level ends exactly where the next one begins, nothing is laid twice in two ways, and every tree that stands today is made of it. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layLimb, limbLine, pixelFrom, SINKS, surfaceOn, WOOD_FORMS, type LaidLimb, type WoodForm } from '../src/engine/mappings/geometry/index.ts';
import { coarseLoft } from '../src/engine/mesh/coarse-loft.ts';
import { distanceBetween } from '../src/engine/math/vec3.ts';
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
