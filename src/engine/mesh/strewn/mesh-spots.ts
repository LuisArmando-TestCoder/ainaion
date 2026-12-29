/** @central Offers spots on the level faces of any mesh, spread evenly by the square metre, for whatever is to lie or grow there. It knows no place: the `Surroundings` say which ground is in reach, what must stay clear, how far the nearest path is, and how light and how wet a spot is. The mesh is measured in metres with y up. */
import type { Vec3 } from '../../math/vec3.ts';
import { diceOf } from '../../world/dice.ts';
import type { PlacedOn } from '../../world/placement-rules.ts';

export interface Surface {
  readonly corners: ArrayLike<number>;
  readonly normals: ArrayLike<number>;
  readonly triangles: ArrayLike<number>;
}

export interface Surroundings {
  readonly isInReach: (corner: Vec3) => boolean;
  readonly isKeptClear: (spot: Vec3) => boolean;
  readonly toPath: (spot: Vec3) => number;
  readonly offPath: number;
  readonly wetAt: (spot: Vec3) => number;
  readonly lightAt: (spot: Vec3) => number;
}

export interface Strewn {
  readonly perSquare: number;
  readonly level: number;
  readonly seed: number;
}

export interface MeshSpot {
  readonly at: Vec3;
  readonly on: PlacedOn;
  readonly toPath: number;
}

const slopeOf = ([x, y, z]: Vec3): number => Math.acos(Math.min(1, y / Math.hypot(x, y, z)));

export function meshSpots({ corners, normals, triangles }: Surface, around: Surroundings, { perSquare, level, seed }: Strewn): readonly MeshSpot[] {
  const dice = diceOf(seed, 3);
  const spots: MeshSpot[] = [];
  const cornerAt = (first: number): Vec3 => [corners[first]!, corners[first + 1]!, corners[first + 2]!];
  for (let from = 0; from < triangles.length; from += 3) {
    const [a, b, c] = [triangles[from]! * 3, triangles[from + 1]! * 3, triangles[from + 2]! * 3];
    if (Math.min(normals[a + 1]!, normals[b + 1]!, normals[c + 1]!) < level || !around.isInReach(cornerAt(a))) continue;
    const square = Math.abs((corners[b]! - corners[a]!) * (corners[c + 2]! - corners[a + 2]!) - (corners[b + 2]! - corners[a + 2]!) * (corners[c]! - corners[a]!)) / 2;
    const wanted = Math.floor(square * perSquare + dice());
    for (let one = 0; one < wanted; one++) {
      const [u, v] = [Math.sqrt(dice()), dice()];
      const mixed = (of: ArrayLike<number>): Vec3 => [0, 1, 2].map((axis) => of[a + axis]! * (1 - u) + of[b + axis]! * u * (1 - v) + of[c + axis]! * u * v) as unknown as Vec3;
      const at = mixed(corners);
      const toPath = around.toPath(at);
      if (toPath > around.offPath && !around.isKeptClear(at)) spots.push({ at, on: { slope: slopeOf(mixed(normals)), wet: around.wetAt(at), light: around.lightAt(at) }, toPath });
    }
  }
  return spots;
}
