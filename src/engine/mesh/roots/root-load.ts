/** @central Everything about the stone roots that takes long to work out, made in one go and packed into plain arrays that can be handed from one thread to another without copying: the skin in tiles, with how much open air every corner sees, the grass that stands on the lawns, every plant of the jungle, and the bare skin the feet are read from, already sorted by place. A corner of a strewn rock yields `STREWN_YIELDS`, which no corner of the ground ever does, so the card knows that no grass grows on it. */
import { cross, distanceBetween, dot, normalize, sub } from '../../math/vec3.ts';
import type { Patient } from '../../math/patience.ts';
import { wetShareAt } from '../../world/roots/over-water.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import type { GroundCells, RootSkin } from '../../world/roots/root-ground.ts';
import type { RootShape } from '../../world/roots/root-shape.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { CAVE_MESH, CAVE_VERTEX_BYTES } from '../cave/cave-mesh.ts';
import type { RockSkin } from '../cave/cave-load.ts';
import type { WritingMesh } from '../cave/writing-mesh.ts';
import type { SignAtlas } from '../script/sign-atlas.ts';
import type { BoxTree } from '../../mappings/collision/index.ts';
import { type Building, type BuildingTile, joinedBuildings } from './buildings.ts';
import { feltBuildings } from './built-flesh.ts';
import type { CrystalField } from '../crystal/crystal-field.ts';
import { feltBuffersOf } from './felt-giant.ts';
import type { FarGarden } from './far-garden.ts';
import type { LightTreeBody } from './light-tree-body.ts';
import type { LightFlowers } from './light-trails.ts';
import { caveWaterBuffers, type CaveWaters } from './stream-mesh.ts';
import type { FarSparks } from '../../world/roots/far-sparks.ts';
import { bodiesOf, type GrownJungle } from './jungle-grown.ts';
import type { Jungle } from './jungle-sown.ts';
import type { RootSolid } from './root-mesh.ts';
import type { Sight } from './cave-sight.ts';
import { type LawnGround, lawnUnder } from './root-lawn.ts';
import type { Strands, StrandTile } from './root-strands.ts';

export const ROOT_LOAD = { tile: 24, run: 8, level: { up: 0.85, bends: 0.95 }, opens: [1.6, 5], openShares: [0.45, 0.55], byMouth: [4, 24], pause: 4096 } as const;
export const ROOT_VERTEX_BYTES = 20;
const YIELDS_AT = 18;
export const STREWN_YIELDS = 1;

const yieldsByte = (share: number): number => {
  const byte = Math.round(share * 255);
  return byte === STREWN_YIELDS ? 0 : byte;
};
const keepsMeasure = (byte: number): boolean => byte <= STREWN_YIELDS;

export interface StoneRun extends StrandTile {
  readonly isLevel: boolean;
}

export interface RootTile {
  readonly centre: Spot;
  readonly radius: number;
  readonly first: number;
  readonly count: number;
  readonly lawn: number;
  readonly runs: readonly StoneRun[];
}

export interface BuiltStones extends Strands {
  readonly tiles: readonly BuildingTile[];
  readonly felt: BoxTree;
}

export interface RootLand {
  readonly skin: RootSkin & { readonly grassUntil: number; readonly corners: Float32Array<ArrayBuffer>; readonly triangles: Uint32Array<ArrayBuffer> };
  readonly vertices: ArrayBuffer;
  readonly tiles: readonly RootTile[];
  readonly afar: Strands;
  readonly cells: GroundCells;
  readonly waters: CaveWaters;
}

export interface RootLoad extends RootLand {
  readonly signs: SignAtlas;
  readonly writing: WritingMesh;
  readonly strands: Strands;
  readonly built: BuiltStones;
  readonly jungle: Jungle;
  readonly posts: Float32Array<ArrayBuffer>;
  readonly grown: GrownJungle;
  readonly windows: Float32Array<ArrayBuffer>;
  readonly garden: FarGarden;
  readonly crystals: CrystalField;
  readonly lightTree: LightTreeBody;
  readonly sparks: FarSparks;
  readonly lightFlowers: LightFlowers;
}

