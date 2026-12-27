import assert from 'node:assert/strict';
import { test } from 'node:test';
import { growSmallPlant } from '../src/engine/mesh/roots/jungle-plants.ts';
import { growJungleTree } from '../src/engine/mesh/roots/jungle-trees.ts';
import { JUNGLE_MATTER, JUNGLE_VERTEX_FLOATS, MATTER_STEP, type PlantBody } from '../src/engine/mesh/roots/plant-body.ts';
import { JUNGLE_ROW_FLOATS, sowJunglePatiently } from '../src/engine/mesh/roots/jungle-sown.ts';
import { apartBy } from '../src/engine/world/plant-spacing.ts';
import { apartIn, clumpAt } from '../src/engine/world/placement-rules.ts';
import { VOLUNA_BIOMES } from '../src/engine/world/planets/voluna.ts';
import { type GiantKind, isGiant, JUNGLE, JUNGLE_KINDS, JUNGLE_LAND, JUNGLE_TREES, jungleShare, layTrunks, plainAt, planRoots, SALAR, saltShare, shapeRoots } from '../src/engine/world/index.ts';
import { growLimbs } from '../src/engine/mesh/roots/tree-limbs.ts';
import { trunkOf } from '../src/engine/mesh/roots/tree-trunk.ts';
import { planTree } from '../src/engine/world/roots/jungle-trees.ts';
import type { Spot } from '../src/engine/world/roots/root-plan.ts';

const step = 4;
const across = 70;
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
    const [x, , z, girth] = jungle.trunks.subarray(at, at + 4) as unknown as [number, number, number, number, number];
    assert.ok(path.every(([px, py, pz]) => py < JUNGLE_LAND.above || Math.hypot(px - x, pz - z) > girth + 1));
  }
});

test('a trunk stops a step toward its heart and lets one out again', () => {
  const trunks = layTrunks(jungle.trunks.slice(0, 4));
  const [x, y, z, girth] = jungle.trunks as unknown as [number, number, number, number];
  const [outside, edge]: [Spot, Spot] = [[x + girth + 0.1, y + 0.5, z], [x + girth - 0.1, y + 0.5, z]];
  assert.ok(trunks.holds(edge) && trunks.stops(outside, edge));
  assert.ok(!trunks.holds(outside) && !trunks.stops(edge, outside));
});

const GIANT_FORMS = JUNGLE_KINDS.filter(isGiant).flatMap((kind) => Array.from({ length: JUNGLE_TREES[kind].forms }, (_, form): readonly [GiantKind, number] => [kind, form]));

function cornersOf({ vertices, triangles }: PlantBody) {
  const [metres, bytes] = [new Float32Array(vertices), new Uint8Array(vertices)];
  const placeOf = (corner: number): Spot => [0, 1, 2].map((axis) => metres[corner * JUNGLE_VERTEX_FLOATS + axis]!) as unknown as Spot;
  const isBark = (corner: number): boolean => Math.floor(bytes[corner * JUNGLE_VERTEX_FLOATS * 4 + 28]! / MATTER_STEP) === JUNGLE_MATTER.bark;
  return { placeOf, isBark, triangles };
}

test('every plant has a whole body near by and a sparer one far off', () => {
  for (const kind of JUNGLE_KINDS) {
    if (isGiant(kind)) continue;
    const [near, far] = [growSmallPlant(kind, true), growSmallPlant(kind, false)];
    assert.ok(far.triangles.length < near.triangles.length && far.triangles.length > 0, kind);
  }
  for (const [kind, form] of GIANT_FORMS) {
    const [whole, spare, far, distant, speck] = (['whole', 'spare', 'far', 'distant', 'speck'] as const).map((detail) => growJungleTree(kind, form, detail).triangles.length / 3) as [number, number, number, number, number];
    assert.ok(whole < 200000 && spare < 45000 && far < 10000 && distant < 1600 && speck < 600, `${kind} ${form}: ${whole}, ${spare}, ${far}, ${distant}, ${speck}`);
  }
});

