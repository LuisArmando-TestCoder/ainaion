import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { hurried } from '../src/engine/math/patience.ts';
import { looseEdges, ROOT_MESH, skinRootsPatiently } from '../src/engine/mesh/roots/root-mesh.ts';
import { growStrandsPatiently, ROOT_STRANDS, strandsOver } from '../src/engine/mesh/roots/root-strands.ts';
import { type Lawn, ROOT_TUFT_FLOATS, ROOT_TUFTS, sowTile } from '../src/engine/mesh/roots/root-tufts.ts';
import { PLATEAU, VOLUNA_CLOUDS } from '../src/engine/world/planets/voluna.ts';
import { intoWall, plainAt } from '../src/engine/world/roots/gorge.ts';
import { layRootGround, ROOT_GROUND } from '../src/engine/world/roots/root-ground.ts';
import { GREAT_CAVE } from '../src/engine/world/roots/great-cave.ts';
import { RIFT } from '../src/engine/world/roots/rift.ts';
import { ROOTS, spans, type Spot } from '../src/engine/world/roots/root-plan.ts';
import { metresInside, shapeRoots } from '../src/engine/world/roots/root-shape.ts';
import { rootSpace } from '../src/engine/world/roots/root-space.ts';
import { WORMHOLE } from '../src/engine/world/wormhole.ts';
import { PARKOUR } from '../src/engine/physics/parkour.ts';
import { GRAVITY } from '../src/engine/gravity/pull.ts';
import { STEP_UP } from '../src/engine/physics/walker.ts';
import { hoveringShare, isRooted, JUDGED, trianglesOf } from './support/hovering.ts';

const shape = shapeRoots();
const solid = hurried(skinRootsPatiently(shape));
const ground = layRootGround(solid);
const PACE = 0.5;
const JUMP_UP = PARKOUR.jump.speed ** 2 / (2 * GRAVITY);

interface Stand { readonly i: number; readonly k: number; readonly level: number }

const nameOf = ({ i, k, level }: Stand): string => `${i},${k},${Math.round(level * 4)}`;
const BESIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

function spread(start: Stand, onward: (stand: Stand, i: number, k: number) => readonly Stand[]): Map<string, Stand> {
  const reached = new Map([[nameOf(start), start]]);
  const queue = [start];
  for (let stand = queue.pop(); stand; stand = queue.pop()) {
    for (const [di, dk] of BESIDE) {
      for (const next of onward(stand, stand.i + di, stand.k + dk)) {
        if (reached.has(nameOf(next))) continue;
        reached.set(nameOf(next), next);
        queue.push(next);
      }
    }
  }
  return reached;
}

const stepTo = ({ level }: Stand, i: number, k: number, highest: number = STEP_UP): Stand | undefined => {
  const top = ground.topUnder(i * PACE, k * PACE, level, ROOT_GROUND.headroom);
  return top === undefined || top - level > highest ? undefined : { i, k, level: top };
};
const walkedFrom = (start: Stand, mostDrop: number): Map<string, Stand> =>
  spread(start, (stand, i, k) => {
    const next = stepTo(stand, i, k);
    return next && stand.level - next.level <= mostDrop ? [next] : [];
  });
const leadingTo = (end: Stand): Map<string, Stand> =>
  spread(end, (stand, i, k) => ground.storeys(i * PACE, k * PACE).map(({ top }) => ({ i, k, level: top })).filter((from) => from.level < -100 && stepTo(from, stand.i, stand.k, JUMP_UP)?.level === stand.level));

const comesOut = Math.ceil((RIFT.ball.inRoots + WORMHOLE.radius) / PACE);
const rift: Stand = { i: 0, k: comesOut, level: ground.topUnder(0, comesOut * PACE, 0, STEP_UP)! };
const [passX, passY, passZ] = shape.plan.pass;
const isAtPass = ({ i, k, level }: Stand): boolean => Math.abs(i * PACE - passX) <= 1 && Math.abs(k * PACE - passZ) <= 2 && Math.abs(level - passY) < 1.5;

