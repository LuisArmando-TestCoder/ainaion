/** @central How mist takes the sun, for every fog that has depth: most of the light goes on as it came, so mist glows toward the sun, and a part of it spreads to all sides. The shader brings henyeyGreenstein. */
import { f } from '../math/wgsl-values.ts';

export interface MistLight {
  readonly forward: number;
  readonly evenly: number;
  readonly sunShare: number;
}

export const mistPhaseWgsl = ({ forward, evenly, sunShare }: MistLight, toward: string): string => `mix(henyeyGreenstein(${toward}, ${f(forward)}), 0.25 / PI, ${f(evenly)}) * ${f(sunShare)}`;
