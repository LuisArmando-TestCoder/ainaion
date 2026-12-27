/** @central The skin of the stone roots in cubes. The stone is asked for coarsely first and finely only near its skin, on one lattice for all the cubes, so neighbours meet without a seam. Crumbs that touch nothing are left out. What comes out is both what is drawn and what is stood on. */
import type { Patient } from '../../math/patience.ts';
import type { RootShape } from '../../world/roots/root-shape.ts';
import type { RootSkin } from '../../world/roots/root-ground.ts';
import { surfaceNet } from '../cave/surface-net.ts';

export const ROOT_MESH = { voxel: 1.25, cells: 15, coarse: 3, looksNear: 1.25, crumb: 900 } as const;

export interface RootSolid extends RootSkin {
  readonly normals: Float32Array;
}

function* rawSkinPatiently({ stone, bounds: { min, max } }: RootShape, voxel: number): Patient<{ corners: number[]; normals: number[]; triangles: number[] }> {
  const { cells, coarse, looksNear } = ROOT_MESH;
  const size = cells + 2;
  const cube = cells * voxel;
  const [corners, normals, triangles]: [number[], number[], number[]] = [[], [], []];
  const known = new Map<string, number>();
  const values = new Float32Array(size ** 3);
  for (let z = min[2]; z < max[2]; z += cube) {
    for (let y = min[1]; y < max[1]; y += cube) {
      for (let x = min[0]; x < max[0]; x += cube) {
        let filled = 0;
        for (let k = 0; k < size; k += coarse) for (let j = 0; j < size; j += coarse) for (let i = 0; i < size; i += coarse) {
          const rough = stone(x + (i + 1) * voxel, y + (j + 1) * voxel, z + (k + 1) * voxel);
          const isNear = Math.abs(rough) < coarse * voxel * looksNear;
          for (let c = k; c < Math.min(size, k + coarse); c++) for (let b = j; b < Math.min(size, j + coarse); b++) for (let a = i; a < Math.min(size, i + coarse); a++) {
            const value = isNear ? stone(x + a * voxel, y + b * voxel, z + c * voxel) : rough;
            values[a + (b + c * size) * size] = value;
            if (value > 0) filled++;
          }
        }
        if (filled === 0 || filled === values.length) continue;
        const net = surfaceNet({ across: size, tall: size, away: size, values });
        const own = Array.from({ length: net.corners.length / 3 }, (_, index): number => {
          const at = [x, y, z].map((from, axis) => from + net.corners[index * 3 + axis]! * voxel);
          const key = at.map((metres) => Math.round(metres * 512)).join();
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
      yield;
    }
  }
  return { corners, normals, triangles };
}

function withoutCrumbs({ corners, normals, triangles }: { readonly corners: readonly number[]; readonly normals: readonly number[]; readonly triangles: readonly number[] }): RootSolid {
  const parents = Uint32Array.from({ length: corners.length / 3 }, (_, index) => index);
  const rootOf = (corner: number): number => {
    let at = corner;
    while (parents[at] !== at) at = parents[at] = parents[parents[at]!]!;
    return at;
  };
  for (let at = 0; at < triangles.length; at += 3) for (const other of [1, 2]) parents[rootOf(triangles[at + other]!)] = rootOf(triangles[at]!);
  const sizes = new Uint32Array(parents.length);
  for (let at = 0; at < triangles.length; at += 3) sizes[rootOf(triangles[at]!)]! += 1;
  const places = new Int32Array(parents.length).fill(-1);
  const [keptCorners, keptNormals, kept]: [number[], number[], number[]] = [[], [], []];
  for (const corner of triangles) {
    if (sizes[rootOf(corner)]! < ROOT_MESH.crumb) continue;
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

export function* skinRootsPatiently(shape: RootShape, voxel: number = ROOT_MESH.voxel): Patient<RootSolid> {
  return withoutCrumbs(yield* rawSkinPatiently(shape, voxel));
}
