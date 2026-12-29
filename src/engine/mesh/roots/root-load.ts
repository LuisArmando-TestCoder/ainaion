/** @central Everything about the stone roots that takes long to work out, made in one go and packed into plain arrays that can be handed from one thread to another without copying: the skin in tiles, with how much open air every corner sees, the grass that stands on the lawns, every plant of the jungle, and the bare skin the feet are read from, already sorted by place. */
import type { Patient } from '../../math/patience.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import { type GroundCells, groundCellsOf, type RootSkin } from '../../world/roots/root-ground.ts';
import { type RootShape, shapeRoots } from '../../world/roots/root-shape.ts';
import { JUNGLE_LAND } from '../../world/roots/jungle.ts';
import { greatWaySpots } from '../../world/planets/voluna-ways.ts';
import { writeInRoom } from '../../world/roots/rooms.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { CAVE_MESH, CAVE_VERTEX_BYTES } from '../cave/cave-mesh.ts';
import type { RockSkin } from '../cave/cave-load.ts';
import { layWriting, type WritingMesh } from '../cave/writing-mesh.ts';
import { joinedWriting } from '../script/flat-ink.ts';
import { clueOnRoot, ROOT_CLUE, writeOnRoot } from '../../world/clues/clue-walls.ts';
import { bakeSignsPatiently, type SignAtlas } from '../script/sign-atlas.ts';
import { LIGHT_TREE, lightTreePosts } from '../../world/roots/light-tree.ts';
import { withBenches, withStones } from './room-bench.ts';
import { templePosts } from '../../world/roots/far-temple.ts';
import { templeStones } from './far-temple-stones.ts';
import { type FarGarden, growFarGarden } from './far-garden.ts';
import { farRiverMesh, type StreamMesh } from './stream-mesh.ts';
import { type FarSparks, sowFarSparks } from '../../world/roots/far-sparks.ts';
import { bodiesOf, growJunglePatiently, type GrownJungle } from './jungle-grown.ts';
import { type Jungle, sowJunglePatiently } from './jungle-sown.ts';
import { type RootSolid, skinAfarPatiently, skinRootsPatiently } from './root-mesh.ts';
import { cutWindows } from './wall-windows.ts';
import { type Lawn, lawnUnder } from './root-tufts.ts';
import { growStrandsPatiently, type Strands } from './root-strands.ts';

export const ROOT_LOAD = { tile: 24, opens: [1.6, 5], openShares: [0.45, 0.55], byMouth: [4, 24], pause: 4096 } as const;
export const ROOT_VERTEX_BYTES = 16;

export interface RootTile {
  readonly centre: Spot;
  readonly radius: number;
  readonly first: number;
  readonly count: number;
  readonly lawn: number;
}

export interface RootLoad {
  readonly skin: RootSkin & { readonly corners: Float32Array<ArrayBuffer>; readonly triangles: Uint32Array<ArrayBuffer> };
  readonly vertices: ArrayBuffer;
  readonly tiles: readonly RootTile[];
  readonly signs: SignAtlas;
  readonly writing: WritingMesh;
  readonly strands: Strands;
  readonly afar: Strands;
  readonly jungle: Jungle;
  readonly grown: GrownJungle;
  readonly cells: GroundCells;
  readonly windows: Float32Array<ArrayBuffer>;
  readonly farRiver: StreamMesh;
  readonly garden: FarGarden;
  readonly sparks: FarSparks;
}

export function opennessAt({ stone, plan: { pass } }: RootShape, [x, y, z]: Spot, [nx, ny, nz]: Spot): number {
  const outside = smoothstep(...ROOT_LOAD.byMouth, Math.hypot(x - pass[0], y - pass[1], z - pass[2]));
  return [CAVE_MESH.closedNear, CAVE_MESH.closedFar].reduce((sum, inCaves, which) => {
    const away = inCaves + (ROOT_LOAD.opens[which]! - inCaves) * outside;
    return sum + ROOT_LOAD.openShares[which]! * Math.max(0, Math.min(1, -stone(x + nx * away, y + ny * away, z + nz * away) / away));
  }, 0);
}

function* dressedPatiently(shape: RootShape, { corners, normals }: RootSolid): Patient<ArrayBuffer> {
  const count = corners.length / 3;
  const vertices = new ArrayBuffer(count * ROOT_VERTEX_BYTES);
  const metres = new Float32Array(vertices);
  const signed = new Int8Array(vertices);
  for (let index = 0; index < count; index++) {
    const [x, y, z] = [corners[index * 3]!, corners[index * 3 + 1]!, corners[index * 3 + 2]!];
    const [nx, ny, nz] = [normals[index * 3]!, normals[index * 3 + 1]!, normals[index * 3 + 2]!];
    const open = opennessAt(shape, [x, y, z], [nx, ny, nz]);
    metres.set([x, y, z], index * 4);
    signed.set([nx, ny, nz, open * 2 - 1].map((share) => Math.round(Math.max(-1, Math.min(1, share)) * 127)), index * ROOT_VERTEX_BYTES + 12);
    if (index % ROOT_LOAD.pause === 0) yield;
  }
  return vertices;
}

