/** @central Holds what every repeated part promises, whatever building lays it: a level never strays from the true outline by more than it says, a farther level is never dearer, copies near one another are drawn together and none is lost, one mesh serves all copies, exactly one level is drawn at any distance, and nothing one walks on is polished to a mirror. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StandingWork } from '../src/engine/gpu/mountain-works-pass.ts';
import { inRows, partWorks } from '../src/engine/gpu/part-works.ts';
import { PART_ROUGH } from '../src/engine/gpu/shaders/part-bake.wgsl.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { clustered, moulded, partLevels, type Ring, roundness, simplified } from '../src/engine/world/parts/index.ts';

const DULLEST_MIRROR = 0.3;
const URN = moulded([0.9, 0], [['straight', 0.9, 0.2], ['round', 0.7, 0.4], ['hollow', 0.4, 0.8], ['ogee', 1.1, 1.9], ['round', 1, 2.2]]);
const ROW: readonly Vec3[] = Array.from({ length: 200 }, (_, index) => [index * 0.8, 0, 0]);

function fromLine([x, y]: Ring, [ax, ay]: Ring, [bx, by]: Ring): number {
  const long = (bx - ax) ** 2 + (by - ay) ** 2;
  const share = long === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long));
  return Math.hypot(x - ax - share * (bx - ax), y - ay - share * (by - ay));
}

const strays = (point: Ring, line: readonly Ring[]): number => Math.min(...line.slice(1).map((end, index) => fromLine(point, line[index]!, end)));

test('a plainer outline misses the true one by no more than its level allows', () => {
  for (const { misses } of partLevels) assert.ok(Math.max(...URN.map((ring) => strays(ring, simplified(URN, misses)))) <= misses + 1e-9);
});

test('a farther level is never dearer, and there is one for every distance', () => {
  const cost = partLevels.map(({ misses }) => simplified(URN, misses).length * roundness(1.1, misses));
  assert.deepEqual(cost, [...cost].sort((a, b) => b - a));
  partLevels.slice(1).forEach(({ from }, index) => assert.equal(from, partLevels[index]!.until));
  assert.equal(partLevels.at(-1)!.until, Infinity);
});

test('no copy is lost when copies are drawn together', () => {
  assert.deepEqual(clustered(ROW).flat(), ROW);
  assert.ok(clustered(ROW).length < ROW.length / 10);
});

test('all copies share one mesh a level, and one level is drawn at any distance', () => {
  const meshes = new Map(partLevels.map(({ from, keeps }) => [from, new Float32Array(Math.ceil(keeps * 90))]));
  const standing = (mesh: Float32Array<ArrayBuffer>, middle: Vec3, within: number): StandingWork => ({ mesh, foot: middle, ahead: [0, 0, 0], own: 0, middle, within, reach: 1 });
  const works = inRows(partWorks(ROW, { standing, meshesAt: ({ from }) => [{ mesh: meshes.get(from)!, within: 200 }] }));
  assert.ok(new Set(works.map(({ mesh }) => mesh)).size <= partLevels.length);
  for (const away of [0, 15, 16, 59, 61, 129, 131, 199]) {
    const drawn = works.filter(({ within, beyond = 0 }) => away >= beyond && away < within).flatMap(({ copies }) => copies ?? []);
    assert.equal(drawn.length, ROW.length, `${drawn.length} of ${ROW.length} at ${away} m`);
  }
});

test('nothing that is honed or gilt is polished to a mirror', () => {
  assert.deepEqual(Object.entries(PART_ROUGH).filter(([, rough]) => rough < DULLEST_MIRROR), []);
});
