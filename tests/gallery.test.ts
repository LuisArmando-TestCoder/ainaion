import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { GALLERY_PIECES, worksToHang } from '../src/app/gallery/pieces.ts';
import { MOST_WORKS, nearestFirst, WORK_PICTURE } from '../src/engine/gpu/index.ts';
import { galleryMesh } from '../src/engine/mesh/index.ts';
import { createGallerySight, FAR_HALL, GALLERY, GALLERY_LEFT, GALLERY_ROWS, galleryClearance, isGalleryCell, planGallery, VISTAS, WAY_OUT } from '../src/engine/world/index.ts';

const plan = planGallery();
const VIEWS = 'src/app/gallery/views';
const pictures = Object.fromEntries(readdirSync(VIEWS).map((file) => [file.replace('.webp', ''), `${VIEWS}/${file}`]));
const works = worksToHang(plan.slots.length, pictures);
const { cell, side } = GALLERY;
const middleOf = (column: number, row: number): readonly [number, number] => [GALLERY_LEFT + (column + 0.5) * cell, (row + 0.5) * cell];

function clearLine([fromX, fromZ]: readonly [number, number], [toX, toZ]: readonly [number, number], width: number): boolean {
  const metres = Math.hypot(toX - fromX, toZ - fromZ);
  return Array.from({ length: Math.ceil(metres / 0.2) + 1 }, (_, index) => Math.min(1, (index * 0.2) / metres)).every((share) => galleryClearance(plan, fromX + (toX - fromX) * share, fromZ + (toZ - fromZ) * share) >= width);
}

test('the vistas run straight and lead one after another from the way in to the far hall', () => {
  for (const vista of VISTAS) {
    const [from, to] = 'column' in vista ? [middleOf(vista.column, vista.rows[0]), middleOf(vista.column, vista.rows[1])] : [middleOf(vista.columns[0], vista.row), middleOf(vista.columns[1], vista.row)];
    assert.ok(clearLine(from, to, 0.9), JSON.stringify(vista));
  }
  const way = [middleOf(10, 0), middleOf(10, 6), middleOf(3, 6), middleOf(3, 14), middleOf(10, 14), middleOf(10, 20), [0, FAR_HALL.to - 2]] as const;
  way.slice(1).forEach((next, index) => assert.ok(clearLine(way[index]!, next, 0.9), `the way is shut before ${next.join()}`));
});

test('the far hall is the last place, long, wide, high and bare, and its end is seen from its door and before', () => {
  assert.ok(FAR_HALL.to - FAR_HALL.from >= 20 && FAR_HALL.width >= 6 && FAR_HALL.height >= 5);
  for (let across = -3; across <= 3; across += 0.5) assert.ok(clearLine([across, FAR_HALL.from + 4], [across, FAR_HALL.to - 2], 1));
  assert.ok(clearLine(middleOf(10, 14), [0, FAR_HALL.to - 2], 0.9));
  const doors = Array.from({ length: side }, (_, column) => middleOf(column, side)[0]).filter((x) => galleryClearance(plan, x, FAR_HALL.from) > 0);
  assert.deepEqual(doors, [0]);
});

test('no two works are the same, and rooms near and far are hung', () => {
  const nameOf = (work: (typeof works)[number]): string => JSON.stringify(work);
  assert.equal(new Set(works.map(nameOf)).size, works.length);
  assert.ok(plan.slots.length <= MOST_WORKS);
  assert.ok(GALLERY_PIECES.some((work) => 'view' in work) && GALLERY_PIECES.filter((work) => 'style' in work).length === 40);
  const farthest = Math.max(...Array.from({ length: side * side }, (_, index) => middleOf(index % side, Math.floor(index / side))).map(([x, z]) => Math.min(...plan.slots.map(({ at }) => Math.hypot(at[0] - x, at[2] - z)))));
  assert.ok(farthest < 2.6 * cell, `a room is ${farthest.toFixed(1)} m from the nearest work`);
});

test('every view has its picture, every picture hangs, and together they stay light', () => {
  const hung = GALLERY_PIECES.flatMap((work) => ('view' in work ? [work.view] : []));
  assert.deepEqual([...hung].sort(), Object.keys(pictures).sort());
  const imported = readFileSync('src/app/gallery/view-pictures.ts', 'utf8');
  assert.ok(hung.every((name) => imported.includes(`./views/${name}.webp`)));
  assert.ok(Object.values(pictures).reduce((sum, file) => sum + statSync(file).size, 0) < 800_000);
});

test('the pictures in memory always reach well past the being, so none is painted in front of its eyes', () => {
  const places = plan.slots.map(({ at }) => [at[0], at[2]] as const);
  assert.ok(WORK_PICTURE.nearest < WORK_PICTURE.layers);
  for (let row = 0; row < GALLERY_ROWS; row++) {
    for (let column = 0; column < side; column++) {
      if (!isGalleryCell(column, row)) continue;
      const [x, z] = middleOf(column, row);
      const last = places[nearestFirst(places, x, z)[WORK_PICTURE.nearest - 1]!]!;
      assert.ok(Math.hypot(last[0] - x, last[1] - z) > 15, `at ${column}, ${row} only ${Math.hypot(last[0] - x, last[1] - z).toFixed(1)} m are hung`);
    }
  }
});

test('only the cells in sight are drawn, and none that can be seen is left out', () => {
  const seenFrom = createGallerySight(plan);
  const mesh = galleryMesh(plan, [0, 0, 0], works);
  assert.equal(mesh.cells.reduce((sum, { count }) => sum + count, 0), mesh.count);
  let most = 0;
  for (let row = 0; row < GALLERY_ROWS; row += 2) {
    for (let column = 0; column < side; column += 2) {
      if (!isGalleryCell(column, row)) continue;
      const from = middleOf(column, row);
      const seen = seenFrom(...from);
      most = Math.max(most, seen.size);
      for (let other = 0; other < side * GALLERY_ROWS; other++) {
        const to = [other % side, Math.floor(other / side)] as const;
        if (isGalleryCell(...to) && !seen.has(other)) assert.ok(!clearLine(from, middleOf(...to), 0.02), `${to.join()} is left out from ${column}, ${row}`);
      }
    }
  }
  assert.ok(most < 130, `${most} cells at once`);
  assert.ok(seenFrom(0.8, -6).size > 5, 'nothing is seen from the way in');
  assert.ok(seenFrom(40, -60).size > 0);
});

test('the caves are in sight only through the way in, and wherever it can be seen', () => {
  const seenFrom = createGallerySight(plan);
  const wayIn = [0, 0.02] as const;
  let hidden = 0;
  for (let row = 0; row < GALLERY_ROWS; row++) {
    for (let column = 0; column < side; column++) {
      if (!isGalleryCell(column, row)) continue;
      const from = middleOf(column, row);
      const isSeen = seenFrom(...from).has(WAY_OUT);
      hidden += isSeen ? 0 : 1;
      if (!isSeen) assert.ok(!clearLine(from, wayIn, 0.02), `the caves are missing from ${column}, ${row}`);
    }
  }
  assert.ok(seenFrom(...middleOf(Math.floor(side / 2), 3)).has(WAY_OUT));
  assert.ok(hidden > side * GALLERY_ROWS / 2, 'the caves are drawn behind the walls');
});
