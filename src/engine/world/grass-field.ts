import { dominantFace, FACES, faceDirection, unwarp, type Direction } from './cube-sphere.ts';
import { smoothstep } from './noise.ts';
import { PLANET } from './terrain-params.ts';

export const GRASS = {
  spacing: 0.08,
  snapCells: 24,
  fadeStart: 9,
  fadeEnd: 13.5,
  maxPatches: 3,
  beds: 2,
  refreshSeconds: 2,
  bladeMin: 0.2,
  bladeMax: 0.56,
  ranks: 64,
  shrinksWithin: 0.08,
  trampleDepth: 0.012,
  trampledShare: 0.8,
} as const;

const QUARTER_TURN = Math.PI / 4;
const CORNER_SQUEEZE = Math.SQRT2;
const ROOM_FOR_CHANCE = 1.03;
const RINGS = 200;

export type Soil = 'open land' | 'temple floors';

export interface Thinning {
  readonly from: number;
  readonly to: number;
  readonly keeps: number;
  readonly widens: number;
}

export interface Slimming {
  readonly to: number;
  readonly within: number;
  readonly by: number;
}

export interface Curving {
  readonly splits: number;
  readonly from: number;
  readonly to: number;
}

export interface Swelling {
  readonly from: number;
  readonly to: number;
  readonly widens: number;
  readonly fillsFaced: number;
}

export interface FillsIn {
  readonly from: number;
  readonly to: number;
}

export interface UnderCrowns {
  readonly keeps: number;
}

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
  readonly thinning?: Thinning;
  readonly slims?: Slimming;
  readonly segments?: number;
  readonly curves?: Curving;
  readonly underCrowns?: UnderCrowns;
  readonly strays?: number;
  readonly swells?: Swelling;
  readonly staysWhole?: boolean;
  readonly fillsIn?: FillsIn;
  readonly isSpared?: boolean;
}

const SMOOTH_CURVE = { from: 2.2, to: 3.2 } as const;

export const NEAR_BLADES = {
  curves: { ...SMOOTH_CURVE, splits: 5 },
  thinning: { from: 3.5, to: 10, keeps: 0.34, widens: 2.5 },
  slims: { to: 0.4, within: 1.2, by: 9 },
} as const satisfies Partial<GrassLayer>;

export const FAR_CLUMPS = {
  segments: 3,
  strays: 0.6,
  swells: { from: 12, to: 36, widens: 1.7, fillsFaced: 2.6 },
  staysWhole: true,
} as const satisfies Partial<GrassLayer>;

export const BLADES: GrassLayer = {
  name: 'blades',
  spacing: GRASS.spacing,
  snapCells: GRASS.snapCells,
  growsFrom: 0,
  grownBy: 0,
  fadeStart: GRASS.fadeStart,
  fadeEnd: GRASS.fadeEnd,
  width: 0.028,
  tufts: 1,
  tallness: 1,
  groundLight: 0.93,
  cameraFadeStart: 14,
  cameraFadeEnd: 24,
  visibleFrom: 60,
  salt: 0,
  ...NEAR_BLADES,
};

export const STRANDS: GrassLayer = {
  name: 'strands',
  spacing: 0.062,
  snapCells: 32,
  growsFrom: 0,
  grownBy: 0,
  fadeStart: 4,
  fadeEnd: 6.6,
  width: 0.012,
  tufts: 1,
  tallness: 1.2,
  groundLight: 0.9,
  cameraFadeStart: 5,
  cameraFadeEnd: 8,
  visibleFrom: 18,
  salt: 31,
  thinning: { from: 2, to: 5.5, keeps: 0.32, widens: 2.6 },
  segments: 3,
  curves: { ...SMOOTH_CURVE, splits: 5 },
  slims: { to: 0.5, within: 1.2, by: 5 },
  underCrowns: { keeps: 0.5 },
  isSpared: true,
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
  tufts: 11,
  tallness: 1.2,
  groundLight: 0.96,
  cameraFadeStart: 60,
  cameraFadeEnd: 95,
  visibleFrom: 150,
  salt: 7,
  fillsIn: { from: 9, to: BLADES.cameraFadeStart },
  ...FAR_CLUMPS,
};

export const STRANDS_MOST_CORNERS = 500_000;

export const GRASS_LAYERS: readonly GrassLayer[] = [BLADES, STRANDS, CLUMPS];

export interface GrassLayout {
  readonly layer: GrassLayer;
  readonly cellUv: number;
  readonly snapMetres: number;
  readonly reachMetres: number;
  readonly innerMetres: number;
  readonly patchSide: number;
  readonly maxBlades: number;
}

export function thickness({ thinning }: GrassLayer, away: number): number {
  return thinning ? 1 - (1 - thinning.keeps) * smoothstep(thinning.from, thinning.to, away) : 1;
}

export function scatteredShare(layout: Pick<GrassLayout, 'layer' | 'snapMetres'>, away: number): number {
  const nearest = Math.max(0, away - layout.snapMetres * Math.SQRT2);
  return Math.min(1, thickness(layout.layer, nearest) + GRASS.shrinksWithin);
}

function groundCovered(layout: Pick<GrassLayout, 'layer' | 'snapMetres'>, inner: number, reach: number): number {
  const width = (reach - inner) / RINGS;
  const ringArea = (ring: number): number => 2 * Math.PI * (inner + (ring + 0.5) * width) * width;
  const standing = Array.from({ length: RINGS }, (_, ring) => ringArea(ring) * scatteredShare(layout, inner + (ring + 0.5) * width));
  return standing.reduce((sum, share) => sum + share, 0);
}

export function layoutOf(layer: GrassLayer, radius: number): GrassLayout {
  const snapMetres = layer.spacing * layer.snapCells;
  const reachMetres = layer.fadeEnd + snapMetres * Math.SQRT2;
  const innerMetres = Math.max(0, layer.growsFrom - snapMetres * Math.SQRT2 - 1);
  const standing = groundCovered({ layer, snapMetres }, innerMetres, reachMetres);
  return {
    layer,
    cellUv: layer.spacing / (radius * QUARTER_TURN),
    snapMetres,
    reachMetres,
    innerMetres,
    patchSide: Math.ceil((2 * CORNER_SQUEEZE * (reachMetres + snapMetres)) / layer.spacing / layer.snapCells) * layer.snapCells,
    maxBlades: Math.ceil((standing / (layer.spacing * layer.spacing)) * CORNER_SQUEEZE * ROOM_FOR_CHANCE),
  };
}

export const curvedMost = ({ layer: { curves, spacing } }: Pick<GrassLayout, 'layer'>): number => (curves ? Math.ceil((GRASS.beds * Math.PI * curves.to ** 2 * CORNER_SQUEEZE * ROOM_FOR_CHANCE) / spacing ** 2) : 0);

export const inBeds = (layout: GrassLayout): GrassLayout => ({ ...layout, maxBlades: layout.maxBlades * GRASS.beds });

export const BLADE_LAYOUT = layoutOf(BLADES, PLANET.radius);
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
