import { DAY_SECONDS, type LocalClock, type Place, PLACES } from '../engine/world/index.ts';

const HOURS = 24;

export const CHEAT_KEY = 'Backquote';
export const CHEAT_HOURS = { dawn: 6, noon: 12, dusk: 18, midnight: 0 } as const;
export type CheatHour = keyof typeof CHEAT_HOURS;
export type CheatPlace = Place | 'tree' | 'portal' | 'far-portal' | 'garden' | 'pillars' | 'lighthouse';
export const CHEAT_PLACES: readonly CheatPlace[] = [...PLACES, 'tree', 'portal', 'far-portal', 'garden', 'pillars', 'lighthouse'];

export function secondsUntil(hour: number, clock: LocalClock): number {
  return ((((hour - clock.hour) % HOURS) + HOURS) % HOURS) * (DAY_SECONDS / HOURS);
}

export function isCheatPlace(name: string | undefined): name is CheatPlace {
  return CHEAT_PLACES.some((place) => place === name);
}

export function isCheatHour(name: string | undefined): name is CheatHour {
  return name !== undefined && name in CHEAT_HOURS;
}
