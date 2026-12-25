/** @central The name that goes with a local hour. The planet is cut into 24 time zones, counted in hours from the one home lies in, later towards the east. The zones all meet at the poles and crowd together there, so a pole goes by its own name, and so does the great mountain. */
import { dot, normalize, type Vec3 } from '../math/vec3.ts';
import { MOUNT, metresFromMount } from './mount.ts';
import { hoursAhead, SKY_FRAME } from './sky.ts';
import { PLANET } from './terrain-params.ts';

export const TIME_ZONE = { hours: 24, poleMetres: 80 } as const;

function zoneName(position: Vec3, home: Vec3): string {
  const ahead = Math.round(hoursAhead(position, home));
  if (ahead === 0) return 'Home time';
  return Math.abs(ahead) === TIME_ZONE.hours / 2 ? `Home \u00b1${Math.abs(ahead)} h` : `Home ${ahead > 0 ? '+' : '\u2212'}${Math.abs(ahead)} h`;
}

export function timeZoneAt(position: Vec3, home: Vec3, seed: number): string {
  const direction = normalize(position);
  if (metresFromMount(seed, direction) < MOUNT.reach) return 'Mount Olympus';
  const towardsPole = dot(direction, SKY_FRAME.axis);
  if (Math.abs(towardsPole) > Math.cos(TIME_ZONE.poleMetres / PLANET.radius)) return towardsPole > 0 ? 'North Pole' : 'South Pole';
  return zoneName(direction, home);
}
