/** @central What of a giant of the jungle can be touched, prepared beside the picture with the tree itself: every skin of bark in the mesh that is drawn close by, under a tree of boxes. Skins that come out of the ground, and all that the drawing lets stand, are `still`. The others are `loose`: they give in the wind, each place as far as its own corner of the drawing says, so what is felt moves with what is seen. */
import type { Vec3 } from '../../math/vec3.ts';
import { buffersOf, type DrawnMesh, type FeltMesh, feltMesh, nearestTriangle, type SkinSpan, skinsIn, type Tally } from '../../mappings/collision/index.ts';
import { JUNGLE_MATTER, JUNGLE_VERTEX_FLOATS, MATTER_STEP, type PlantBody, TREE_SWAYS } from './plant-body.ts';

export const FELT_GIANT = { rootedUnder: 1, looksOn: 8 } as const;

const FLOAT = 4;
const NORMAL_AT = 6;
const PAINT_AT = 7;
const SIGNED = 127;
const CORNER = 3;
const ON_A_CORNER = 1e-9;

export interface FeltGiant {
  readonly still: FeltMesh;
  readonly loose: FeltMesh;
  readonly sways: Float32Array;
  readonly gives: number;
}

export function feltGiant({ vertices, triangles }: PlantBody, isSteady = false): FeltGiant {
  const [bytes, small] = [new Uint8Array(vertices), new Int8Array(vertices)];
  const facing = (corner: number): Vec3 => [0, 1, 2].map((axis) => small[(corner * JUNGLE_VERTEX_FLOATS + NORMAL_AT) * FLOAT + axis]!) as unknown as Vec3;
  const mesh: DrawnMesh = { metres: new Float32Array(vertices), floats: JUNGLE_VERTEX_FLOATS, triangles, facing };
  const isBark = (corner: number): boolean => Math.floor(bytes[(corner * JUNGLE_VERTEX_FLOATS + PAINT_AT) * FLOAT]! / MATTER_STEP) === JUNGLE_MATTER.bark;
  const swayOf = (corner: number): number => (Math.max(0, small[(corner * JUNGLE_VERTEX_FLOATS + PAINT_AT) * FLOAT - 1]!) / SIGNED) * TREE_SWAYS.span;
  const stands = ({ from, to }: SkinSpan): boolean => {
    const corners = triangles.subarray(from, to);
    return isSteady || corners.every((corner) => swayOf(corner) === 0) || corners.some((corner) => mesh.metres[corner * JUNGLE_VERTEX_FLOATS + 1]! < FELT_GIANT.rootedUnder);
  };
  const skins = skinsIn(mesh, isBark);
  const loose = feltMesh(mesh, skins.filter((span) => !stands(span)));
  const sways = Float32Array.from(loose.drawnAs, swayOf);
  return { still: feltMesh(mesh, skins.filter(stands)), loose, sways, gives: sways.reduce((most, sway) => Math.max(most, sway), 0) };
}

export function givenAt({ loose, sways }: Pick<FeltGiant, 'loose' | 'sways'>, at: Vec3, tally: Tally): number {
  const { triangle } = nearestTriangle(loose, at, FELT_GIANT.looksOn, tally);
  if (triangle < 0) return 0;
  let [whole, given] = [0, 0];
  for (const place of loose.triangles.subarray(triangle, triangle + CORNER)) {
    const [x, y, z] = loose.places.subarray(place * CORNER, place * CORNER + CORNER) as unknown as Vec3;
    const weight = 1 / ((x - at[0]) ** 2 + (y - at[1]) ** 2 + (z - at[2]) ** 2 + ON_A_CORNER);
    whole += weight;
    given += weight * sways[place]!;
  }
  return given / whole;
}

export const feltBuffersOf = ({ still, loose, sways }: FeltGiant): ArrayBuffer[] => [...buffersOf(still), ...buffersOf(loose), sways.buffer as ArrayBuffer];
