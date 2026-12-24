/** @central What the caves sound like. Each climate has its own hush, low and slow in the warm rooms and bright where it rains, and drops fall somewhere around. In the white rooms nearly all of it is gone. Every sound in there rings off the rock through the one echo of enclosed places: caveEchoOf says how much. It grows over the first steps in, holds all the way down, and dies away by degrees on both sides of the border of the white rooms, down to the little that clean walls give back. CAVE_VOICE holds the shared knobs; how loud, how high and how often comes from CAVE_CLIMATES. */
import { smoothstep } from '../../engine/math/index.ts';
import type { CaveSeen, Climate } from '../../engine/world/index.ts';
import { depthMix, type EchoMix } from './enclosed-echo.ts';

export const CAVE_VOICE = {
  followSeconds: 1.2,
  sharpness: 0.6,
  whiteRooms: 0.12,
  drip: { level: 0.05, hertz: 900, spread: 1500, rises: 1.5, seconds: 0.07, aside: 0.85, nearest: 0.25 },
} as const;

export const CAVE_ECHO = { growsUntil: 14, depth: 0.62, wet: 0.9, whiteRooms: { depth: 0.12, share: 0.3 }, fallsFrom: 14, fallsFor: 16, opensWithin: 60 } as const;
export const NO_ECHO: EchoMix = { dry: 1, wet: 0 };

export interface CaveAir {
  readonly hush: number;
  readonly hertz: number;
  readonly dripsPerSecond: number;
}

export interface Drip {
  readonly hertz: number;
  readonly level: number;
  readonly aside: number;
}

export function caveAirOf(seen: CaveSeen | undefined, climateAt: (depth: number) => Climate): CaveAir | null {
  if (!seen) return null;
  const { hush, hertz, dripsPerSecond } = climateAt(seen.depth);
  const rock = 1 - seen.square;
  return { hush: hush * (CAVE_VOICE.whiteRooms + (1 - CAVE_VOICE.whiteRooms) * rock), hertz, dripsPerSecond: dripsPerSecond * rock };
}

export function caveEchoOf(seen: CaveSeen | undefined, gallery: CaveSeen['eye']): EchoMix {
  if (!seen) return NO_ECHO;
  const [x, , z] = seen.eye;
  const { growsUntil, depth, wet, whiteRooms, fallsFrom, fallsFor } = CAVE_ECHO;
  const past = z < gallery[2] ? z - gallery[2] : Math.hypot(x - gallery[0], z - gallery[2]);
  const rock = 1 - smoothstep(-fallsFrom, fallsFor, past);
  const share = smoothstep(0, growsUntil, z) * (whiteRooms.share + (1 - whiteRooms.share) * rock);
  const mix = depthMix(whiteRooms.depth + (depth - whiteRooms.depth) * rock);
  return { dry: 1 + (mix.dry - 1) * share, wet: mix.wet * wet * share };
}

export function dripIn(air: CaveAir | null, seconds: number, random: () => number): Drip | null {
  if (!air || random() > air.dripsPerSecond * seconds) return null;
  const { hertz, spread, level, nearest, aside } = CAVE_VOICE.drip;
  return { hertz: hertz + spread * random(), level: level * (nearest + (1 - nearest) * random() ** 2), aside: (2 * random() - 1) * aside };
}
