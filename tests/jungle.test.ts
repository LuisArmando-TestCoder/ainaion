import assert from 'node:assert/strict';
import { test } from 'node:test';
import { growJunglePlant } from '../src/engine/mesh/roots/jungle-plants.ts';
import { JUNGLE_ROW_FLOATS, sowJunglePatiently } from '../src/engine/mesh/roots/jungle-sown.ts';
import { apartBy } from '../src/engine/world/plant-spacing.ts';
import { apartIn, clumpAt } from '../src/engine/world/placement-rules.ts';
import { VOLUNA_BIOMES } from '../src/engine/world/planets/voluna.ts';
import { JUNGLE, JUNGLE_KINDS, JUNGLE_LAND, layTrunks, plainAt, planRoots, SALAR, saltShare, shapeRoots } from '../src/engine/world/index.ts';
import type { Spot } from '../src/engine/world/roots/root-plan.ts';

const step = 4;
const across = 60;
const corners = new Float32Array(across * across * 3);
const normals = new Float32Array(across * across * 3);
const triangles: number[] = [];
for (let row = 0; row < across; row++) for (let column = 0; column < across; column++) {
  const at = row * across + column;
  const [x, z] = [200 + column * step, 60 + row * step * 1.5];
  corners.set([x, plainAt(x, z), z], at * 3);
  normals.set([0, 1, 0], at * 3);
  if (row && column) triangles.push(at, at - 1, at - across, at - 1, at - across - 1, at - across);
}
const path = planRoots().climb.points.map(({ at }) => at);
const sowing = sowJunglePatiently({ corners, normals, triangles: Uint32Array.from(triangles) }, path);
let sown = sowing.next();
while (!sown.done) sown = sowing.next();
const jungle = sown.value;

test('the jungle is thick, keeps to the land, and leaves the way up and the salt open', () => {
  assert.ok(jungle.rows.length / JUNGLE_ROW_FLOATS > 1500);
  for (let at = 0; at < jungle.rows.length; at += JUNGLE_ROW_FLOATS) {
    const [x, y, z] = [jungle.rows[at]!, jungle.rows[at + 1]!, jungle.rows[at + 2]!];
    assert.ok(Math.abs(y - plainAt(x, z)) < 0.6);
    assert.ok(saltShare(x, z) < 0.45);
  }
  for (let at = 0; at < jungle.trunks.length; at += 4) {
    const [x, , z, girth] = jungle.trunks.subarray(at, at + 4) as unknown as [number, number, number, number];
    assert.ok(path.every(([px, py, pz]) => py < JUNGLE_LAND.above || Math.hypot(px - x, pz - z) > girth + 1));
  }
});

test('a trunk stops a step toward its heart and lets one out again', () => {
  const trunks = layTrunks(jungle.trunks);
  const [x, y, z, girth] = jungle.trunks as unknown as [number, number, number, number];
  const [outside, edge]: [Spot, Spot] = [[x + girth + 0.1, y + 0.5, z], [x + girth - 0.1, y + 0.5, z]];
  assert.ok(trunks.holds(edge) && trunks.stops(outside, edge));
  assert.ok(!trunks.holds(outside) && !trunks.stops(edge, outside));
});

test('every plant has a whole body near by and a sparer one far off', () => {
  for (const kind of JUNGLE_KINDS) {
    const [near, far] = [growJunglePlant(kind, true), growJunglePlant(kind, false)];
    assert.ok(far.triangles.length < near.triangles.length && far.triangles.length > 0, kind);
    assert.ok(new Float32Array(near.vertices).length && JUNGLE[kind].seen > 0);
  }
});

test('the salt lies level under its film', () => {
  const { stone } = shapeRoots();
  for (const [x, z] of [[300, 460], [380, 520], [420, 700]] as const) {
    assert.ok(stone(x, SALAR.level - 1, z) > 0 && stone(x, SALAR.level + 1, z) < 0);
  }
});

test('no plant of the jungle grows through another, and those that grow in clumps stand as close as their rule lets them', () => {
  const apart = apartIn(VOLUNA_BIOMES.jungle!);
  const plants = jungle.runs.flatMap(({ kind, first, count }) => Array.from({ length: count }, (_, index) => {
    const at = (first + index) * JUNGLE_ROW_FLOATS;
    return { kind, spot: [jungle.rows[at]!, jungle.rows[at + 1]!, jungle.rows[at + 2]!] as const, size: jungle.rows[at + 4]! };
  }));
  assert.ok(plants.length > 200);
  plants.forEach((plant, index) => plants.slice(index + 1).forEach((other) => assert.ok(apartBy(plant.spot, other.spot) >= apart(plant, other) - 1e-3)));
});

test('what grows in clumps stands only in them, taller at the heart and leaning outward toward the rim', () => {
  const { clumps, inClump } = JUNGLE.fern;
  const ferns = jungle.runs.filter(({ kind }) => kind === 'fern').flatMap(({ first, count }) => Array.from({ length: count }, (_, index) => Array.from(jungle.rows.subarray((first + index) * JUNGLE_ROW_FLOATS, (first + index + 1) * JUNGLE_ROW_FLOATS))));
  assert.ok(ferns.length > 100);
  for (const [x, , z, , , , , , awayX, awayZ, leans, sways] of ferns) {
    const clump = clumpAt(clumps!, x!, z!);
    assert.ok(clump);
    assert.ok(Math.abs(awayX! - clump.away[0]) < 1e-5 && Math.abs(awayZ! - clump.away[1]) < 1e-5);
    assert.ok(leans! <= inClump!.leans * clump.outward * 1.3 + 1e-6 && sways! >= 1);
  }
  const mean = (rows: readonly number[][]): number => rows.reduce((sum, row) => sum + row[4]!, 0) / rows.length;
  const [heart, rim] = [ferns.filter(([x, , z]) => clumpAt(clumps!, x!, z!)!.outward < 0.35), ferns.filter(([x, , z]) => clumpAt(clumps!, x!, z!)!.outward > 0.75)];
  assert.ok(mean(heart) > mean(rim) * 1.15);
});
