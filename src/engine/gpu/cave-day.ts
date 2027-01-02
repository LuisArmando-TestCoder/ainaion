/** @central How much of the day comes in at the mouth of the caves. The caves and the rift they are carved out of ask it here, so the light is the same on both sides of the door. */
import { smoothstep } from '../math/smoothstep.ts';
import { dot, normalize, type Vec3 } from '../math/vec3.ts';
import { FIRST_NIGHT } from '../world/planets/first-planet.ts';
import { nightFall } from '../world/night-light.ts';
import { skyLightOver } from '../world/sky-light.ts';

export const CAVE_DAY = { from: -0.25, to: 0.35, light: [0.3, 0.36, 0.5] } as const;

export function dayInCaves(foot: Vec3, sun: Vec3, seed: number): { readonly light: readonly number[]; readonly share: number } {
  const { toward, away } = skyLightOver(foot, sun, seed);
  const share = smoothstep(CAVE_DAY.from, CAVE_DAY.to, dot(normalize(foot), sun));
  const light = nightFall(FIRST_NIGHT).map((dark, axis) => ((toward[axis]! + away[axis]!) / 2) * (dark + (CAVE_DAY.light[axis]! - dark) * share));
  return { light, share };
}
