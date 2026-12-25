/** @central The clock of the sky: where the sun and the moon stand at a time, and the local hour at a place. SKY_FRAME is the axis the days turn around, with the direction of the first home and the direction west of it, which the sun moves towards; the axis leans towards home so that Saturn's rings, which lie square to it, open up there. The sun stays 26.7 degrees above the rings' plane, the most Saturn ever tips. */
import { add, dot, normalize, scale, type Vec3 } from '../math/vec3.ts';

export type { Vec3 };

export const DAY_SECONDS = 1440;
export const SKY_AXIS = { sunAboveEquator: 0.466, leansHome: 0.3, homeLongitude: Math.atan2(-0.8208, 0.5579) } as const;
const START_ANGLE = 0.3;

export const FIRST_HOME: Vec3 = normalize([0.5579, 0.1228, -0.8208]);

const [leanCos, leanSin] = [Math.cos(SKY_AXIS.leansHome), Math.sin(SKY_AXIS.leansHome)];
const [homeX, homeZ] = [Math.cos(SKY_AXIS.homeLongitude), Math.sin(SKY_AXIS.homeLongitude)];

export const SKY_FRAME = {
  axis: [homeX * leanSin, leanCos, homeZ * leanSin] as Vec3,
  home: [homeX * leanCos, -leanSin, homeZ * leanCos] as Vec3,
  west: [-homeZ, 0, homeX] as Vec3,
} as const;

const westOfHome = (position: Vec3): number => Math.atan2(dot(position, SKY_FRAME.west), dot(position, SKY_FRAME.home));
const longitudeOf = (position: Vec3): number => SKY_AXIS.homeLongitude + westOfHome(position);

export function sunDirection(seconds: number): Vec3 {
  const angle = START_ANGLE + (seconds / DAY_SECONDS) * Math.PI * 2;
  const fromHome = angle - SKY_AXIS.homeLongitude;
  const level = add(scale(SKY_FRAME.home, Math.cos(fromHome)), scale(SKY_FRAME.west, Math.sin(fromHome)));
  return normalize(add(scale(level, Math.cos(SKY_AXIS.sunAboveEquator)), scale(SKY_FRAME.axis, Math.sin(SKY_AXIS.sunAboveEquator))));
}

export interface LocalClock {
  readonly hour: number;
  readonly day: number;
}

const HOURS = 24;

export function hoursAhead(position: Vec3, origin: Vec3): number {
  const hours = (HOURS * (westOfHome(origin) - westOfHome(position))) / (2 * Math.PI);
  return hours - HOURS * Math.round(hours / HOURS);
}

export function localClock(position: Vec3, seconds: number): LocalClock {
  const longitude = longitudeOf(position);
  const noonOffset = HOURS / 2 + (HOURS * (START_ANGLE - longitude)) / (2 * Math.PI);
  const localHours = (HOURS * seconds) / DAY_SECONDS + noonOffset;
  const day = Math.floor(localHours / HOURS);
  return { hour: localHours - day * HOURS, day };
}

export function hoursFromNoonAtSun(position: Vec3, elevation: number): number | null {
  const up = normalize(position);
  const height = dot(up, SKY_FRAME.axis);
  const level = Math.cos(SKY_AXIS.sunAboveEquator) * Math.sqrt(Math.max(0, 1 - height * height));
  const share = (elevation - Math.sin(SKY_AXIS.sunAboveEquator) * height) / Math.max(level, 1e-6);
  return Math.abs(share) > 1 ? null : (Math.acos(share) * HOURS) / (2 * Math.PI);
}

export function midnightSun(up: Vec3): number {
  const height = dot(up, SKY_FRAME.axis);
  return Math.sin(SKY_AXIS.sunAboveEquator) * height - Math.cos(SKY_AXIS.sunAboveEquator) * Math.sqrt(Math.max(0, 1 - height * height));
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
