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
const CORNER_SQUEEZE = Math.SQRT2;

export interface GrassLayer {
  readonly name: string;
  readonly spacing: number;
  readonly snapCells: number;
  readonly growsFrom: number;
  readonly grownBy: number;
  readonly fadeStart: number;
  readonly fadeEnd: number;
  readonly width: number;
  readonly tufts: number;
  readonly tallness: number;
  readonly groundLight: number;
  readonly cameraFadeStart: number;
  readonly cameraFadeEnd: number;
  readonly visibleFrom: number;
  readonly salt: number;
}

export const BLADES: GrassLayer = {
  name: 'blades',
  spacing: GRASS.spacing,
  snapCells: GRASS.snapCells,
  growsFrom: 0,
  grownBy: 0,
  fadeStart: GRASS.fadeStart,
  fadeEnd: GRASS.fadeEnd,
  width: 0.045,
  tufts: 1,
  tallness: 1,
  groundLight: 0.55,
  cameraFadeStart: 14,
  cameraFadeEnd: 24,
  visibleFrom: 60,
  salt: 0,
};

export const CLUMPS: GrassLayer = {
  name: 'clumps',
  spacing: 0.5,
  snapCells: 8,
  growsFrom: GRASS.fadeStart - 2,
  grownBy: GRASS.fadeEnd - 1,
  fadeStart: 36,
  fadeEnd: 48,
  width: 0.62,
  tufts: 6,
  tallness: 1.25,
  groundLight: 0.9,
  cameraFadeStart: 60,
  cameraFadeEnd: 95,
  visibleFrom: 150,
  salt: 7,
};

export const GRASS_LAYERS: readonly GrassLayer[] = [BLADES, CLUMPS];

export interface GrassLayout {
  readonly layer: GrassLayer;
  readonly cellUv: number;
  readonly snapMetres: number;
  readonly reachMetres: number;
  readonly innerMetres: number;
  readonly patchSide: number;
  readonly maxBlades: number;
}

export function layoutOf(layer: GrassLayer): GrassLayout {
  const snapMetres = layer.spacing * layer.snapCells;
  const reachMetres = layer.fadeEnd + snapMetres * Math.SQRT2;
  const innerMetres = Math.max(0, layer.growsFrom - snapMetres * Math.SQRT2 - 1);
  const ring = Math.PI * (reachMetres * reachMetres - innerMetres * innerMetres);
  return {
    layer,
    cellUv: layer.spacing / (PLANET.radius * QUARTER_TURN),
    snapMetres,
    reachMetres,
    innerMetres,
    patchSide: Math.ceil((2 * CORNER_SQUEEZE * (reachMetres + snapMetres)) / layer.spacing / layer.snapCells) * layer.snapCells,
    maxBlades: Math.ceil((ring / (layer.spacing * layer.spacing)) * 1.1),
  };
}

export const BLADE_LAYOUT = layoutOf(BLADES);
export const CELL_UV = BLADE_LAYOUT.cellUv;
export const SNAP_METRES = BLADE_LAYOUT.snapMetres;
export const REACH_METRES = BLADE_LAYOUT.reachMetres;
export const PATCH_SIDE = BLADE_LAYOUT.patchSide;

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

export function cellOf(coordinate: number, layout: GrassLayout = BLADE_LAYOUT): number {
  return Math.floor((coordinate + 1) / layout.cellUv);
}

export function cellCoordinate(cell: number, layout: GrassLayout = BLADE_LAYOUT): number {
  return cell * layout.cellUv - 1;
}

function snappedOrigin(coordinate: number, layout: GrassLayout): number {
  const centre = Math.floor(cellOf(coordinate, layout) / layout.layer.snapCells) * layout.layer.snapCells;
  return centre - layout.patchSide / 2;
}

export function grassPatches(direction: Direction, layout: GrassLayout = BLADE_LAYOUT): readonly GrassPatch[] {
  const reachUv = (layout.patchSide / 2) * layout.cellUv;
  const patches: GrassPatch[] = [];
  FACES.forEach((_, face) => {
    const point = projectOntoFace(face, direction);
    if (!point || Math.abs(point.s) > 1 + reachUv || Math.abs(point.t) > 1 + reachUv) return;
    patches.push({ face, cellX: snappedOrigin(point.s, layout), cellY: snappedOrigin(point.t, layout) });
  });
  return patches.sort((a, b) => along(FACES[b.face]!.normal, direction) - along(FACES[a.face]!.normal, direction)).slice(0, GRASS.maxPatches);
}

export function bladeDirection(face: number, cellX: number, cellY: number, jitterX: number, jitterY: number, layout: GrassLayout = BLADE_LAYOUT): Direction {
  return faceDirection(face, cellCoordinate(cellX + jitterX, layout), cellCoordinate(cellY + jitterY, layout));
}

export function ownsBlade(face: number, direction: Direction): boolean {
  return dominantFace(direction) === face;
}

export function patchKey(patches: readonly GrassPatch[]): string {
  return patches.map((patch) => `${patch.face}:${patch.cellX}:${patch.cellY}`).join('|');
}