function wallsNear([x, y, z]: Spot, reach: number, { corners, triangles }: RootSolid): RockSkin {
  const isNear = (corner: number): boolean => Math.hypot(corners[corner * 3]! - x, corners[corner * 3 + 1]! - y, corners[corner * 3 + 2]! - z) < reach;
  const own = new Map<number, number>();
  const kept: number[] = [];
  for (let at = 0; at < triangles.length; at += 3) {
    const three = [triangles[at]!, triangles[at + 1]!, triangles[at + 2]!];
    if (!three.every(isNear)) continue;
    for (const corner of three) {
      if (!own.has(corner)) own.set(corner, own.size);
      kept.push(own.get(corner)!);
    }
  }
  const stride = CAVE_VERTEX_BYTES / 4;
  const places = new Float32Array(own.size * stride);
  for (const [corner, index] of own) places.set(corners.subarray(corner * 3, corner * 3 + 3), index * stride);
  return { vertices: places.buffer, triangles: Uint16Array.from(kept), tiles: [{ centre: [x, y, z], radius: reach, first: 0, count: kept.length, baseVertex: 0 }] };
}

function tiled({ corners, triangles }: RootSolid, lawnAt: (triangle: number) => number): { readonly sorted: Uint32Array<ArrayBuffer>; readonly tiles: RootTile[] } {
  const { tile } = ROOT_LOAD;
  const groups = new Map<string, number[]>();
  for (let at = 0; at < triangles.length; at += 3) {
    const key = [0, 1, 2].map((axis) => Math.floor(corners[triangles[at]! * 3 + axis]! / tile)).join();
    const group = groups.get(key);
    if (group) group.push(at);
    else groups.set(key, [at]);
  }
  const sorted = new Uint32Array(triangles.length);
  const tiles: RootTile[] = [];
  let first = 0;
  for (const [key, group] of groups) {
    const centre = key.split(',').map((cell) => (Number(cell) + 0.5) * tile) as unknown as Spot;
    let [lawn, square] = [0, 0];
    group.forEach((at, order) => {
      sorted.set([triangles[at]!, triangles[at + 1]!, triangles[at + 2]!], first + order * 3);
      lawn += lawnAt(at);
      for (let corner = at; corner < at + 3; corner++) square = Math.max(square, centre.reduce((sum, metres, axis) => sum + (corners[triangles[corner]! * 3 + axis]! - metres) ** 2, 0));
    });
    tiles.push({ centre, radius: Math.sqrt(square), first, count: group.length * 3, lawn });
    first += group.length * 3;
  }
  return { sorted, tiles };
}

export function* loadRootsPatiently(): Patient<RootLoad> {
  const shape = shapeRoots();
  const solid = withStones(withBenches(yield* skinRootsPatiently(shape), shape.plan.rooms.flatMap(({ bench }) => bench ?? [])), [templeStones()]);
  const { corners, normals, triangles } = solid;
  const vertices = yield* dressedPatiently(shape, solid);
  const green: Lawn = { corners, triangles, levelAt: (corner) => normals[corner * 3 + 1]!, rooms: shape.plan.rooms, clue: clueOnRoot(shape.plan).at };
  const { sorted, tiles } = tiled(solid, (at) => lawnUnder(green, at));
  yield;
  const distant = yield* skinAfarPatiently(shape);
  const far = tiled(distant, () => 0);
  const afar: Strands = { vertices: yield* dressedPatiently(shape, distant), triangles: far.sorted, tiles: far.tiles };
  yield;
  const written = shape.plan.rooms.map((room) => layWriting(writeInRoom(room), wallsNear(room.hollow.heart, room.hollow.radius + 4, solid)));
  const { at } = clueOnRoot(shape.plan);
  const writing = joinedWriting([...written, layWriting(writeOnRoot(shape.plan), wallsNear(at, ROOT_CLUE.reach, solid))]);
  const strands = yield* growStrandsPatiently(shape, solid);
  const jungle = yield* sowJunglePatiently(solid, [...shape.plan.climb.points.map(({ at }) => at), ...greatWaySpots().map(([x, z]): Spot => [x, JUNGLE_LAND.above, z])]);
  const signs = yield* bakeSignsPatiently();
  const grown = yield* growJunglePatiently();
  const solidTrunks = Float32Array.from([...jungle.trunks, ...lightTreePosts().flatMap(([x, z, girth]) => [x, LIGHT_TREE.foot, z, girth]), ...templePosts().flat()]);
  const farRiver = farRiverMesh();
  yield;
  const garden = growFarGarden();
  yield;
  const sparks = sowFarSparks(shape.stone);
  const skin = { corners: corners as Float32Array<ArrayBuffer>, triangles: sorted, ...(solid.parts && { parts: solid.parts }) };
  return { skin, vertices, tiles, signs, writing, strands, afar, jungle: { ...jungle, trunks: solidTrunks }, grown, cells: groundCellsOf(skin), windows: cutWindows(solid), farRiver, garden, sparks };
}

export const rootBuffersOf = ({ skin, vertices, signs, writing, strands, afar, jungle, grown, cells, windows, farRiver, garden, sparks }: RootLoad): ArrayBuffer[] => [farRiver.corners.buffer, farRiver.triangles.buffer, garden.body.vertices, garden.body.triangles.buffer, sparks.rows.buffer, windows.buffer, cells.starts.buffer, cells.listed.buffer, ...[...grown.values()].flat().flatMap(bodiesOf).flatMap(({ vertices: body, triangles }) => [body, triangles.buffer]), jungle.rows.buffer, jungle.trunks.buffer, afar.vertices, afar.triangles.buffer, strands.vertices, strands.triangles.buffer, ...signs.copies.map(({ buffer }) => buffer), writing.vertices.buffer as ArrayBuffer, skin.corners.buffer, skin.triangles.buffer, vertices];
