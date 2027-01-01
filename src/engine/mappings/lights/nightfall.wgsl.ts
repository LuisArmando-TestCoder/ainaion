/** @central How small lights come out with the night. Each light has a number of its own between 0 and 1 and wakes when the sun over its own spot has sunk to its own height, so dusk walks over the land and never switches anything on. Once awake it first glimmers where it lies and only then climbs; at dawn it goes the same way back. All of it follows from the height of the sun alone, so nothing is stored and the hour may be dragged either way. Heights of the sun are sines: 0 is the horizon. */
import { smoothstep } from '../../math/smoothstep.ts';
import { f } from '../../math/wgsl-values.ts';

export interface Nightfall {
  readonly wakesBelowSun: number;
  readonly lastBelowSun: number;
  readonly takes: number;
  readonly glimmersBy: number;
  readonly climbsFrom: number;
}

export function wokenShare({ wakesBelowSun, lastBelowSun, takes }: Nightfall, sunHeight: number, own: number): number {
  const wakesAt = wakesBelowSun + (lastBelowSun - wakesBelowSun) * Math.sqrt(own);
  return Math.min(1, Math.max(0, (wakesAt - sunHeight) / takes));
}

export const glimmerOf = ({ glimmersBy }: Nightfall, woken: number): number => smoothstep(0, glimmersBy, woken);

export const climbOf = ({ climbsFrom }: Nightfall, woken: number): number => smoothstep(climbsFrom, 1, woken);

export function isNightNear({ wakesBelowSun }: Nightfall, sunHeight: number, reachAngle: number): boolean {
  const lowest = Math.max(-Math.PI / 2, Math.asin(Math.min(1, Math.max(-1, sunHeight))) - reachAngle);
  return Math.sin(lowest) < wakesBelowSun;
}

export const nightfallWgsl = ({ wakesBelowSun, lastBelowSun, takes, glimmersBy, climbsFrom }: Nightfall): string => `
fn wokenShare(sunHeight: f32, own: f32) -> f32 {
  return clamp((mix(${f(wakesBelowSun)}, ${f(lastBelowSun)}, sqrt(own)) - sunHeight) / ${f(takes)}, 0.0, 1.0);
}

fn glimmerOf(woken: f32) -> f32 {
  return smoothstep(0.0, ${f(glimmersBy)}, woken);
}

fn climbOf(woken: f32) -> f32 {
  return smoothstep(${f(climbsFrom)}, 1.0, woken);
}
`;
