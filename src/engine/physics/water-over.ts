/** @central How high water stands over a spot and how it runs there, the one answer for whoever rides, falls, lands or throws something up: a river, a lake, the sea, a cave's pool or a film as thin as a hand on a salt plain. Water that covers the ground is what stands there, however thin it is, so nothing that lies under it is ever thrown, pressed or heard as dry ground. */
import { normalize, type Vec3 } from '../math/vec3.ts';
import type { FloatingWater } from './floating.ts';
import { floorUnder } from './surface.ts';
import type { Ground } from './walker.ts';

const STILL: Vec3 = [0, 0, 0];

export const waterLevelAt = (ground: Ground, at: Vec3): number => Math.max(ground.flowAt?.(at)?.radius ?? -Infinity, ground.sea ?? -Infinity);

export function waterOver(ground: Ground, at: Vec3, floor = floorUnder(ground, normalize(at))): FloatingWater | undefined {
  const radius = waterLevelAt(ground, at);
  return radius > floor ? { radius, runs: ground.flowAt?.(at)?.runs ?? STILL } : undefined;
}

export interface StandingWater {
  readonly radius: number;
  readonly deep: number;
}

export const standingWaterOn = (ground: Ground) => (at: Vec3): StandingWater | undefined => {
  const floor = floorUnder(ground, normalize(at));
  const water = waterOver(ground, at, floor);
  return water && { radius: water.radius, deep: water.radius - floor };
};
