import type { Vec3 } from '../engine/math/index.ts';
import { DAY_SECONDS, DEEP_PLACES, type DeepPlace, hoursFromNoonAtSun, type LocalClock, type Landmark, type Place, PLACES, ROOM_PLACES, type RoomPlace, VOLUNA_LANDMARKS } from '../engine/world/index.ts';

const HOURS = 24;
const QUARTER_DAY = HOURS / 4;

export const CHEAT_SUN = { dawn: -0.06, dusk: 0.1 } as const;
export const CHEAT_HOURS = ['dawn', 'noon', 'dusk', 'midnight'] as const;
export type CheatHour = (typeof CHEAT_HOURS)[number];
export type CheatPlace = Place | 'tree' | 'sky-fall' | 'portal' | 'far-portal' | 'garden' | 'pillars' | 'ruins' | 'wood' | 'canyon' | 'mountain' | 'temple' | 'sierra' | 'sand-grass' | 'path' | 'monster' | 'giant' | 'giant-climb' | 'giant-back' | 'whale-back' | 'little-giant' | 'whale-rays' | 'ships' | 'ship-formation' | 'ship-stunt' | 'nightwings' | 'nightwing-giant' | 'ship-crash' | 'great-ship' | 'medusas' | 'boat' | 'evening' | 'stairs' | 'glider' | 'rift' | 'jungle' | 'giant-forest' | 'prairie' | 'cave' | 'gallery' | 'salt' | 'roots' | 'story-dome' | 'temple-hall' | 'drowned-street' | DeepPlace | Landmark | RoomPlace;
export const CHEAT_PLACES: readonly CheatPlace[] = [...PLACES, 'tree', 'sky-fall', 'portal', 'far-portal', 'garden', 'pillars', 'ruins', 'wood', 'canyon', 'mountain', 'temple', 'sierra', 'sand-grass', 'path', 'monster', 'giant', 'giant-climb', 'giant-back', 'whale-back', 'little-giant', 'whale-rays', 'ships', 'ship-formation', 'ship-stunt', 'nightwings', 'nightwing-giant', 'ship-crash', 'great-ship', 'medusas', 'boat', 'evening', 'stairs', 'glider', 'rift', 'jungle', 'giant-forest', 'prairie', 'cave', 'gallery', 'salt', 'roots', 'story-dome', 'temple-hall', 'drowned-street', ...DEEP_PLACES, ...VOLUNA_LANDMARKS, ...ROOM_PLACES];

export function hourOf(name: CheatHour, position: Vec3): number {
  if (name === 'noon') return HOURS / 2;
  if (name === 'midnight') return 0;
  const away = hoursFromNoonAtSun(position, CHEAT_SUN[name]) ?? QUARTER_DAY;
  return name === 'dawn' ? HOURS / 2 - away : (HOURS / 2 + away) % HOURS;
}

export function secondsUntil(hour: number, clock: LocalClock): number {
  return ((((hour - clock.hour) % HOURS) + HOURS) % HOURS) * (DAY_SECONDS / HOURS);
}

export function isCheatPlace(name: string | undefined): name is CheatPlace {
  return CHEAT_PLACES.some((place) => place === name);
}

export function isCheatHour(name: string | undefined): name is CheatHour {
  return CHEAT_HOURS.some((hour) => hour === name);
}
