/** @central What the caves sound like. Each climate has its own hush, low and slow in the warm rooms and bright where it rains, and drops fall somewhere around and ring twice off the rock. In the white rooms nearly all of it is gone. CAVE_VOICE holds the shared knobs; how loud, how high and how often comes from CAVE_CLIMATES. */
import type { CaveSeen, Climate } from '../../engine/world/index.ts';

export const CAVE_VOICE = {
  followSeconds: 1.2,
  sharpness: 0.6,
  whiteRooms: 0.12,
  drip: { level: 0.05, hertz: 900, spread: 1500, rises: 1.5, seconds: 0.07, aside: 0.85, nearest: 0.25 },
  echo: { seconds: 0.31, again: 0.42, level: 0.55, hertz: 1900 },
} as const;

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

export function dripIn(air: CaveAir | null, seconds: number, random: () => number): Drip | null {
  if (!air || random() > air.dripsPerSecond * seconds) return null;
  const { hertz, spread, level, nearest, aside } = CAVE_VOICE.drip;
  return { hertz: hertz + spread * random(), level: level * (nearest + (1 - nearest) * random() ** 2), aside: (2 * random() - 1) * aside };
}
