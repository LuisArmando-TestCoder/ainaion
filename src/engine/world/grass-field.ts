import { FACES, faceDirection, unwarp, type Direction } from './cube-sphere.ts';
import { PLANET } from './terrain-params.ts';

export const GRASS = {
  spacing: 0.15,
  snapCells: 16,
  fadeStart: 9,
  fadeEnd: 13.5,
  maxPatches: 3,
  refreshSeconds: 2,
  bladeMin: 0.18,
  bladeMax: 0.5,
  sparsestDetail: 0.1,
  trampleDepth: 0.012,
  trampledShare: 0.8,
} as const;

const QUARTER_TURN = Math.PI / 4;

export const CELL_UV = GRASS.spacing / (PLANET.radius * QUARTER_TURN);
export const SNAP_METRES = GRASS.spacing * GRASS.snapCells;
export const REACH_METRES = GRASS.fadeEnd + SNAP_METRES * Math.SQRT2;
const CORNER_SQUEEZE = Math.SQRT2;
export const PATCH_SIDE = Math.ceil((2 * CORNER_SQUEEZE * (REACH_METRES + SNAP_METRES)) / GRASS.spacing / GRASS.snapCells) * GRASS.snapCells;

export interface GrassPatch {
  readonly face: number;
  readonly cellX: number;
  readonly cellY: number;
}

export interface FacePoint {
  readonly s: number;
  readonly t: number;
}

export function dominantFace(direction: Direction): number {
  let best = 0;
  let facing = -Infinity;
  FACES.forEach((face, index) => {
    const cosine = face.normal[0] * direction[0] + face.normal[1] * direction[1] + face.normal[2] * direction[2];
    if (cosine > facing) {
      facing = cosine;
      best = index;
    }
  });
  return best;
}

function along(axis: Direction, direction: Direction): number {
  return axis[0] * direction[0] + axis[1] * direction[1] + axis[2] * direction[2];
}

export function projectOntoFace(face: number, direction: Direction): FacePoint | undefined {
  const { normal, right, down } = FACES[face]!;
  const facing = along(normal, direction);
  if (facing <= 1e-3) return undefined;
  return { s: unwarp(along(right, direction) / facing), t: unwarp(along(down, direction) / facing) };
}

export function cellOf(coordinate: number): number {
  return Math.floor((coordinate + 1) / CELL_UV);
}

export function cellCoordinate(cell: number): number {
  return cell * CELL_UV - 1;
}

function snappedOrigin(coordinate: number): number {
  const centre = Math.floor(cellOf(coordinate) / GRASS.snapCells) * GRASS.snapCells;
  return centre - PATCH_SIDE / 2;
}

export function grassPatches(direction: Direction): readonly GrassPatch[] {
  const reachUv = (PATCH_SIDE / 2) * CELL_UV;
  const patches: GrassPatch[] = [];
  FACES.forEach((_, face) => {
    const point = projectOntoFace(face, direction);
    if (!point || Math.abs(point.s) > 1 + reachUv || Math.abs(point.t) > 1 + reachUv) return;
    patches.push({ face, cellX: snappedOrigin(point.s), cellY: snappedOrigin(point.t) });
  });
  return patches.sort((a, b) => along(FACES[b.face]!.normal, direction) - along(FACES[a.face]!.normal, direction)).slice(0, GRASS.maxPatches);
}

export function bladeDirection(face: number, cellX: number, cellY: number, jitterX: number, jitterY: number): Direction {
  return faceDirection(face, cellCoordinate(cellX + jitterX), cellCoordinate(cellY + jitterY));
}

export function ownsBlade(face: number, direction: Direction): boolean {
  return dominantFace(direction) === face;
}

export function patchKey(patches: readonly GrassPatch[]): string {
  return patches.map((patch) => `${patch.face}:${patch.cellX}:${patch.cellY}`).join('|');
}
