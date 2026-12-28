/** @central How mist takes the sun, for every fog that has depth: most of the light goes on as it came, so mist glows toward the sun, and a part of it spreads to all sides. The shader brings henyeyGreenstein. `underCloudsWgsl` lets mist that lies on the ground go as the lens climbs in among the clouds, which would hide it and are drawn before it. */
import { f } from '../math/wgsl-values.ts';

export interface MistLight {
  readonly forward: number;
  readonly evenly: number;
  readonly sunShare: number;
}

export const mistPhaseWgsl = ({ forward, evenly, sunShare }: MistLight, toward: string): string => `mix(henyeyGreenstein(${toward}, ${f(forward)}), 0.25 / PI, ${f(evenly)}) * ${f(sunShare)}`;

const CLIMBS_IN = [0.8, 1.1] as const;

export const underCloudsWgsl = (radius: number, clouds: { readonly bottom: number } | undefined): string =>
  clouds ? ` * (1.0 - smoothstep(${CLIMBS_IN.map((share) => f(share * clouds.bottom)).join(', ')}, length(frame.camera.xyz) - ${f(radius)}))` : '';
