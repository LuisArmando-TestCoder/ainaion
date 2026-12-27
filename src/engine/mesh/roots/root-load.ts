/** @central Everything about the stone roots that takes long to work out, made in one go and packed into plain arrays that can be handed from one thread to another without copying: the skin in tiles, with how much open air every corner sees, the grass that stands on the lawns, and the bare skin the feet are read from. */
import type { Patient } from '../../math/patience.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import type { RootSkin } from '../../world/roots/root-ground.ts';
import { type RootShape, shapeRoots } from '../../world/roots/root-shape.ts';
import { roomHolding, writeInRoom } from '../../world/roots/rooms.ts';
import { CAVE_VERTEX_BYTES } from '../cave/cave-mesh.ts';
import type { RockSkin } from '../cave/cave-load.ts';
import { layWriting, WRITING_VERTEX_FLOATS, type WritingMesh } from '../cave/writing-mesh.ts';
import { bakeSignsPatiently, type SignAtlas } from '../script/sign-atlas.ts';
import { type RootSolid, skinRootsPatiently } from './root-mesh.ts';

export const ROOT_LOAD = { tile: 24, opens: [1.6, 5], openShares: [0.45, 0.55], grass: { perSquare: 11, levelFrom: 0.86, keepsFromRooms: 1.6, seed: 41 }, pause: 4096 } as const;
export const ROOT_VERTEX_BYTES = 16;
export const ROOT_TUFT_FLOATS = 8;

export interface RootTile {
  readonly centre: Spot;
  readonly radius: number;
  readonly first: number;
  readonly count: number;
  readonly firstTuft: number;
  readonly tufts: number;
}

export interface RootLoad {
  readonly skin: RootSkin & { readonly corners: Float32Array<ArrayBuffer>; readonly triangles: Uint32Array<ArrayBuffer> };
  readonly vertices: ArrayBuffer;
  readonly tufts: Float32Array<ArrayBuffer>;
  readonly tiles: readonly RootTile[];
  readonly signs: SignAtlas;
  readonly writing: WritingMesh;
}

function* dressedPatiently({ stone }: RootShape, { corners, normals }: RootSolid): Patient<ArrayBuffer> {
  const count = corners.length / 3;
  const vertices = new ArrayBuffer(count * ROOT_VERTEX_BYTES);
  const metres = new Float32Array(vertices);
  const signed = new Int8Array(vertices);
  for (let index = 0; index < count; index++) {
    const [x, y, z] = [corners[index * 3]!, corners[index * 3 + 1]!, corners[index * 3 + 2]!];
    const [nx, ny, nz] = [normals[index * 3]!, normals[index * 3 + 1]!, normals[index * 3 + 2]!];
    const open = ROOT_LOAD.opens.reduce((sum, away, which) => sum + ROOT_LOAD.openShares[which]! * Math.max(0, Math.min(1, -stone(x + nx * away, y + ny * away, z + nz * away) / away)), 0);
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

function rankFrom(rows: number[], first: number): void {
  const tufts = Array.from({ length: rows.length / ROOT_TUFT_FLOATS - first }, (_, index) => rows.slice((first + index) * ROOT_TUFT_FLOATS, (first + index + 1) * ROOT_TUFT_FLOATS));
  tufts.sort((one, other) => one.at(-1)! - other.at(-1)!).forEach((tuft, index) => tuft.forEach((value, place) => (rows[(first + index) * ROOT_TUFT_FLOATS + place] = value)));
}

export function* loadRootsPatiently(): Patient<RootLoad> {
  const shape = shapeRoots();
  const solid = yield* skinRootsPatiently(shape);
  const { corners, normals, triangles } = solid;
  const vertices = yield* dressedPatiently(shape, solid);
  const { tile, grass } = ROOT_LOAD;
  const groups = new Map<string, number[]>();
  for (let at = 0; at < triangles.length; at += 3) {
    const key = [0, 1, 2].map((axis) => Math.floor(corners[triangles[at]! * 3 + axis]! / tile)).join();
    const group = groups.get(key);
    if (group) group.push(at);
    else groups.set(key, [at]);
  }
  yield;
  const dice = diceOf(grass.seed, 3);
  const sorted = new Uint32Array(triangles.length);
  const rows: number[] = [];
  let first = 0;
  const tiles: RootTile[] = [];
  for (const group of groups.values()) {
    const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    const firstTuft = rows.length / ROOT_TUFT_FLOATS;
    group.forEach((at, order) => {
      const own = [triangles[at]!, triangles[at + 1]!, triangles[at + 2]!] as const;
      sorted.set(own, first + order * 3);
      for (const corner of own) for (const axis of [0, 1, 2]) {
        low[axis] = Math.min(low[axis]!, corners[corner * 3 + axis]!);
        high[axis] = Math.max(high[axis]!, corners[corner * 3 + axis]!);
      }
      const [a, b, c] = own.map((corner) => corner * 3) as [number, number, number];
      const level = (normals[a + 1]! + normals[b + 1]! + normals[c + 1]!) / 3;
      if (level < grass.levelFrom || roomHolding(shape.plan.rooms, [corners[a]!, corners[a + 1]!, corners[a + 2]!], ROOT_LOAD.grass.keepsFromRooms)) return;
      const flat = Math.abs((corners[b]! - corners[a]!) * (corners[c + 2]! - corners[a + 2]!) - (corners[b + 2]! - corners[a + 2]!) * (corners[c]! - corners[a]!)) / 2;
      const wanted = Math.floor(flat * grass.perSquare + dice());
      for (let tuft = 0; tuft < wanted; tuft++) {
        const [u, v] = [Math.sqrt(dice()), dice()];
        const shares = [1 - u, u * (1 - v), u * v];
        const at = [0, 1, 2].map((axis) => corners[a + axis]! * shares[0]! + corners[b + axis]! * shares[1]! + corners[c + axis]! * shares[2]!);
        rows.push(...at, dice() * 2 * Math.PI, 0.6 + 0.8 * dice() * dice(), dice(), level, dice());
      }
    });
    rankFrom(rows, firstTuft);
    const centre = [0, 1, 2].map((axis) => (low[axis]! + high[axis]!) / 2) as unknown as Spot;
    tiles.push({ centre, radius: Math.hypot(...[0, 1, 2].map((axis) => high[axis]! - low[axis]!)) / 2, first, count: group.length * 3, firstTuft, tufts: rows.length / ROOT_TUFT_FLOATS - firstTuft });
    first += group.length * 3;
  }
  yield;
  const written = shape.plan.rooms.map((room) => layWriting(writeInRoom(room), wallsNear(room.hollow.heart, room.hollow.radius + 4, solid)));
  const writing: WritingMesh = {
    vertices: Float32Array.from(written.flatMap(({ vertices: own }) => [...own])),
    runs: written.flatMap(({ runs }, which) => runs.map((run) => ({ ...run, first: run.first + written.slice(0, which).reduce((sum, { vertices: own }) => sum + own.length / WRITING_VERTEX_FLOATS, 0) }))),
  };
  const signs = yield* bakeSignsPatiently();
  return { skin: { corners: corners as Float32Array<ArrayBuffer>, triangles: sorted }, vertices, tufts: Float32Array.from(rows.length > 0 ? rows : [0, 0, 0, 0, 0, 0, 0, 0]), tiles, signs, writing };
}

export const rootBuffersOf = ({ skin, vertices, tufts, signs, writing }: RootLoad): ArrayBuffer[] => [...signs.copies.map(({ buffer }) => buffer), writing.vertices.buffer as ArrayBuffer, skin.corners.buffer, skin.triangles.buffer, vertices, tufts.buffer];
