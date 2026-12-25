/** @central How much each state of the day (dawn, day, dusk, midnight) holds at a place, from where the sun stands over it and whether it climbs or sinks as the planet turns about its axis. The four shares always sum to one, so palettes can melt through the day without a seam. */
import { cross, dot, type Vec3 } from '../math/vec3.ts';
import { smoothstep } from './noise.ts';
import { SKY_FRAME } from './sky.ts';

export const DAY_PHASES = {
  fullDayAbove: 0.4,
  fullNightBelow: -0.3,
  dawnOrDuskWithin: 0.1,
} as const;

export type StateShares = readonly [dawn: number, day: number, dusk: number, midnight: number];

export function sunOver(sun: Vec3, up: Vec3): { readonly elevation: number; readonly rising: number } {
  return { elevation: dot(sun, up), rising: dot(cross(sun, SKY_FRAME.axis), up) };
}

export function dayStateShares(elevation: number, rising: number): StateShares {
  const day = smoothstep(0, DAY_PHASES.fullDayAbove, elevation);
  const midnight = 1 - smoothstep(DAY_PHASES.fullNightBelow, 0, elevation);
  const twilight = 1 - day - midnight;
  const dawning = smoothstep(-DAY_PHASES.dawnOrDuskWithin, DAY_PHASES.dawnOrDuskWithin, rising);
  return [twilight * dawning, day, twilight * (1 - dawning), midnight];
}

const f = (value: number): string => value.toFixed(4);

export const DAY_STATE_WGSL = `
fn dayStateShares(sun: vec3f, up: vec3f) -> vec4f {
  let elevation = dot(sun, up);
  let rising = dot(cross(sun, vec3f(${SKY_FRAME.axis.map(f).join(', ')})), up);
  let day = smoothstep(0.0, ${f(DAY_PHASES.fullDayAbove)}, elevation);
  let midnight = 1.0 - smoothstep(${f(DAY_PHASES.fullNightBelow)}, 0.0, elevation);
  let twilight = 1.0 - day - midnight;
  let dawning = smoothstep(${f(-DAY_PHASES.dawnOrDuskWithin)}, ${f(DAY_PHASES.dawnOrDuskWithin)}, rising);
  return vec4f(twilight * dawning, day, twilight * (1.0 - dawning), midnight);
}
`;
