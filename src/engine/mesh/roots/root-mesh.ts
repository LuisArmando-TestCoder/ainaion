/** @central The skin of the stone roots in cubes. All cubes stand on one lattice (stone-lattice.ts), so neighbours meet without a seam. Crumbs that touch nothing are left out. What comes out is both what is drawn and what is stood on. */
import type { Patient } from '../../math/patience.ts';
import { metresInside, ROOT_STONE, type RootShape } from '../../world/roots/root-shape.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import { GREAT_CAVE } from '../../world/roots/great-cave.ts';
import type { Box } from '../../world/density/density.ts';
import type { RootSkin, SkinPart } from '../../world/roots/root-ground.ts';
import { GORGE } from '../../world/roots/gorge.ts';
import { outOfCaveMetres } from '../../world/roots/pass-metres.ts';
import { CAVE_MESH } from '../cave/cave-mesh.ts';
import { surfaceNet } from '../cave/surface-net.ts';
import { isMixed, STONE_LATTICE, type StoneCube, stoneCubes } from './stone-lattice.ts';

export const ROOT_MESH = { voxel: 1.75, farVoxel: 3.5, afar: { voxel: 3.5, crumb: 500, outside: 7, outsideCrumb: 60 }, rough: { voxel: 7, crumb: 125, outside: 14, outsideCrumb: 15 }, farCrumb: 60, laps: 10, ownsFrom: 3.5, patch: { voxel: 1.25, crumb: 60 }, mouth: { voxel: CAVE_MESH.voxel, from: [-22.5, -7.5, -18], to: [22.5, 30, 12], laps: 3, ownsFrom: 2, crumb: 60 }, crumb: 7000, skirt: 2.4, lip: { under: 26, rounds: 3 } } as const;

export const FAR_SKIN = {
  halls: { min: [-107, -277, -272], max: [50.5, -172, 16.75] },
  mountain: { min: [-317, -277, -429.5], max: [-107, -119.5, -167] },
  chimney: { min: [-264.5, -119.5, -324.5], max: [-212, 195.5, -272] },
  gallery: { min: [-369.5, -277, -324.5], max: [-317, -224.5, 43] },
  climb: { min: [-422, -277, 43], max: [-264.5, 38, 358] },
  doline: { min: [-422, -119.5, 358], max: [-264.5, 195.5, 515.5] },
} as const satisfies Readonly<Record<string, Box>>;

const CELL_KEY = 64;
const NOWHERE: readonly Box[] = [];
const EVERYWHERE: Box = { min: [-Infinity, -Infinity, -Infinity], max: [Infinity, Infinity, Infinity] };

export interface RootSolid extends RootSkin {
  readonly normals: Float32Array;
}

const caveBelow = (voxel: number): Box => {
  const cube = STONE_LATTICE.cells * voxel;
  const { min: core } = ROOT_STONE.core;
  const { min, max } = GREAT_CAVE.box;
  const onLattice = (metres: number, axis: number): number => core[axis]! + Math.floor((metres - core[axis]!) / cube) * cube;
  return { min: [onLattice(min[0], 0), onLattice(min[1], 1), onLattice(min[2], 2)], max: [max[0], core[1], max[2]] };
};

const farBoxes = (voxel: number): readonly Box[] => {
  const { halls, ...others } = FAR_SKIN;
  return [{ min: halls.min, max: [halls.max[0], halls.max[1], caveBelow(voxel).min[2]] }, ...Object.values(others)];
};

export const besideCore = (voxel: number): readonly Box[] => [caveBelow(voxel), ...farBoxes(voxel)];

export type CubesIn = (box: Box, voxel: number) => Iterable<StoneCube | undefined>;

