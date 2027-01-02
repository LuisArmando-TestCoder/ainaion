/** @central What the temple is made of: every wooden piece shows its grain along its own length, whatever way it stands, lies or leans; the street lamps of the gardens stand on its courts and along its stair; moss settles on what is built, never on the ways, the seats or the court of the tree, and flowers grow only out of moss. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dot, length, normalize, sub, type Vec3 } from '../src/engine/math/index.ts';
import { courtMasses, courtTrim } from '../src/engine/mesh/temple-courts.ts';
import { mossFlowers, mossTufts } from '../src/engine/mesh/temple-moss.ts';
import { shellTrim, templeShell } from '../src/engine/mesh/temple-shell.ts';
import { alongOf, block, matterOf, paintedAs, quad, stick, WORK_MATTERS, WORK_PAINT, WORK_VERTEX_FLOATS, type Works } from '../src/engine/mesh/work-shapes.ts';
import { buildPlanet, isOpenEdge, levelsOf, lampsOf, onTemple, seatsOf, summitRadius, TEMPLE, templeOn, templeTopAt } from '../src/engine/world/index.ts';

const temple = templeOn(buildPlanet(7))!;
const flat = (front: number, height: number, side: number): Vec3 => [front, height, side];
const runs = (data: ArrayLike<number>): readonly Vec3[] => Array.from({ length: data.length / WORK_VERTEX_FLOATS }, (_, index) => alongOf(Math.fround(data[index * WORK_VERTEX_FLOATS + 9]!)));
const isAlong = (a: Vec3, b: Vec3): boolean => Math.abs(dot(a, normalize(b))) > 0.999;

test('a corner keeps its matter and the way of its piece in one number', () => {
  for (const matter of WORK_MATTERS.filter((each) => each !== 'stone')) {
    for (const way of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, -1, 0], [1, 2, -3], [-4, 0.2, 1], [0.3, -0.9, 0.2]] as const) {
      const code = Math.fround(paintedAs(matter, way));
      assert.equal(matterOf(code), matter);
      assert.ok(isAlong(alongOf(code), way), `${matter} ${way.join(' ')}`);
    }
  }
});

test('grain runs along beams that lie, posts that stand, rafters that lean and round rails', () => {
  const drawn = (draw: (works: Works) => void): readonly Vec3[] => {
    const works: Works = { data: [] };
    draw(works);
    return runs(works.data);
  };
  const { timber } = WORK_PAINT;
  const box = (deep: number, wide: number, tall: number) => (works: Works): void => block(works, flat, { at: [0, 0, 0], half: [deep, wide], tall }, timber, 'wood');
  assert.ok(drawn(box(3, 0.1, 0.2)).every((way) => isAlong(way, [1, 0, 0])));
  assert.ok(drawn(box(0.1, 3, 0.2)).every((way) => isAlong(way, [0, 0, 1])));
  assert.ok(drawn(box(0.1, 0.1, 3)).every((way) => isAlong(way, [0, 1, 0])));
  const [from, to]: readonly [Vec3, Vec3] = [[1, 2, 3], [4, 3.5, -2]];
  assert.ok(drawn((works) => stick(works, from, to, 0.05, timber, 'wood', 8)).every((way) => isAlong(way, sub(to, from))));
  assert.ok(drawn((works) => quad(works, [[0, 0, 0], [5, 2, 0], [5, 2, 0.3], [0, 0, 0.3]], timber, 'wood')).every((way) => isAlong(way, [5, 2, 0])));
});

test('on the temple itself no wooden face shows its grain across a clearly longer side', () => {
  for (const data of [templeShell(), shellTrim(), courtMasses(temple), courtTrim(temple)]) {
    const ways = runs(data);
    let across = 0;
    let faces = 0;
    for (let corner = 0; corner < ways.length; corner += 3) {
      const matter = matterOf(data[corner * WORK_VERTEX_FLOATS + 9]!);
      if (matter !== 'wood' && matter !== 'lacquer') continue;
      const at = (index: number): Vec3 => data.subarray((corner + index) * WORK_VERTEX_FLOATS, (corner + index) * WORK_VERTEX_FLOATS + 3) as unknown as Vec3;
      const sides = [sub(at(1), at(0)), sub(at(2), at(1)), sub(at(0), at(2))].sort((a, b) => length(b) - length(a));
      if (length(sides[0]!) < 0.8 || length(sides[2]!) * 5 > length(sides[0]!)) continue;
      faces++;
      if (Math.abs(dot(normalize(sides[0]!), ways[corner]!)) < 0.9) across++;
    }
    assert.ok(faces > 100);
    assert.ok(across / faces < 0.01, `${across} of ${faces}`);
  }
});

test('the street lamps of the gardens stand on the courts and along the stair, on what is built', () => {
  const lamps = lampsOf(temple);
  assert.ok(lamps.length > TEMPLE.lamps.length + 10);
  for (const { foot, up } of lamps) {
    const [x, z] = onTemple(temple, up);
    const top = templeTopAt(temple, up) - summitRadius;
    const height = length(foot) - summitRadius;
    if (x > TEMPLE.rim.at) assert.ok(Math.abs(top - height) < 0.05, `${x.toFixed(1)}, ${z.toFixed(1)}: ${(top - height).toFixed(2)}`);
    else assert.ok(Math.abs(top - height - TEMPLE.lamp.tall) < 0.05);
  }
});

test('moss leaves the ways, the seats and the court of the tree free, and flowers stand in it', () => {
  const tufts = mossTufts(temple);
  assert.ok(tufts.length > 120);
  const { foot, up, ahead, aside } = temple;
  const cushions = tufts.map(({ at: [x, y, z], reach }) => ({ at: [0, 1, 2].map((axis) => foot[axis]! + ahead[axis]! * x + up[axis]! * y + aside[axis]! * z) as unknown as Vec3, reach }));
  for (const { at, reach } of cushions) {
    const [x, z] = onTemple(temple, normalize(at));
    const height = length(at) - summitRadius;
    if (templeTopAt(temple, normalize(at)) - summitRadius < height - 0.1) continue;
    assert.ok(Math.hypot(x, z) + reach > TEMPLE.treeRoom - 0.4 || height > TEMPLE.court.top + 1);
    if (x > TEMPLE.rim.at) assert.ok(Math.abs(z) > 2.2);
    for (const { at: seat, low } of seatsOf(temple)) assert.ok(Math.hypot(x - seat[0], z - seat[1]) > 1.6 || Math.abs(height - low) > 1);
  }
  const flowers = mossFlowers(temple);
  assert.ok(flowers.length > 200 && flowers.length < 900);
  for (const { foot: root } of flowers) assert.ok(cushions.some(({ at, reach }) => length(sub(root, at)) < reach));
  assert.ok(levelsOf(temple).every((level) => !isOpenEdge(level, 1e3, 1e3)));
});
