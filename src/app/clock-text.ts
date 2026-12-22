import { type LocalClock } from '../engine/world/index.ts';

const twoDigits = (value: number): string => String(value).padStart(2, '0');

export function clockText(clock: LocalClock): string {
  const minutes = Math.floor(clock.hour * 60);
  return `day ${clock.day + 1} \u00b7 ${twoDigits(Math.floor(minutes / 60))}:${twoDigits(minutes % 60)}`;
}
