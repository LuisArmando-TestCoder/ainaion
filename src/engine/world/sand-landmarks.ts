/** @central What stands in the open sand: stone pillars, sown as solids by the pass that sows every solid thing. A pillar is a shaft on a base with a capital, or a broken shaft with its drums fallen beside it. Pillars stand on a regular grid inside pillar fields, so they read as colonnades. */
import { dot, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import { gardenPart, type GardenPart, stonePaint } from './garden-part.ts';
import type { GrassLayer } from './grass-field.ts';
import { along, lathe } from './loft.ts';
import { gradientNoise3 } from './noise.ts';
import { surfaceHeight } from './ground.ts';
import type { BiomeRules } from './placement-rules.ts';
import { isClearOfCanyon } from './sand-land.ts';
import type { SolidSet } from './solid-set.ts';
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

export const LANDMARK_GROUND = {
  sandAtLeast: 0.72,
  flattestUp: 0.93,
  aboveSea: 0.6,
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

const { radius: THICK, entasis, baseHeight, baseWide, capitalHeight, capitalWide } = PILLARS;
const SIDES = 8;
const STEPS = [0, 0.25, 0.5, 0.75, 1] as const;
const eased = (share: number): number => share * share * (3 - 2 * share);
const turnedStone = (heightAt: (share: number) => number, radiusAt: (share: number) => number): GardenPart =>
  gardenPart(lathe(STEPS.map((share) => [heightAt(share), THICK * radiusAt(share)]), SIDES), stonePaint('sand', PILLARS.paint), { faceted: true, matter: 'stone' });
const drum = gardenPart(along([-0.5, 0.5].map((x) => ({ at: [x, 0, 0], wide: THICK * 0.95 })), SIDES), stonePaint('sand', PILLARS.paint), { faceted: true, matter: 'stone' });
const standingStone = { motion: 'still', reachMetres: LANDMARKS.fadeEnd, plainFromMetres: 60 } as const;

export const SAND_SOLID_KINDS = ['pillar shaft', 'pillar base', 'pillar capital', 'fallen drum'] as const;
export type SandSolidKind = (typeof SAND_SOLID_KINDS)[number];

export const SAND_SOLIDS: SolidSet<SandSolidKind> = {
  'pillar shaft': { ...standingStone, stretches: { along: [0, 1, 0], longest: PILLARS.heightMax }, parts: [turnedStone((share) => share * 1.05 - 0.05, (share) => 1 + entasis * Math.sin(share * Math.PI) - 0.12 * share)] },
  'pillar base': { ...standingStone, parts: [turnedStone((share) => baseHeight * share - 0.1, () => baseWide)] },
  'pillar capital': { ...standingStone, parts: [turnedStone((share) => capitalHeight * share - 0.05, (share) => 0.9 + (capitalWide - 0.9) * eased(Math.min(1, share / 0.7)))] },
  'fallen drum': { ...standingStone, stretches: { along: [1, 0, 0], longest: PILLARS.drumLengthMax }, parts: [drum] },
};

const PILLAR_REACH = PILLARS.drumAwayMax + PILLARS.drumLengthMax / 2;

export const PILLAR_SAND: BiomeRules = {
  borders: [],
  elements: { 'sand pillar': { room: { stem: PILLARS.radius * PILLARS.baseWide, spread: PILLAR_REACH, from: 0, to: PILLARS.heightMax }, suits: [({ wet }) => wet === 0] } },
};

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