export function opennessAt({ stone, plan: { pass } }: RootShape, [x, y, z]: Spot, [nx, ny, nz]: Spot): number {
  const outside = smoothstep(...ROOT_LOAD.byMouth, Math.hypot(x - pass[0], y - pass[1], z - pass[2]));
  return [CAVE_MESH.closedNear, CAVE_MESH.closedFar].reduce((sum, inCaves, which) => {
    const away = inCaves + (ROOT_LOAD.opens[which]! - inCaves) * outside;
    return sum + ROOT_LOAD.openShares[which]! * Math.max(0, Math.min(1, -stone(x + nx * away, y + ny * away, z + nz * away) / away));
  }, 0);
}

export interface RootDress {
  readonly sightOf: (corner: Spot, normal: Spot) => Sight;
  readonly yieldsAt: (corner: Spot) => number;
  readonly wrought: readonly [from: number, to: number];
}

export function* dressedPatiently(shape: RootShape, { corners, normals }: Pick<RootSolid, 'corners' | 'normals'>, { sightOf, yieldsAt, wrought }: RootDress): Patient<ArrayBuffer> {
  const count = corners.length / 3;
  const vertices = new ArrayBuffer(count * ROOT_VERTEX_BYTES);
  const metres = new Float32Array(vertices);
  const signed = new Int8Array(vertices);
  const shares = new Uint8Array(vertices);
  for (let index = 0; index < count; index++) {
    const [x, y, z] = [corners[index * 3]!, corners[index * 3 + 1]!, corners[index * 3 + 2]!];
    const [nx, ny, nz] = [normals[index * 3]!, normals[index * 3 + 1]!, normals[index * 3 + 2]!];
    const open = opennessAt(shape, [x, y, z], [nx, ny, nz]);
    const isWrought = index >= wrought[0] && index < wrought[1];
    const { tree, sky } = sightOf([x, y, z], [nx, ny, nz]);
    metres.set([x, y, z], index * (ROOT_VERTEX_BYTES / 4));
    const isStrewn = index >= wrought[1];
    const yields = isStrewn ? STREWN_YIELDS : yieldsByte(isWrought ? 0 : yieldsAt([x, y, z]));
    shares.set([Math.round(tree * 255), Math.round(sky * 255), yields, Math.round(wetShareAt([x, y, z]) * 255)], index * ROOT_VERTEX_BYTES + 16);
    signed.set([nx, ny, nz, open * 2 - 1].map((share) => Math.round(Math.max(-1, Math.min(1, share)) * 127)), index * ROOT_VERTEX_BYTES + 12);
    if (index % ROOT_LOAD.pause === 0) yield;
  }
  return vertices;
}

