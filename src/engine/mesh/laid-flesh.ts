/** @central The stones of every built wall as hands and feet meet them, out of the very faces and bonds the picture is laid from (laid-cells.ts). Space is cut into cubes. The first time somebody is in one, the plain faces about it are gathered and sorted into cells just as the thread does it for the eye, and each face becomes a `laidBody`, which lays a stone only when it is asked about. A work only says where it stands and which plain faces lie near a place. */
import { hurried } from '../math/patience.ts';
import { add, dot, scale, sub, type Vec3 } from '../math/vec3.ts';
import { laidBody, type LayeredBody, TOUCHED_BODY } from '../mappings/collision/index.ts';
import { STONE_BONDS, STONE_SHAPES, type WallCorner } from '../mappings/geometry/index.ts';
import type { BuiltFrame } from '../world/bridges/index.ts';
import type { Flesh } from './forest/tree-flesh.ts';
import { type Cell, indexedWallPatiently, LAID_CELLS, laidFaces, WALL_QUAD, type WallFaces, type WallMesh } from './laid-cells.ts';
import { WORK_VERTEX_FLOATS } from './work-shapes.ts';

export const LAID_FLESH = { cube: 2, near: 0.35, beside: 1, kept: 400, shelf: 32 } as const;

export type FacesNear = (middle: Vec3, within: number) => readonly WallFaces[];

export interface FleshedWork {
  readonly frame: BuiltFrame;
  readonly reach: number;
  readonly facesNear: FacesNear;
}

export type StoneFlesh = Pick<LayeredBody, 'outside'>;

export const localIn = ({ foot, ahead, up, aside }: BuiltFrame, point: Vec3): Vec3 => {
  const away = sub(point, foot);
  return [dot(away, ahead), dot(away, up), dot(away, aside)];
};

const SHELF = LAID_FLESH.shelf * WALL_QUAD;
const BOUNDS = 6;

function boundsOf(mesh: WallMesh, from: number, to: number): readonly number[] {
  const bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let corner = from; corner < to; corner += WORK_VERTEX_FLOATS) {
    for (let axis = 0; axis < 3; axis++) {
      const at = mesh[corner + axis]!;
      if (at < bounds[axis]!) bounds[axis] = at;
      if (at > bounds[axis + 3]!) bounds[axis + 3] = at;
    }
  }
  return bounds;
}

const isBeside = (bounds: ArrayLike<number>, first: number, middle: Vec3, within: number): boolean =>
  middle.every((each, axis) => bounds[first + axis]! < each + within && bounds[first + axis + 3]! > each - within);

export function shelved({ mesh, stones, marks }: WallFaces): (middle: Vec3, within: number) => WallFaces {
  const shelves = new Float32Array(Math.ceil(mesh.length / SHELF) * BOUNDS);
  for (let shelf = 0; shelf * BOUNDS < shelves.length; shelf++) shelves.set(boundsOf(mesh, shelf * SHELF, Math.min(mesh.length, (shelf + 1) * SHELF)), shelf * BOUNDS);
  return (middle, within) => {
    const quads: number[] = [];
    for (let shelf = 0; shelf * BOUNDS < shelves.length; shelf++) {
      if (!isBeside(shelves, shelf * BOUNDS, middle, within)) continue;
      for (let quad = shelf * SHELF; quad < Math.min(mesh.length, (shelf + 1) * SHELF); quad += WALL_QUAD) if (isBeside(boundsOf(mesh, quad, quad + WALL_QUAD), 0, middle, within)) quads.push(quad);
    }
    const near = new Float32Array(quads.length * WALL_QUAD);
    quads.forEach((quad, nth) => near.set(mesh.subarray(quad, quad + WALL_QUAD), nth * WALL_QUAD));
    const kept = <Value>(all: ReadonlyMap<number, Value> | undefined): ReadonlyMap<number, Value> => new Map(quads.flatMap((quad, nth) => (all?.has(quad) ? [[nth * WALL_QUAD, all.get(quad)!] as const] : [])));
    return { mesh: near, stones: kept(stones), marks: kept(marks) };
  };
}

const isNearBy = (corners: readonly WallCorner[], middle: Vec3, within: number): boolean => middle.every((each, axis) => {
  const values = corners.map(({ at }) => at[axis]!);
  return Math.min(...values) < each + within && Math.max(...values) > each - within;
});

const reaches = ({ kind, place }: Cell, middle: Vec3, within: number): boolean => {
  const size = LAID_CELLS.size[kind];
  return place.every((each, axis) => each * size < middle[axis]! + within && (each + 1) * size > middle[axis]! - within);
};

function feltAt(facesNear: FacesNear, middle: Vec3): readonly StoneFlesh[] {
  const { cube, near, beside } = LAID_FLESH;
  const wall = hurried(indexedWallPatiently(facesNear(middle, cube / 2 + beside)));
  return [...wall.cells.values()].filter((cell) => cell.kind !== 'carved' && reaches(cell, middle, cube / 2 + near + LAID_CELLS.size[cell.kind] / 2)).flatMap((cell) => [...laidFaces(wall, cell, (corners) => isNearBy(corners, middle, cube / 2 + near))].map(({ face, isMine }): StoneFlesh => {
    const kind = cell.kind as keyof typeof STONE_BONDS;
    return laidBody(face, { bond: STONE_BONDS[kind], shape: STONE_SHAPES[kind], isMine });
  }));
}

export function createLaidFlesh(facesNear: FacesNear): StoneFlesh {
  const cubes = new Map<string, readonly StoneFlesh[]>();
  const feltNear = (local: Vec3): readonly StoneFlesh[] => {
    const place = local.map((each) => Math.floor(each / LAID_FLESH.cube)) as unknown as Vec3;
    const key = place.join();
    const felt = cubes.get(key) ?? feltAt(facesNear, scale(add(place, [0.5, 0.5, 0.5]), LAID_FLESH.cube));
    cubes.delete(key);
    cubes.set(key, felt);
    if (cubes.size > LAID_FLESH.kept) cubes.delete(cubes.keys().next().value!);
    return felt;
  };
  return { outside: (local, within) => feltNear(local).reduce((least, { outside }) => Math.min(least, outside(local, within)), Math.max(within, LAID_FLESH.near)) };
}

export function createStoneFlesh(works: readonly FleshedWork[]): StoneFlesh {
  const laid = works.map(({ frame, reach, facesNear }) => ({ frame, reach, flesh: createLaidFlesh(facesNear) }));
  return {
    outside: (at, within) => {
      const here = laid.find(({ frame, reach }) => Math.hypot(...sub(at, frame.foot)) < reach);
      return here ? here.flesh.outside(localIn(here.frame, at), within) : Infinity;
    },
  };
}

export const besideStone = (wood: Flesh, stones: StoneFlesh | undefined): Flesh => (stones ? {
  ...wood,
  holds: (point) => wood.holds(point) || stones.outside(point, TOUCHED_BODY.asksOnlySide) < 0,
  freeAt: (point, within) => Math.min(wood.freeAt(point, within), stones.outside(point, within)),
} : wood);