function* rawSkinPatiently(shape: Pick<RootShape, 'stone' | 'techniqueIn' | 'bounds'>, voxel: number, beside: readonly Box[] = [], cubesIn: CubesIn = (box) => stoneCubes(shape, box, voxel)): Patient<{ corners: number[]; normals: number[]; triangles: number[] }> {
  const [corners, normals, triangles]: [number[], number[], number[]] = [[], [], []];
  const known = new Map<string, number>();
  for (const box of [shape.bounds, ...beside]) for (const cube of cubesIn(box, voxel)) {
    if (cube === undefined) {
      yield;
      continue;
    }
    const { from, values, size } = cube;
    if (!isMixed(cube)) continue;
    const net = surfaceNet({ across: size, tall: size, away: size, values });
    const own = Array.from({ length: net.corners.length / 3 }, (_, index): number => {
      const at = from.map((metres, axis) => metres + net.corners[index * 3 + axis]! * voxel);
      const cell = net.cells[index]!;
      const key = [cell % size, Math.floor(cell / size) % size, Math.floor(cell / size ** 2)].map((step, axis) => Math.round((from[axis]! + step * voxel) * CELL_KEY)).join();
      const met = known.get(key);
      if (met !== undefined) return met;
      const fresh = corners.length / 3;
      known.set(key, fresh);
      corners.push(...at);
      normals.push(net.normals[index * 3]!, net.normals[index * 3 + 1]!, net.normals[index * 3 + 2]!);
      return fresh;
    });
    for (const corner of net.triangles) triangles.push(own[corner]!);
  }
  return { corners, normals, triangles };
}

type IsCut = (x: number, z: number) => boolean;
const NEVER_CUT: IsCut = () => false;

function withoutCrumbs({ corners, normals, triangles }: { readonly corners: readonly number[]; readonly normals: readonly number[]; readonly triangles: readonly number[] }, crumb: number, isCut = NEVER_CUT): RootSolid {
  const parents = Uint32Array.from({ length: corners.length / 3 }, (_, index) => index);
  const rootOf = (corner: number): number => {
    let at = corner;
    while (parents[at] !== at) at = parents[at] = parents[parents[at]!]!;
    return at;
  };
  for (let at = 0; at < triangles.length; at += 3) for (const other of [1, 2]) parents[rootOf(triangles[at + other]!)] = rootOf(triangles[at]!);
  const sizes = new Uint32Array(parents.length);
  for (let at = 0; at < triangles.length; at += 3) sizes[rootOf(triangles[at]!)]! += isCut(corners[triangles[at]! * 3]!, corners[triangles[at]! * 3 + 2]!) ? crumb : 1;
  const places = new Int32Array(parents.length).fill(-1);
  const [keptCorners, keptNormals, kept]: [number[], number[], number[]] = [[], [], []];
  for (const corner of triangles) {
    if (sizes[rootOf(corner)]! < crumb) continue;
    if (places[corner] === -1) {
      places[corner] = keptCorners.length / 3;
      for (let axis = 0; axis < 3; axis++) {
        keptCorners.push(corners[corner * 3 + axis]!);
        keptNormals.push(normals[corner * 3 + axis]!);
      }
    }
    kept.push(places[corner]!);
  }
  return { corners: Float32Array.from(keptCorners), normals: Float32Array.from(keptNormals), triangles: Uint32Array.from(kept) };
}

function onlyOutside({ corners, normals, triangles }: RootSolid, boxes: readonly Box[], laps: Spot): RootSolid {
  const [lapX, lapY, lapZ] = laps;
  const corner = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z): Spot => [x * lapX, y * lapY, z * lapZ])));
  const isHeld = (at: Spot): boolean => boxes.some(({ min, max }) => at.every((metres, axis) => metres > min[axis]! && metres < max[axis]!));
  const isIn = (triangle: number): boolean => {
    const middle = [0, 1, 2].map((axis) => [0, 1, 2].reduce((sum, which) => sum + corners[triangles[triangle + which]! * 3 + axis]!, 0) / 3) as unknown as Spot;
    return corner.every((off) => isHeld([middle[0] + off[0], middle[1] + off[1], middle[2] + off[2]]));
  };
  const kept: number[] = [];
  for (let at = 0; at < triangles.length; at += 3) if (!isIn(at)) kept.push(triangles[at]!, triangles[at + 1]!, triangles[at + 2]!);
  return { corners, normals, triangles: Uint32Array.from(kept) };
}

function withoutOverhang({ corners, normals, triangles }: RootSolid): RootSolid {
  const isPast = (corner: number): boolean => metresInside(corners[corner * 3]!, corners[corner * 3 + 2]!) < 0;
  const kept: number[] = [];
  for (let at = 0; at < triangles.length; at += 3) if (![0, 1, 2].every((corner) => isPast(triangles[at + corner]!))) kept.push(triangles[at]!, triangles[at + 1]!, triangles[at + 2]!);
  return { corners, normals, triangles: Uint32Array.from(kept) };
}