export function wallsNear([x, y, z]: Spot, reach: number, { corners, triangles }: RootSolid): RockSkin {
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

function isLevelIn(faces: readonly Spot[]): boolean {
  const { up, bends } = ROOT_LOAD.level;
  const middle = normalize([0, 1, 2].map((axis) => faces.reduce((sum, face) => sum + face[axis]!, 0)) as unknown as Spot);
  return middle[1] > up && faces.every((face) => dot(normalize(face), middle) > bends);
}

export function settledUnderLawns(vertices: ArrayBuffer, lawn: LawnGround, tiles: readonly RootTile[]): RootTile[] {
  const { triangles } = lawn;
  const shares = new Uint8Array(vertices);
  const yieldPlace = (corner: number): number => corner * ROOT_VERTEX_BYTES + YIELDS_AT;
  const settle = (first: number, count: number): void => {
    for (const corner of triangles.subarray(first, first + count)) {
      if (!keepsMeasure(shares[yieldPlace(corner)]!)) shares[yieldPlace(corner)] = 0;
    }
  };
  for (const { runs } of tiles) for (const { first, count, isLevel } of runs) {
    if (isLevel) settle(first, count);
    else for (let at = first; at < first + count; at += 3) if (lawnUnder(lawn, at) > 0) settle(at, 3);
  }
  const isStill = ({ first, count }: StoneRun): boolean => triangles.subarray(first, first + count).every((corner) => keepsMeasure(shares[yieldPlace(corner)]!));
  return tiles.map((tile) => ({ ...tile, runs: tile.runs.map((run) => ({ ...run, isLevel: isStill(run) })) }));
}

function runsOf(group: readonly number[], first: number, placeOf: (at: number) => Spot): { readonly ordered: readonly number[]; readonly runs: readonly StoneRun[] } {
  const cells = new Map<string, number[]>();
  for (const at of group) {
    const key = placeOf(at).map((metres) => Math.floor(metres / ROOT_LOAD.run)).join();
    const cell = cells.get(key);
    if (cell) cell.push(at);
    else cells.set(key, [at]);
  }
  let next = first;
  const runs = [...cells.values()].map((cell): StoneRun => {
    const places = cell.flatMap((at) => [placeOf(at), placeOf(at + 1), placeOf(at + 2)]);
    const spans = [0, 1, 2].map((axis) => [Math.min(...places.map((place) => place[axis]!)), Math.max(...places.map((place) => place[axis]!))] as const);
    const centre = spans.map(([least, most]) => (least + most) / 2) as unknown as Spot;
    const faces = cell.map((at) => cross(sub(placeOf(at + 1), placeOf(at)), sub(placeOf(at + 2), placeOf(at))));
    const run = { isLevel: isLevelIn(faces), centre, radius: Math.max(...places.map((place) => distanceBetween(place, centre))), first: next, count: cell.length * 3 };
    next += run.count;
    return run;
  });
  return { ordered: [...cells.values()].flat(), runs };
}

export function tiled({ corners, triangles }: RootSolid, lawnAt: (triangle: number) => number, isDrawn: (corner: number) => boolean = () => true): { readonly sorted: Uint32Array<ArrayBuffer>; readonly tiles: RootTile[] } {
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
    const [seen, felt] = [true, false].map((isSeen) => group.filter((at) => isDrawn(triangles[at]!) === isSeen)) as [number[], number[]];
    const { ordered, runs } = runsOf(seen, first, (corner) => [0, 1, 2].map((axis) => corners[triangles[corner]! * 3 + axis]!) as unknown as Spot);
    [...ordered, ...felt].forEach((at, order) => {
      sorted.set([triangles[at]!, triangles[at + 1]!, triangles[at + 2]!], first + order * 3);
      lawn += lawnAt(at);
      for (let corner = at; corner < at + 3; corner++) square = Math.max(square, centre.reduce((sum, metres, axis) => sum + (corners[triangles[corner]! * 3 + axis]! - metres) ** 2, 0));
    });
    tiles.push({ centre, radius: Math.sqrt(square), first, count: group.length * 3, lawn, runs });
    first += group.length * 3;
  }
  return { sorted, tiles };
}

export function* builtPatiently(shape: RootShape, buildings: readonly Building[], dress: Pick<RootDress, 'sightOf' | 'yieldsAt'>): Patient<BuiltStones> {
  const { solid, tiles } = joinedBuildings(buildings);
  yield;
  const felt = feltBuildings(buildings);
  yield;
  return { felt, vertices: yield* dressedPatiently(shape, solid, { ...dress, wrought: [0, Infinity] }), triangles: Uint32Array.from(solid.triangles), tiles };
}

export const landBuffersOf = ({ skin, vertices, afar, cells, waters }: RootLand): ArrayBuffer[] => [skin.corners.buffer, skin.triangles.buffer, vertices, afar.vertices, afar.triangles.buffer, cells.starts.buffer, cells.listed.buffer, ...caveWaterBuffers(waters)];

export const rootBuffersOf = (load: RootLoad): ArrayBuffer[] => {
  const { signs, writing, strands, built, jungle, posts, grown, windows, garden, crystals, lightTree, sparks, lightFlowers } = load;
  return [...landBuffersOf(load), lightFlowers.rows, crystals.rows.buffer, built.vertices, built.triangles.buffer, built.felt.places.buffer as ArrayBuffer, built.felt.triangles.buffer as ArrayBuffer, built.felt.boxes.buffer as ArrayBuffer, ...[garden.body, lightTree.near, lightTree.afar].flatMap(({ vertices: body, triangles }) => [body, triangles.buffer]), sparks.rows.buffer, windows.buffer, ...[lightTree.felt, ...[...grown.values()].flat().flatMap(({ felt }) => felt ?? [])].flatMap(feltBuffersOf), ...[...grown.values()].flat().flatMap(bodiesOf).flatMap(({ vertices: body, triangles }) => [body, triangles.buffer]), jungle.rows.buffer, posts.buffer, jungle.lays.buffer, strands.vertices, strands.triangles.buffer, ...signs.copies.map(({ buffer }) => buffer), writing.vertices.buffer as ArrayBuffer];
};