test('all the wood of a giant is closed, down to the one open ring deep under its trunk', () => {
  for (const [kind, form] of GIANT_FORMS) {
    const { placeOf, isBark, triangles } = cornersOf(growJungleTree(kind, form, 'whole'));
    const uses = new Map<string, number>();
    for (let at = 0; at < triangles.length; at += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
      const [one, other] = [triangles[at + a]!, triangles[at + b]!];
      if (!isBark(one)) continue;
      const key = one < other ? `${one},${other}` : `${other},${one}`;
      uses.set(key, (uses.get(key) ?? 0) + 1);
    }
    const starts = [...uses].filter(([, count]) => count === 1).map(([key]) => placeOf(Number(key.split(',')[0])));
    const open = starts.filter(([, y]) => y > -1);
    assert.deepEqual(open.map((place) => place.map((metres) => metres.toFixed(2)).join()), [], `${kind} ${form}`);
  }
});

test('every giant shows a neck of bare trunk between its buttresses and its lowest limb', () => {
  for (const [kind, form] of GIANT_FORMS) {
    const plan = planTree(kind, form);
    const trunk = trunkOf(plan);
    const roots = Math.max(...plan.buttresses.map(({ tall }) => tall));
    const limb = Math.min(...growLimbs(plan, trunk).filter(({ order }) => order === 0).map(({ points }) => points[0]![1]));
    assert.ok(roots < limb * 0.52 && limb - roots > 4 * trunk.girthAt(limb), `${kind} ${form}: roots to ${roots}, limbs from ${limb}`);
  }
});

test('the roots and buttresses of a giant go under the ground on every side', () => {
  for (const [kind, form] of GIANT_FORMS) {
    const { placeOf, isBark, triangles } = cornersOf(growJungleTree(kind, form, 'whole'));
    const low = [...new Set(triangles)].filter(isBark).map(placeOf).filter(([, y]) => y < -0.12);
    const turns = new Set(low.map(([x, , z]) => Math.floor(((Math.atan2(z, x) / (2 * Math.PI) + 1) % 1) * 12)));
    assert.equal(turns.size, 12, `${kind} ${form}`);
  }
});

test('the giants grow fewer and younger toward the edge of the jungle', () => {
  const giants = Array.from({ length: jungle.runs.length }, (_, index) => jungle.runs[index]!).filter(({ kind }) => isGiant(kind)).flatMap(({ first, count }) => Array.from({ length: count }, (_, index) => Array.from(jungle.rows.subarray((first + index) * JUNGLE_ROW_FLOATS, (first + index) * JUNGLE_ROW_FLOATS + 5))));
  const shares = giants.map(([x, , z, , size]) => ({ share: jungleShare(x!, z!, JUNGLE_LAND.thinsToEdge.flora.trees), size: size! }));
  const mean = (rows: readonly { readonly size: number }[]): number => rows.reduce((sum, { size }) => sum + size, 0) / rows.length;
  const [young, old] = [shares.filter(({ share }) => share < 0.6), shares.filter(({ share }) => share > 0.9)];
  assert.ok(young.length > 5 && old.length > young.length && mean(young) < 0.8 * mean(old), `${young.length} at ${mean(young)}, ${old.length} at ${mean(old)}`);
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
    assert.ok(Math.hypot(awayX! - clump.away[0], awayZ! - clump.away[1]) < 1e-4);
    assert.ok(leans! <= inClump!.leans * clump.outward * 1.3 + 1e-6 && -sways! >= 1, 'a palm sways and is marked as one that does not yield to the being');
  }
  const mean = (rows: readonly number[][]): number => rows.reduce((sum, row) => sum + row[4]!, 0) / rows.length;
  const [heart, rim] = [ferns.filter(([x, , z]) => clumpAt(clumps!, x!, z!)!.outward < 0.35), ferns.filter(([x, , z]) => clumpAt(clumps!, x!, z!)!.outward > 0.75)];
  assert.ok(mean(heart) > mean(rim) * 1.15);
});

test('only bark says where it lies in the grain of its wood, for elsewhere that place holds a leaf or petal on its root', () => {
  for (const kind of JUNGLE_KINDS) {
    if (isGiant(kind)) continue;
    const { vertices } = growSmallPlant(kind, true);
    const [metres, bytes] = [new Float32Array(vertices), new Uint8Array(vertices)];
    for (let corner = 0; corner < metres.length; corner += JUNGLE_VERTEX_FLOATS) {
      const isBark = Math.floor(bytes[corner * 4 + 28]! / MATTER_STEP) === JUNGLE_MATTER.bark;
      assert.ok(isBark || Math.hypot(metres[corner + 3]!, metres[corner + 4]!, metres[corner + 5]!) < 3, kind);
    }
  }
});
