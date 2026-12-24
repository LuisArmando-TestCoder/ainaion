/** @central What stands in the open sand: cacti and stone pillars. Both are built from a few tubes swept along curves rather than grown by recursion: a cactus is a ribbed trunk with arms that reach out and turn upward, a pillar is a shaft on a base with a capital, or a broken shaft with its drums fallen beside it. Pillars stand on a regular grid inside pillar fields, so they read as colonnades. */
import { dot, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import type { GrassLayer } from './grass-field.ts';
import { gradientNoise3 } from './noise.ts';
import { surfaceHeight } from './ground.ts';
import { isClearOfCanyon } from './sand-land.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const LANDMARKS: GrassLayer = {
  name: 'landmarks',
  spacing: 6,
  snapCells: 4,
  growsFrom: 0,
  grownBy: 0,
  fadeStart: 150,
  fadeEnd: 172,
  width: 0,
  tufts: 1,
  tallness: 1,
  groundLight: 0,
  cameraFadeStart: 260,
  cameraFadeEnd: 300,
  visibleFrom: 600,
  salt: 31,
};

export const LANDMARK_TUBES = { tubes: 5, sides: 8, segments: 6 } as const;
export const LANDMARK_VERTICES = LANDMARK_TUBES.tubes * LANDMARK_TUBES.sides * LANDMARK_TUBES.segments * 6;
export const LANDMARK_FLOATS = 12;

export const LANDMARK_GROUND = {
  sandAtLeast: 0.72,
  flattestUp: 0.93,
  aboveSea: 0.6,
} as const;

export const LANDMARK_LIGHT = {
  wrap: 0.4,
  darkAtFoot: 0.6,
  sandBounce: [0.3, 0.24, 0.16],
} as const;

export const CACTI = {
  share: 0.16,
  heightMin: 1.5,
  heightMax: 4.4,
  radius: 0.2,
  radiusGrows: 0.05,
  ribs: 4,
  ribDepth: 0.16,
  lean: 0.07,
  armsMost: 4,
  armFromHeight: 0.28,
  armToHeight: 0.62,
  armOutMin: 2.3,
  armOutMax: 3.8,
  armRiseMin: 0.22,
  armRiseMax: 0.52,
  armRadius: 0.7,
  paint: 'moss',
} as const;

export const PILLARS = {
  fieldMetres: 150,
  fieldAbove: 0.18,
  gridCells: 2,
  standingShare: 0.8,
  heightMin: 3.2,
  heightMax: 7.5,
  radius: 0.42,
  entasis: 0.1,
  baseHeight: 0.32,
  baseWide: 1.5,
  capitalHeight: 0.4,
  capitalWide: 1.45,
  brokenShare: 0.45,
  brokenKeeps: 0.5,
  drumLengthMin: 0.9,
  drumLengthMax: 1.9,
  drumAwayMin: 1.2,
  drumAwayMax: 2.6,
  paint: 'ash',
} as const;

export const LANDMARK_KINDS = ['cactus', 'pillar'] as const;

export const PILLAR_SEARCH = {
  directions: 6000,
  wellInsideField: 0.1,
  openSand: 0.85,
} as const;

export const PILLAR_FIELD_SALT = 82;
const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));

export function inPillarField(up: Vec3, seed: number, margin = 0): boolean {
  const scale = PLANET.radius / PILLARS.fieldMetres;
  return gradientNoise3(up[0] * scale, up[1] * scale, up[2] * scale, seed + PILLAR_FIELD_SALT) > PILLARS.fieldAbove + margin && isClearOfCanyon(up, seed);
}

export function nearestPillarField(from: Vec3, seed: number): Vec3 | undefined {
  let nearest: Vec3 | undefined;
  for (let index = 0; index < PILLAR_SEARCH.directions; index++) {
    const height = 1 - (2 * (index + 0.5)) / PILLAR_SEARCH.directions;
    const ring = Math.sqrt(1 - height * height);
    const up: Vec3 = [ring * Math.cos(index * GOLDEN_TURN), height, ring * Math.sin(index * GOLDEN_TURN)];
    if (nearest && dot(up, from) <= dot(nearest, from)) continue;
    if (!inPillarField(up, seed, PILLAR_SEARCH.wellInsideField)) continue;
    const rise = surfaceHeight(up[0] * PLANET.radius, up[1] * PLANET.radius, up[2] * PLANET.radius, seed);
    if (rise < TERRAIN.seaLevel + LANDMARK_GROUND.aboveSea) continue;
    const radius = PLANET.radius + rise;
    if (biomeAt([up[0] * radius, up[1] * radius, up[2] * radius], up, seed).sand > PILLAR_SEARCH.openSand) nearest = up;
  }
  return nearest;
}
