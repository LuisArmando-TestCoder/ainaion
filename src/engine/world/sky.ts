import { normalize, type Vec3 } from '../math/vec3.ts';

export type { Vec3 };

export const DAY_SECONDS = 1440;
const AXIS_TILT = 0.4;
const START_ANGLE = 0.3;

export function sunDirection(seconds: number): Vec3 {
  const angle = START_ANGLE + (seconds / DAY_SECONDS) * Math.PI * 2;
  return normalize([Math.cos(angle) * Math.cos(AXIS_TILT), Math.sin(AXIS_TILT), Math.sin(angle) * Math.cos(AXIS_TILT)]);
}

export interface LocalClock {
  readonly hour: number;
  readonly day: number;
}

const HOURS = 24;

export function localClock(position: Vec3, seconds: number): LocalClock {
  const longitude = Math.atan2(position[2], position[0]);
  const noonOffset = HOURS / 2 + (HOURS * (START_ANGLE - longitude)) / (2 * Math.PI);
  const localHours = (HOURS * seconds) / DAY_SECONDS + noonOffset;
  const day = Math.floor(localHours / HOURS);
  return { hour: localHours - day * HOURS, day };
}

export function hoursFromNoonAtSun(position: Vec3, elevation: number): number {
  const up = normalize(position);
  const level = Math.cos(AXIS_TILT) * Math.sqrt(up[0] * up[0] + up[2] * up[2]);
  const share = (elevation - Math.sin(AXIS_TILT) * up[1]) / Math.max(level, 1e-6);
  return (Math.acos(Math.min(1, Math.max(-1, share))) * HOURS) / (2 * Math.PI);
}

export const MOON = {
  orbitRadius: 760,
  radius: 26,
  periodSeconds: 900,
  inclination: 0.35,
} as const;

export function moonPosition(seconds: number): Vec3 {
  const angle = 2.4 + (seconds / MOON.periodSeconds) * Math.PI * 2;
  const c = Math.cos(MOON.inclination);
  const s = Math.sin(MOON.inclination);
  const x = Math.cos(angle) * MOON.orbitRadius;
  const z = Math.sin(angle) * MOON.orbitRadius;
  return [x, -z * s, z * c];
}