function joined(one: RootSolid, other: RootSolid): RootSolid {
  const [corners, normals] = (['corners', 'normals'] as const).map((which) => {
    const all = new Float32Array(one[which].length + other[which].length);
    all.set(one[which]);
    all.set(other[which], one[which].length);
    return all;
  }) as [Float32Array, Float32Array];
  const triangles = new Uint32Array(one.triangles.length + other.triangles.length);
  triangles.set(one.triangles);
  triangles.set(other.triangles.map((corner) => corner + one.corners.length / 3), one.triangles.length);
  return { corners, normals, triangles };
}

function evenedAtLip({ corners, normals, triangles }: RootSolid): RootSolid {
  const { under, rounds } = ROOT_MESH.lip;
  const isLip = (corner: number): boolean => corners[corner * 3 + 1]! > GORGE.rim - under;
  let facing = normals;
  for (let round = 0; round < rounds; round++) {
    const pooled = Float32Array.from(facing);
    for (let at = 0; at < triangles.length; at += 3) for (let side = 0; side < 3; side++) {
      const [from, to] = [triangles[at + side]!, triangles[at + (side + 1) % 3]!];
      if (!isLip(from)) continue;
      for (let axis = 0; axis < 3; axis++) pooled[from * 3 + axis]! += facing[to * 3 + axis]!;
    }
    for (let corner = 0; corner < pooled.length / 3; corner++) {
      if (!isLip(corner)) continue;
      const long = Math.hypot(pooled[corner * 3]!, pooled[corner * 3 + 1]!, pooled[corner * 3 + 2]!) || 1;
      for (let axis = 0; axis < 3; axis++) pooled[corner * 3 + axis]! /= long;
    }
    facing = pooled;
  }
  return { corners, normals: facing, triangles };
}

export function looseEdges(triangles: ArrayLike<number>, count: number): [number, number][] {
  const met = new Map<number, number>();
  for (let at = 0; at < triangles.length; at += 3) for (let side = 0; side < 3; side++) {
    const [from, to] = [triangles[at + side]!, triangles[at + (side + 1) % 3]!];
    const key = Math.min(from, to) * count + Math.max(from, to);
    met.set(key, met.has(key) ? -1 : from * count + to);
  }
  return [...met.values()].filter((edge) => edge >= 0).map((edge) => [Math.floor(edge / count), edge % count]);
}

function skirted({ corners, normals, triangles }: RootSolid): RootSolid {
  const count = corners.length / 3;
  const loose = looseEdges(triangles, count);
  const below = new Map<number, number>();
  for (const edge of loose) for (const corner of edge) if (!below.has(corner)) below.set(corner, count + below.size);
  const [places, facing] = [new Float32Array((count + below.size) * 3), new Float32Array((count + below.size) * 3)];
  places.set(corners);
  facing.set(normals);
  for (const [corner, under] of below) for (let axis = 0; axis < 3; axis++) {
    places[under * 3 + axis] = corners[corner * 3 + axis]! - normals[corner * 3 + axis]! * ROOT_MESH.skirt;
    facing[under * 3 + axis] = normals[corner * 3 + axis]!;
  }
  const all = new Uint32Array(triangles.length + loose.length * 6);
  all.set(triangles);
  loose.forEach(([from, to], index) => all.set([below.get(from)!, to, from, below.get(from)!, below.get(to)!, to], triangles.length + index * 6));
  return { corners: places, normals: facing, triangles: all };
}

const sideways = (metres: number): Spot => [metres, 0, metres];
const columnsIn = ({ min, max }: Box, inset: number, lowest = -Infinity): Box => ({ min: [min[0] + inset, lowest, min[2] + inset], max: [max[0] - inset, Infinity, max[2] - inset] });

interface CoarseLook {
  readonly voxel: number;
  readonly crumb: number;
  readonly outside: number;
  readonly outsideCrumb: number;
}

interface CoarseSkin {
  readonly core: RootSolid;
  readonly outside: RootSolid;
}

