import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalize, type Vec3 } from '../src/engine/math/vec3.ts';
import { pitMesh, PIT_SHEET, PIT_VERTEX_FLOATS, type Earth } from '../src/engine/mesh/pit-mesh.ts';
import { createDugVolume, DIG, DUG_WINDOW_CELLS, windowAround } from '../src/engine/world/dug-volume.ts';
import { createSight } from '../src/engine/world/voxel-sight.ts';
import { createVolume } from '../src/engine/world/voxel-volume.ts';

const RADIUS = 420;
const UP: Vec3 = [0, 1, 0];
const FEET: Vec3 = [0.1, RADIUS, 0.1];
const earth: Earth = { surfaceRadius: () => RADIUS, snowAt: () => 0 };

function dugHere(scoops: number): ReturnType<typeof createDugVolume> {
  const dug = createDugVolume();
  dug.follow(FEET);
  for (let scoop = 0; scoop < scoops; scoop++) {
    const floor = dug.floorUnder(UP, RADIUS);
    if (RADIUS - floor >= DIG.deepest) break;
    dug.dig([FEET[0], floor - DIG.scoopBelowFeet, FEET[2]], DIG.scoop);
  }
  return dug;
}

test('untouched ground keeps its height and has nothing to draw', () => {
  const dug = createDugVolume();
  assert.equal(dug.floorUnder(UP, RADIUS), RADIUS);
  assert.equal(dug.extent(), null);
  assert.equal(pitMesh(dug, earth).vertexCount, 0);
  assert.ok(dug.bytes().every((cell) => cell === 0));
});

test('each scoop lowers the ground under the feet, and digging the same place twice changes nothing', () => {
  const once = dugHere(1);
  const depth = RADIUS - once.floorUnder(UP, RADIUS);
  assert.ok(depth > DIG.cell && depth < DIG.scoop + DIG.cell, `one scoop dug ${depth} m`);
  assert.equal(once.floorUnder([6 / RADIUS, 1, 0], RADIUS), RADIUS, 'the ground well beside the pit is untouched');
  const revision = once.revision();
  assert.equal(once.dig([FEET[0], RADIUS - DIG.scoopBelowFeet, FEET[2]], DIG.scoop), 0);
  assert.equal(once.revision(), revision);
  const deeper = RADIUS - dugHere(4).floorUnder(UP, RADIUS);
  assert.ok(deeper > depth + 2 * DIG.cell, `four scoops dug ${deeper} m`);
});

test('the 3D texture bytes hold exactly the dug cells, at their place in the window', () => {
  const dug = dugHere(2);
  const window = dug.window();
  const bytes = dug.bytes();
  assert.equal(bytes.length, DUG_WINDOW_CELLS ** 3);
  let held = 0;
  for (let z = 0; z < DUG_WINDOW_CELLS; z++) for (let y = 0; y < DUG_WINDOW_CELLS; y++) for (let x = 0; x < DUG_WINDOW_CELLS; x++) {
    const stored = bytes[x + y * DUG_WINDOW_CELLS + z * DUG_WINDOW_CELLS * DUG_WINDOW_CELLS] === 255;
    assert.equal(stored, dug.dugCell(window[0] + x, window[1] + y, window[2] + z));
    held += stored ? 1 : 0;
  }
  assert.ok(held > 20, `${held} cells dug`);
});

test('the pit mesh is a smooth sheet on the dug floor: under the old surface, facing up, and where the being stands', () => {
  const dug = dugHere(4);
  const mesh = pitMesh(dug, earth);
  assert.ok(mesh.vertexCount > 30 && mesh.vertexCount % 6 === 0);
  let deepest = 0;
  for (let vertex = 0; vertex < mesh.vertexCount; vertex++) {
    const [x, y, z, nx, ny, nz, , depth] = mesh.vertices.subarray(vertex * PIT_VERTEX_FLOATS, (vertex + 1) * PIT_VERTEX_FLOATS) as unknown as number[];
    const radius = Math.hypot(x!, y!, z!);
    assert.ok(radius < RADIUS, 'the sheet never rises above the old surface');
    assert.ok(Math.abs(RADIUS - radius - depth! - PIT_SHEET.underTheTerrain) < 1e-3, 'the stored depth is the real depth');
    assert.ok((nx! * x! + ny! * y! + nz! * z!) / radius > 0.3, 'no face is steeper than a slumped bank');
    assert.ok(Math.abs(dug.floorUnder([x! / radius, y! / radius, z! / radius], RADIUS) - PIT_SHEET.underTheTerrain - radius) < 2e-3, 'the sheet is the floor the being walks on');
    deepest = Math.max(deepest, depth!);
  }
  assert.ok(Math.abs(deepest - (RADIUS - dug.floorUnder(UP, RADIUS))) < DIG.cell, `the sheet reaches the bottom, ${deepest} m down`);
});

test('a pit slumps into a bowl that can be walked out of: no step in the floor is higher than a stair', () => {
  const dug = dugHere(40);
  assert.ok(RADIUS - dug.floorUnder(UP, RADIUS) >= DIG.deepest, 'the pit is as deep as digging goes');
  const stride = 0.05;
  let highestStep = 0;
  for (let metres = 0; metres < 6; metres += stride) {
    const here = dug.floorUnder(normalize([metres / RADIUS, 1, 0]), RADIUS);
    const next = dug.floorUnder(normalize([(metres + stride) / RADIUS, 1, 0]), RADIUS);
    highestStep = Math.max(highestStep, Math.abs(next - here));
  }
  assert.ok(highestStep <= DIG.cell / 2, `a ${stride} m stride meets a ${highestStep} m step`);
});

test('line of sight opens through a dug pit once the sight is told to look again', () => {
  const dug = createDugVolume();
  dug.follow(FEET);
  const volume = createVolume((point) => Math.hypot(...point) < RADIUS && !dug.dugAt(point));
  const sight = createSight(volume);
  const [from, to]: [Vec3, Vec3] = [[-0.3, RADIUS - 0.2, 0.1], [0.4, RADIUS - 0.2, 0.1]];
  assert.ok(!sight.clear(from, to), 'solid ground is in the way');
  dug.dig([0.05, RADIUS - 0.2, 0.1], DIG.scoop);
  volume.forget();
  assert.ok(sight.clear(from, to), 'the scooped hollow is open');
});

test('a pit left behind the window is forgotten, as if the wind had filled it in', () => {
  const dug = dugHere(2);
  assert.ok(dug.floorUnder(UP, RADIUS) < RADIUS);
  const far: Vec3 = [DUG_WINDOW_CELLS * DIG.cell * 2, RADIUS, 0];
  assert.notDeepEqual(windowAround(far), dug.window());
  dug.follow(far);
  assert.equal(dug.floorUnder(UP, RADIUS), RADIUS);
  assert.equal(dug.extent(), null);
});