test('one can walk from the rift to the pass into the caves without ever falling', () => {
  const reached = [...walkedFrom(rift, 1.2).values()];
  assert.ok(Math.abs(rift.level) < 0.3, `the rift opens onto level ground, not ${rift.level}`);
  assert.ok(reached.some(isAtPass), `${reached.length} places reached, the lowest at ${reached.reduce((lowest, { level }) => Math.min(lowest, level), 0)}`);
});

test('the giant filaments are paths: most of them can be walked onto from the rift, far out along the strand', () => {
  const reached = new Set([...walkedFrom(rift, 1.2).values()].map(({ i, k, level }) => `${i},${k},${Math.round(level / 3)}`));
  const isWalked = ([x, y, z]: Spot, girth: number): boolean => [-1, 0, 1].some((storey) => [-1, 0, 1].some((di) => [-1, 0, 1].some((dk) => reached.has(`${Math.round(x / PACE) + di},${Math.round(z / PACE) + dk},${Math.round((y + girth * 0.34) / 3) + storey}`))));
  const strands = shape.plan.roots.filter(({ kind }) => kind === 'strand');
  const walked = strands.filter(({ points }) => {
    const { at, girth } = points[Math.floor(points.length * 0.6)]!;
    return isWalked(at, girth);
  });
  assert.ok(walked.length / strands.length > 0.6, `${walked.length} of ${strands.length} strands`);
});

test('whoever falls into the deep can walk and jump to the pass', () => {
  const fallen: Stand[] = [];
  for (let i = -100; i <= 100; i += 8) {
    for (let k = 80; k <= 640; k += 8) {
      const lowest = ground.storeys(i * PACE, k * PACE).at(-1);
      if (lowest && lowest.top < -120 && Math.abs(i * PACE) < 50 && ground.roofOver(i * PACE, k * PACE, lowest.top) > lowest.top + ROOT_GROUND.headroom) fallen.push({ i, k, level: lowest.top });
    }
  }
  const [endI, endK] = [Math.round(passX / PACE), Math.round(passZ / PACE) - 3];
  const leads = leadingTo({ i: endI, k: endK, level: ground.storeys(endI * PACE, endK * PACE).at(-1)!.top });
  const stuck = fallen.filter((stand) => !leads.has(nameOf(stand)));
  assert.ok(fallen.length > 300, `${fallen.length} places in the deep`);
  assert.deepEqual(stuck, []);
});

test('there is ground under every place, so nobody falls out of the land', () => {
  for (let x = -110; x <= 110; x += 1.7) for (let z = 6; z <= 330; z += 1.9) assert.ok(ground.storeys(x, z).length > 0, `nothing under ${x}, ${z}`);
});

test('on all four sides the drawn skin ends level with the land beyond it, so there is no step to see or climb', () => {
  const { min, max } = shape.bounds;
  const between = (from: number, to: number): number[] => Array.from({ length: Math.floor((to - from) / 9) }, (_, index) => from + index * 9);
  const rim = [2, PLATEAU.opensWithin.least, PLATEAU.opensWithin.most].flatMap((inside) => [
    ...between(min[2] + inside, max[2] - inside).flatMap((z) => [[min[0] + inside, z], [max[0] - inside, z]] as const),
    ...between(min[0] + inside, max[0] - inside).flatMap((x) => [[x, min[2] + inside], [x, max[2] - inside]] as const),
  ]);
  const steps = rim.map(([x, z]) => Math.abs((ground.storeys(x, z)[0]?.top ?? -Infinity) - plainAt(x, z)));
  assert.ok(Math.max(...steps) < 0.1, `a step of ${Math.max(...steps)} m`);
});