function* skinCoarselyPatiently(shape: RootShape, { voxel, crumb, outside, outsideCrumb }: CoarseLook, cubesIn?: CubesIn): Patient<CoarseSkin> {
  const core = withoutCrumbs(yield* rawSkinPatiently({ ...shape, bounds: ROOT_STONE.core }, voxel, besideCore(voxel), cubesIn), crumb);
  const beyond = withoutOverhang(withoutCrumbs(yield* rawSkinPatiently(shape, outside), outsideCrumb));
  return { core, outside: onlyOutside(beyond, [ROOT_STONE.core, ...farBoxes(voxel)], sideways(ROOT_MESH.laps)) };
}

export function* skinAfarPatiently(shape: RootShape): Patient<RootSolid> {
  const { core, outside } = yield* skinCoarselyPatiently(shape, ROOT_MESH.afar);
  return skirted(joined(core, outside));
}

function eachCubeOnce(shape: RootShape): CubesIn {
  const met = new Set<string>();
  return function* (box, voxel) {
    const cube = STONE_LATTICE.cells * voxel;
    const min = box.min.map((metres, axis) => ROOT_STONE.core.min[axis]! + Math.floor((metres - ROOT_STONE.core.min[axis]!) / cube) * cube) as unknown as Spot;
    for (const found of stoneCubes(shape, { min, max: box.max }, voxel)) {
      const place = found?.from.join();
      if (place !== undefined && met.has(place)) continue;
      if (place !== undefined) met.add(place);
      yield found;
    }
  };
}

export interface RoughSkin {
  readonly solid: RootSolid;
  readonly coreUntil: number;
}

export function* skinRoughPatiently(shape: RootShape): Patient<RoughSkin> {
  const { core, outside } = yield* skinCoarselyPatiently(shape, ROOT_MESH.rough, eachCubeOnce(shape));
  return { solid: evenedAtLip(joined(core, outside)), coreUntil: core.corners.length / 3 };
}

export function* skinPatchPatiently(shape: RootShape, voxel: number = ROOT_MESH.patch.voxel): Patient<RootSolid> {
  return withoutCrumbs(yield* rawSkinPatiently(shape, voxel), ROOT_MESH.patch.crumb);
}

interface FinePatch extends Box {
  readonly voxel: number;
  readonly laps: Spot;
  readonly owns: Box;
  readonly crumb: number;
  readonly skin: (shape: RootShape) => Patient<RootSolid>;
}

function roundMouth({ plan: { pass } }: RootShape): FinePatch {
  const { from, to, laps, ownsFrom, voxel, crumb } = ROOT_MESH.mouth;
  const corner = (spot: Spot, inset: number): Spot => outOfCaveMetres(pass, [spot[0] + inset, spot[1] + inset, spot[2] + inset]);
  return { min: corner([...from], 0), max: corner([...to], 0), voxel, crumb, laps: [laps, laps, laps], owns: { min: corner([...from], ownsFrom), max: corner([...to], -ownsFrom) }, skin: skinMouthPatiently };
}

export function* skinMouthPatiently(shape: RootShape): Patient<RootSolid> {
  const { plan: { pass } } = shape;
  const { from, to, voxel, crumb } = ROOT_MESH.mouth;
  const stone = (x: number, y: number, z: number): number => shape.stone(...outOfCaveMetres(pass, [x, y, z]));
  const skin = withoutCrumbs(yield* rawSkinPatiently({ stone, techniqueIn: () => 'volume', bounds: { min: [...from], max: [...to] } }, voxel), crumb);
  const corners = new Float32Array(skin.corners.length);
  for (let at = 0; at < corners.length; at += 3) corners.set(outOfCaveMetres(pass, [skin.corners[at]!, skin.corners[at + 1]!, skin.corners[at + 2]!]), at);
  return { ...skin, corners };
}

export const nearBoxes = (voxel: number = ROOT_MESH.voxel): readonly Box[] => [ROOT_STONE.core, ...besideCore(voxel)];

export const NEAR_LATTICE = { anchor: ROOT_STONE.core.min, voxel: ROOT_MESH.voxel } as const;
export const FAR_LATTICE = { anchor: ROOT_STONE.bounds.min, voxel: ROOT_MESH.farVoxel } as const;

