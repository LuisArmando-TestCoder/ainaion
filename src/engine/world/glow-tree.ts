import { add, anyPerpendicular, cross, normalize, rotateAround, scale, type Vec3 } from '../math/vec3.ts';

export const GLOW_TREE = {
  strands: 180_000,
  filaments: 3000,
  strandFloats: 8,
  canopyHeight: 240,
  canopyRadius: 130,
  canopySpread: 0.75,
  canopyTurn: 1,
  trunkRadius: 7,
  rootFlare: 2.2,
  rootHeight: 14,
  rootRadius: 22,
  riseSpeed: 36,
  swirlSpeed: 4,
  gatherRate: 0.7,
  fraySpeed: 3.5,
  frayScale: 0.035,
  frayDrift: 0.003,
  spaceShare: 0.14,
  spaceHeight: 760,
  shortestLife: 18,
  longestLife: 30,
  spaceLife: 30,
  strandWidth: 0.14,
  streakOverlap: 1.1,
  longestStreak: 30,
  dispersion: 0.07,
  brightness: 0.9,
  longestStep: 0.05,
  arcFromStart: 0.5,
  bearings: 12,
  driestMargin: 1.5,
  sparsestDetail: 0.25,
  rageLight: 1.6,
  rageFray: 2.2,
  rageFlicker: 0.5,
} as const;

export const STRANDS_PER_FILAMENT = GLOW_TREE.strands / GLOW_TREE.filaments;

export function filamentOf(strand: number): number {
  return Math.floor(strand / STRANDS_PER_FILAMENT);
}

export function headStart(strand: number): number {
  return (strand % STRANDS_PER_FILAMENT) / STRANDS_PER_FILAMENT;
}

export function strandsShown(detail: number): number {
  const share = Math.max(GLOW_TREE.sparsestDetail, Math.min(1, detail));
  return Math.ceil(GLOW_TREE.filaments * share) * STRANDS_PER_FILAMENT;
}

export function glowGain(detail: number): number {
  return Math.sqrt(GLOW_TREE.strands / strandsShown(detail));
}

export interface TreeSite {
  readonly base: Vec3;
  readonly east: Vec3;
  readonly up: Vec3;
  readonly north: Vec3;
}

export interface Land {
  readonly under: (direction: Vec3) => { readonly radius: number };
  readonly sea?: number;
}

export function siteAt(direction: Vec3, land: Land): TreeSite {
  const up = normalize(direction);
  const east = normalize(anyPerpendicular(up));
  return { base: scale(up, land.under(up).radius), east, up, north: cross(up, east) };
}

export function treeSiteNear(start: Vec3, land: Land): TreeSite {
  const from = normalize(start);
  const axis = normalize(anyPerpendicular(from));
  const candidates = Array.from({ length: GLOW_TREE.bearings }, (_, bearing) => {
    const tilt = rotateAround(axis, from, (2 * Math.PI * bearing) / GLOW_TREE.bearings);
    return normalize(rotateAround(from, tilt, GLOW_TREE.arcFromStart));
  });
  const dry = (direction: Vec3): boolean => land.under(direction).radius > (land.sea ?? -Infinity) + GLOW_TREE.driestMargin;
  return siteAt(candidates.find(dry) ?? candidates[0]!, land);
}

export interface Flow {
  readonly radial: number;
  readonly upward: number;
  readonly around: number;
}

const smoothstep = (low: number, high: number, value: number): number => {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

export function trunkRadiusAt(height: number): number {
  return GLOW_TREE.trunkRadius * (1 + GLOW_TREE.rootFlare * Math.exp(-Math.max(height, 0) / GLOW_TREE.rootHeight));
}

export function treeFlow(radius: number, height: number, turn: number, spaceBound: boolean): Flow {
  const tree = GLOW_TREE;
  const trunk = trunkRadiusAt(height);
  const inside = Math.exp(-((radius / trunk) ** 2));
  const belowCanopy = 1 - smoothstep(0.55 * tree.canopyHeight, 0.85 * tree.canopyHeight, height);
  const jet = tree.riseSpeed * inside * (spaceBound ? 1 : 1 - 0.8 * smoothstep(0.6 * tree.canopyHeight, 1.1 * tree.canopyHeight, height));
  const gather = -tree.gatherRate * (radius - 0.6 * trunk) * (spaceBound ? 1 : belowCanopy);
  const spread = tree.canopySpread * tree.canopyRadius;
  const fromCore = ((radius - tree.canopyRadius) ** 2 + (height - tree.canopyHeight) ** 2) / (spread * spread);
  const vortex = spaceBound ? 0 : turn * Math.exp(-fromCore);
  return {
    radial: gather + vortex * (height - tree.canopyHeight),
    upward: jet + vortex * (tree.canopyRadius - radius),
    around: tree.swirlSpeed * inside,
  };
}

export function inTreeFrame(site: TreeSite, local: Vec3): Vec3 {
  return add(site.base, add(scale(site.east, local[0]), add(scale(site.up, local[1]), scale(site.north, local[2]))));
}