test('the rock of the great cave is drawn without a gap one could see the sky through', () => {
  const { box: { min, max }, deep } = GREAT_CAVE;
  const placeOf = (corner: number): readonly number[] => [0, 1, 2].map((axis) => solid.corners[corner * 3 + axis]!);
  const isInCave = (corner: number): boolean => placeOf(corner).every((metres, axis) => metres > min[axis]! + 2 && metres < Math.min(max[axis]!, axis === 1 ? deep - 4 : Infinity) - 2);
  const skins = solid.parts!;
  const drawn = skins.at(-1)!.first;
  const skinOf = (corner: number): number => skins.findLastIndex(({ first }) => first <= corner);
  const inCave = Array.from({ length: drawn }, (_, corner) => corner).filter(isInCave);
  const isRunOver = (corner: number): boolean => inCave.some((other) => skinOf(other) !== skinOf(corner) && Math.hypot(...placeOf(other).map((metres, axis) => metres - placeOf(corner)[axis]!)) < ROOT_MESH.voxel);
  const rims = new Set(looseEdges(solid.triangles.filter((_, at) => solid.triangles[at - (at % 3)]! < drawn && solid.triangles[at - (at % 3) + 1]! < drawn && solid.triangles[at - (at % 3) + 2]! < drawn), drawn).flat().filter(isInCave));
  const gaps = [...rims].filter((corner) => !isRunOver(corner));
  assert.ok(gaps.length === 0, `${gaps.length} open corners of ${rims.size} with no other skin over them, such as ${gaps.slice(0, 12).map((corner) => placeOf(corner).map(Math.round).join()).join('  ')}`);
});

test('the ground is the drawn skin, and the drawn skin is the stone', () => {
  for (let x = -90; x <= 90; x += 3.1) {
    for (let z = 10; z <= 320; z += 3.7) {
      for (const { bottom, top } of ground.storeys(x, z)) {
        if (bottom > -Infinity && top - bottom > 3) assert.ok(shape.stone(x, (top + bottom) / 2, z) > -0.5, `stone between ${bottom} and ${top} at ${x}, ${z}`);
      }
    }
  }
});

test('where the skin folds over itself, no stone is imagined between the fold and what lies far below', () => {
  const faces = [{ y: -150, isTop: true }, { y: 66.9, isTop: false }, { y: 66.8, isTop: true }, { y: -65, isTop: true }, { y: -83, isTop: false }];
  const corners = Float32Array.from(faces.flatMap(({ y }) => [-1, y, -1, 3, y, -1, -1, y, 3]));
  const triangles = Uint32Array.from(faces.flatMap(({ isTop }, face) => (isTop ? [0, 2, 1] : [0, 1, 2]).map((corner) => face * 3 + corner)));
  assert.deepEqual(layRootGround({ corners, triangles }).storeys(0, 0), [{ bottom: -83, top: -65 }, { bottom: -Infinity, top: -150 }]);
});

test('every great span of the rift is whole from wall to wall, and none crosses a way one walks or the pass to the caves', () => {
  const { roots, pass } = shape.plan;
  const walked = roots.filter(({ kind }) => kind === 'way' || kind === 'winding' || kind === 'strand').flatMap(({ points }) => points.map(({ at }) => at));
  const spans = roots.filter(({ kind }) => kind === 'span');
  assert.equal(spans.length, ROOTS.spans.count);
  for (const { points } of spans) {
    for (const { at } of [points[0]!, points.at(-1)!]) assert.ok(shape.stone(at[0], at[1], at[2]) > 0 && intoWall(at[0], at[1], at[2]) > 0, `a span ends in the air at ${at.map(Math.round)}`);
    for (const { at } of points) assert.ok(shape.stone(at[0], at[1], at[2]) > 0, `a span is cut through at ${at.map(Math.round)}`);
  }
  for (const { points } of spans) for (const { at } of points) {
    assert.ok(Math.hypot(at[0] - pass[0], at[1] - pass[1], at[2] - pass[2]) > ROOTS.spans.clearOfPass);
    for (const spot of walked) assert.ok(Math.hypot(at[0] - spot[0], at[1] - spot[1], at[2] - spot[2]) > ROOTS.spans.clearOfWays - 1e-9);
  }
});

