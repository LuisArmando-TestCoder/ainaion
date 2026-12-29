/** @central The ground is drawn with as few corners as its shape allows. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GROUND_LEVELS, tileLevel } from '../src/engine/gpu/terrain-pass.ts';
import { buildLodIndices, LOD_STRIDES } from '../src/engine/mesh/chunk-indices.ts';
import { groundStrays } from '../src/engine/mesh/ground-strays.ts';
import { COMPARED } from '../verify/compared-planets.ts';

const { shape } = COMPARED.voluna;
const QUADS = shape.chunkQuads;
const SIDE = QUADS + 3;
const REMEMBERED = 16;
const FAR = 2000;

const groundOf = (heightAt: (across: number, along: number) => number): Float32Array => new Float32Array(SIDE * SIDE).map((_, index) => heightAt((index % SIDE) - 1, Math.floor(index / SIDE) - 1));

function cornersMoved(indices: ArrayLike<number>): number {
  const remembered: number[] = [];
  return Array.from(indices).filter((corner) => {
    if (remembered.includes(corner)) return false;
    remembered.push(corner);
    if (remembered.length > REMEMBERED) remembered.shift();
    return true;
  }).length;
}

test('every square of the ground is covered once at every stride', () => {
  for (const { stride, indices } of buildLodIndices(QUADS)) {
    const along = QUADS / stride;
    const firsts = Array.from({ length: along * along }, (_, square) => indices[square * 6]!);
    assert.equal(new Set(firsts).size, along * along);
  }
});

test('a corner of the ground is moved little more than once', () => {
  const [{ indices }] = buildLodIndices(QUADS) as [ReturnType<typeof buildLodIndices>[number]];
  const surface = indices.subarray(0, QUADS * QUADS * 6);
  assert.ok(cornersMoved(surface) < 1.2 * (QUADS + 1) ** 2);
});

test('an even slope strays nowhere, and one buried corner strays by its whole depth', () => {
  const slope = groundOf((across, along) => across * 0.3 + along * 0.2);
  assert.ok(groundStrays(slope).every((stray) => stray < 1e-5));
  const pierced = groundOf((across, along) => (across === 5 && along === 9 ? -4 : 0));
  assert.deepEqual(groundStrays(pierced), LOD_STRIDES.map((stride) => (stride === 1 ? 0 : 4)));
});

test('far ground is drawn coarsely only where nobody can tell', () => {
  const angularRadius = 41 / shape.radius;
  const strayUnseen = GROUND_LEVELS.strayWithin * FAR;
  const levelWith = (stray: number): number => tileLevel(shape, { angularRadius, strays: [0, stray, stray, stray] }, FAR);
  assert.equal(levelWith(0), LOD_STRIDES.length - 1);
  assert.equal(levelWith(strayUnseen * 2), 0);
  assert.equal(tileLevel(shape, { angularRadius, strays: undefined }, FAR), 0);
  assert.equal(tileLevel(shape, { angularRadius, strays: [0, 0, 0, 0] }, 0), 0);
});
