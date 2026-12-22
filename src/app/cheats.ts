import { DAY_SECONDS, type LocalClock } from '../engine/world/sky.ts';
import { PLACES, type Place } from '../engine/world/places.ts';

const HOURS = 24;

export const CHEAT_KEY = 'Backquote';
export const CHEAT_HOURS = { dawn: 6, noon: 12, dusk: 18, midnight: 0 } as const;
export type CheatHour = keyof typeof CHEAT_HOURS;
export const CHEAT_PLACES: readonly (Place | 'tree')[] = [...PLACES, 'tree'];

export function secondsUntil(hour: number, clock: LocalClock): number {
  return ((((hour - clock.hour) % HOURS) + HOURS) % HOURS) * (DAY_SECONDS / HOURS);
}

export function isCheatPlace(name: string | undefined): name is Place | 'tree' {
  return CHEAT_PLACES.some((place) => place === name);
}

export function isCheatHour(name: string | undefined): name is CheatHour {
  return name !== undefined && name in CHEAT_HOURS;
}