test('the skin has no open seam: wherever one piece of it ends, a hem goes down into the stone', () => {
  const { corners, triangles } = solid;
  const hemFrom = solid.parts!.at(-1)!.first;
  const deep = (corner: number): boolean => corner >= hemFrom;
  const loose = looseEdges(triangles, corners.length / 3);
  const open = loose.filter(([from, to]) => !deep(from) && !deep(to));
  assert.equal(solid.parts!.at(-1)!.rank, -1);
  assert.ok(loose.length > 1000 && open.length === 0, `${open.length} of ${loose.length} loose edges lie open at the skin`);
});

test('when the great spans find no room, the plan says so instead of trying for ever', () => {
  const everywhere = { kind: 'way', lawn: undefined, points: Array.from({ length: 4000 }, (_, index) => ({ at: [0, -100 + (index % 40) * 7, -260 + Math.floor(index / 40) * 9] as Spot, girth: 1 })) } as const;
  let turn = 0;
  assert.throws(() => spans(() => (turn = (turn * 16807 + 11) % 2147483647) / 2147483647, [everywhere], shape.plan.pass), /great spans found room/);
});

test('a place in the roots goes out to the world and back unchanged', () => {
  const space = rootSpace({ foot: [0, 421, 30], inward: [1, 0, 0] });
  for (const at of [[0, 0, 0], [60, -140, 300], [-80, 70, 40]] as const) {
    const world = space.worldOf(at);
    assert.ok(space.holds(world));
    space.localOf(world).forEach((metres, axis) => assert.ok(Math.abs(metres - at[axis]!) < 1e-6));
  }
  assert.ok(!space.holds([0, 421, 30]));
});

test('who is on Voluna stays there through its highest clouds and well above them', () => {
  const space = rootSpace({ foot: [0, 421, 30], inward: [1, 0, 0] });
  const highestCloud = VOLUNA_CLOUDS.top + Math.max(...VOLUNA_CLOUDS.towers.tall);
  for (const height of [0, VOLUNA_CLOUDS.bottom, VOLUNA_CLOUDS.top, highestCloud, highestCloud + 1000]) {
    const place = space.worldOf([700, height, 0]);
    space.settle(place);
    assert.ok(space.holds(place), `at ${height} m`);
  }
});

test('the strands are not stirred by what the land does beyond its heart, and crowd no tile', () => {
  const rim = [-500, 167, -540, -499, 167, -540, -500, 167, -539];
  const wider = { ...solid, corners: Float32Array.from([...rim, ...solid.corners]), normals: Float32Array.from([0, 1, 0, 0, 1, 0, 0, 1, 0, ...solid.normals]), triangles: solid.triangles.map((corner) => corner + rim.length / 3) };
  const [own, others] = [solid, wider].map((skin) => hurried(growStrandsPatiently(shape, skin)));
  assert.deepEqual(others!.tiles, own!.tiles);
  assert.ok(Buffer.from(own!.vertices).equals(Buffer.from(others!.vertices)));
  assert.ok(own!.tiles.length > 1000);
  for (const { count } of own!.tiles) assert.ok(count > 0 && count <= ROOT_STRANDS.most, `${count} points in one tile`);
});