export const isInCore = ({ min, max }: Box): boolean => {
  const own = columnsIn(ROOT_STONE.core, ROOT_MESH.laps);
  return [0, 2].every((axis) => min[axis]! >= own.min[axis]! && max[axis]! <= own.max[axis]!);
};

const shared = (one: Box, other: Box): Box => ({ min: one.min.map((metres, axis) => Math.max(metres, other.min[axis]!)) as unknown as Spot, max: one.max.map((metres, axis) => Math.min(metres, other.max[axis]!)) as unknown as Spot });

export interface RegionSkin {
  readonly solid: RootSolid;
  readonly rough: { readonly from: number; readonly until: number };
}

export function* skinRegionPatiently(shape: RootShape, region: Box, { solid: rough, coreUntil }: RoughSkin, cubesIn: CubesIn): Patient<RegionSkin> {
  const { voxel, farVoxel, crumb, farCrumb, laps, ownsFrom } = ROOT_MESH;
  const [inner, owned, core] = [columnsIn(region, 2 * farVoxel), columnsIn(region, ownsFrom), columnsIn(ROOT_STONE.core, ownsFrom)];
  const isCut: IsCut = (x, z) => x < inner.min[0] || x > inner.max[0] || z < inner.min[2] || z > inner.max[2];
  const near = withoutCrumbs(yield* rawSkinPatiently({ ...shape, bounds: ROOT_STONE.core }, voxel, besideCore(voxel), cubesIn), crumb, isCut);
  const far = onlyOutside(withoutOverhang(withoutCrumbs(yield* rawSkinPatiently(shape, farVoxel, [], cubesIn), farCrumb, isCut)), [ROOT_STONE.core, ...farBoxes(voxel)], sideways(laps));
  const fine = evenedAtLip(joined(near, far));
  const [farFrom, roughFrom] = [near.corners.length / 3, fine.corners.length / 3];
  const until = roughFrom + rough.corners.length / 3;
  yield;
  const solid = skirted(joined(fine, onlyOutside(rough, [columnsIn(region, 0)], sideways(laps))));
  const parts: readonly SkinPart[] = [
    { first: 0, rank: 3, within: [core, ...farBoxes(voxel)].map((box) => shared(box, owned)) },
    { first: farFrom, rank: 2, within: [owned] },
    { first: roughFrom, rank: 1, within: [core, ...farBoxes(ROOT_MESH.rough.voxel)] },
    { first: roughFrom + coreUntil, rank: 0, within: [EVERYWHERE] },
    { first: until, rank: -1, within: NOWHERE },
  ];
  return { solid: { ...solid, parts }, rough: { from: roughFrom, until } };
}

export const skirtedRough = ({ solid }: RoughSkin): RootSolid => skirted(solid);

export function* skinRootsPatiently(shape: RootShape, voxel: number = ROOT_MESH.voxel, cubesIn?: CubesIn): Patient<RootSolid> {
  const near = withoutCrumbs(yield* rawSkinPatiently({ ...shape, bounds: ROOT_STONE.core }, voxel, besideCore(voxel), cubesIn), ROOT_MESH.crumb);
  const far = withoutOverhang(withoutCrumbs(yield* rawSkinPatiently(shape, ROOT_MESH.farVoxel, [], cubesIn), ROOT_MESH.farCrumb));
  let whole = near;
  const parts: SkinPart[] = [{ first: 0, rank: 1, within: [columnsIn(ROOT_STONE.core, ROOT_MESH.ownsFrom), ...farBoxes(voxel)] }];
  for (const { min, max, voxel: fine, laps, owns, skin } of [roundMouth(shape)]) {
    if (voxel < fine) continue;
    parts.push({ first: whole.corners.length / 3, rank: parts.length + 1, within: [owns] });
    whole = joined(onlyOutside(whole, [{ min, max }], laps), yield* skin(shape));
  }
  parts.push({ first: whole.corners.length / 3, rank: 0, within: [EVERYWHERE] });
  const bare = joined(whole, onlyOutside(far, [ROOT_STONE.core, ...farBoxes(voxel)], sideways(ROOT_MESH.laps)));
  parts.push({ first: bare.corners.length / 3, rank: -1, within: NOWHERE });
  return { ...skirted(evenedAtLip(bare)), parts };
}
