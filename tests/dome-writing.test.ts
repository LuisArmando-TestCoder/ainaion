import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hurried } from '../src/engine/math/index.ts';
import { loadCavePatiently, WRITING_VERTEX_FLOATS } from '../src/engine/mesh/index.ts';
import { CHAMBERS, clearOfWriting, DOME_PASSAGES, growCaveLife, layCaveFloorPatiently, planCave, planGallery, refrainInCaves, refrainInGallery, shapeCave, SIGNS, STORY_PASSAGES, type WallSign, WRITTEN_DOME, writeInGallery, writeInHallway, writeOnDome, writeStory, writeUpTower } from '../src/engine/world/index.ts';

const shape = shapeCave(planCave());
const signs = writeOnDome(shape);
const dome = shape.plan.places.find(({ chamber }) => chamber !== undefined && CHAMBERS[chamber]!.name === WRITTEN_DOME)!;
const blocks = DOME_PASSAGES.map((passage) => ({ passage, own: signs.filter(({ message }) => message === passage) }));
const inOpenAir = (x: number, y: number, z: number): boolean => {
  const column = shape.column(x, z);
  return column !== undefined && shape.rock(column, y) < 0;
};

const centreOf = ({ at, up, size }: WallSign): readonly number[] => at.map((value, axis) => value + (up[axis]! * size) / 2);

test('the whole text stands on the walls of the dome, sign by sign and in order', () => {
  for (const { passage, own } of blocks) assert.equal(own.map(({ sign }) => sign.at(-1)).join(''), passage.toLowerCase().replaceAll(' ', ''));
  assert.equal(signs.length, blocks.reduce((sum, { own }) => sum + own.length, 0));
});

test('every sign of the dome is large, upright, readable from inside, and stands on rock', () => {
  for (const sign of signs) {
    const { at, across, up, out, size } = sign;
    const [x, y, z] = centreOf(sign) as [number, number, number];
    assert.ok(size > 0.42, `a sign is only ${size.toFixed(2)} m tall`);
    assert.ok(up[1] > 0.5, 'a sign lies down');
    assert.ok((dome.at[0] - at[0]) * out[0] + (dome.at[2] - at[2]) * out[2] > 0, 'a sign turns its back to the dome');
    assert.ok(across[0] * out[2] - across[2] * out[0] > 0, 'a sign is mirrored');
    assert.ok(inOpenAir(x + out[0] * 1.2, y + out[1] * 1.2, z + out[2] * 1.2), 'a sign is buried');
    assert.ok(!inOpenAir(x - out[0] * 1.2, y - out[1] * 1.2, z - out[2] * 1.2), 'a sign hangs over a way in');
  }
});

test('the passages of the dome keep apart, and neighbours in a ring hang at different heights', () => {
  const apart = (one: WallSign, other: WallSign): number => Math.hypot(...centreOf(one).map((value, axis) => value - centreOf(other)[axis]!)) - ((SIGNS[one.sign]!.width * one.size) + (SIGNS[other.sign]!.width * other.size)) / 2;
  const edgeOf = (own: readonly WallSign[], edge: (...values: number[]) => number): number => edge(...own.map(({ at }) => at[1]));
  blocks.forEach((one, index) => blocks.slice(index + 1).forEach((other) => {
    const metres = Math.min(...one.own.flatMap((a) => other.own.map((b) => apart(a, b))));
    assert.ok(metres > 1, `"${one.passage}" and "${other.passage}" are only ${metres.toFixed(1)} m apart`);
    if (metres > 4) return;
    const higher = Math.max(...[Math.min, Math.max].map((edge) => Math.abs(edgeOf(one.own, edge) - edgeOf(other.own, edge))));
    assert.ok(higher > 0.5, `"${one.passage}" and "${other.passage}" hang at one height`);
  }));
});

test('the dome keeps most of its lianas after room is made for the passages', () => {
  const { plants } = growCaveLife(shape, hurried(layCaveFloorPatiently(shape)));
  const lianasIn = (some: typeof plants): number => some.filter(({ kind, at }) => kind === 'liana' && Math.hypot(at[0] - dome.at[0], at[2] - dome.at[2]) < dome.radius).length;
  assert.ok(lianasIn(clearOfWriting(plants, signs)) > 0.8 * lianasIn(plants));
});

test('the paint of all the writing lies on the drawn rock, in few pieces, and stays cheap', () => {
  const { writing, bookShadow } = hurried(loadCavePatiently());
  const gallery = planGallery();
  const first = [...writeUpTower(shape), ...writeInHallway(shape), ...signs, ...writeInGallery(gallery, shape.plan.gallery), ...writeStory(shape)];
  const refrains = [...refrainInCaves(shape, first), ...refrainInGallery(gallery, writeInGallery(gallery, [0, 0, 0]))];
  const written = [...first, ...refrains.flatMap((refrain) => refrain.signs)];
  const texts = new Set(first.map(({ message }) => message)).size + refrains.length;
  assert.ok(writing.runs.length >= texts && writing.runs.length <= texts + STORY_PASSAGES.length, 'a text is drawn in more pieces than it needs');
  assert.ok(writing.vertices.length / WRITING_VERTEX_FLOATS / 3 < 12 * written.length);
  for (const { centre } of refrainInCaves(shape, first)) assert.ok(writing.runs.some((run) => Math.hypot(...run.centre.map((value, axis) => value - centre[axis]!)) < 1.5 && run.radius < 6), 'a refrain is not a small thing of its own to draw');
  assert.ok(writing.vertices.every(Number.isFinite) && bookShadow.length > 0);
  for (let at = 0; at < writing.vertices.length; at += WRITING_VERTEX_FLOATS * 101) {
    const [x, y, z] = writing.vertices.subarray(at, at + 3) as unknown as [number, number, number];
    const column = shape.column(x, z);
    assert.ok(!column || Math.abs(shape.rock(column, y)) < 0.8, 'paint hangs away from the rock');
  }
});