test('no strand floats: every thick end of one lies in stone that is drawn', () => {
  const cell = 3;
  const { corners, triangles } = solid;
  const cellOf = (place: Vec3): Vec3 => [Math.floor(place[0] / cell), Math.floor(place[1] / cell), Math.floor(place[2] / cell)];
  const drawn = new Set(Array.from(new Set(triangles), (corner) => cellOf([corners[corner * 3]!, corners[corner * 3 + 1]!, corners[corner * 3 + 2]!]).join()));
  const isByDrawn = (place: Vec3): boolean => {
    const [i, j, k] = cellOf(place);
    const around = [-1, 0, 1];
    return around.some((x) => around.some((y) => around.some((z) => drawn.has([i + x, j + y, k + z].join()))));
  };
  const strands = hurried(strandsOver(shape, solid));
  const thickEnds = strands.flatMap(({ points, girths }) => [0, points.length - 1].filter((end) => girths[end]! > Math.max(...girths) / 4).map((end) => points[end]!));
  const floating = thickEnds.filter((end) => !isByDrawn(end) && shape.stone(...end) <= 0);
  assert.ok(strands.length > 3000, `${strands.length} strands`);
  assert.deepEqual(floating, []);
});

test('neither the stone nor its grass goes on past the land of the roots, and the grass thickens inward from its rim', () => {
  const { corners, triangles } = solid;
  const farthest = triangles.reduce((most, corner) => Math.min(most, metresInside(corners[corner * 3]!, corners[corner * 3 + 2]!)), 0);
  assert.ok(farthest > -ROOT_MESH.farVoxel * 1.5, `the stone reaches ${-farthest} m past the rim`);
  const lawn = { corners: Float32Array.from([460, 167, 0, 540, 167, 0, 460, 167, 80, 540, 167, 80]), triangles: Uint32Array.from([0, 2, 1, 1, 2, 3]), levelAt: () => 1, rooms: shape.plan.rooms, clue: [0, 0, 0] as const, grassUntil: Infinity };
  const sown = sowTile(lawn, { first: 0, count: 6 });
  const insides = Array.from({ length: sown.length / ROOT_TUFT_FLOATS }, (_, tuft) => metresInside(sown[tuft * ROOT_TUFT_FLOATS]!, sown[tuft * ROOT_TUFT_FLOATS + 2]!));
  const between = (from: number, to: number): number => insides.filter((metres) => metres >= from && metres < to).length;
  assert.ok(Math.min(...insides) > PLATEAU.opensWithin.least);
  assert.ok(between(20, 23) < between(23, 26) / 2 && between(23, 26) < between(40, 43) / 1.2);
});

test('in the land of roots the blades stand in the stone that is drawn, however steep it is', () => {
  const { corners, normals, triangles } = solid;
  const tiles = new Map<string, number[]>();
  for (let at = 0; at < triangles.length; at += 3) {
    const key = [0, 1, 2].map((axis) => Math.floor(corners[triangles[at]! * 3 + axis]! / JUDGED.tileMetres)).join(' ');
    const tile = tiles.get(key);
    if (tile) tile.push(at);
    else tiles.set(key, [at]);
  }
  const levelAt = (corner: number): number => normals[corner * 3 + 1]!;
  const lawnOver = (own: readonly number[]): Lawn => ({ corners, triangles: Uint32Array.from(own.flatMap((at) => [...triangles.subarray(at, at + 3)])), levelAt, rooms: [], clue: [0, 1e4, 0], grassUntil: Infinity });
  const isGrassy = (own: readonly number[]): boolean => own.filter((at) => levelAt(triangles[at]!) > ROOT_TUFTS.levelFrom).length > 300;
  const grassy = [...tiles.values()].filter(isGrassy);
  const every = Math.ceil(grassy.length / JUDGED.tiles);
  const shares = grassy.filter((_, index) => index % every === 0).map(lawnOver).flatMap((lawn) => {
    const tufts = sowTile(lawn, { first: 0, count: lawn.triangles.length });
    return tufts.length > 100 * ROOT_TUFT_FLOATS ? [hoveringShare(tufts, trianglesOf(corners, 3, lawn.triangles))] : [];
  });
  assert.ok(shares.length > JUDGED.tiles / 3, `${shares.length} tiles with grass`);
  console.log(shares.map((s) => (s * 100).toFixed(2)).join(' '));
  isRooted(shares.reduce((sum, share) => sum + share, 0) / shares.length, 'in the land of roots');
});
