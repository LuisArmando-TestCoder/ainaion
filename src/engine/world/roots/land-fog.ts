/** @central The fog that lies on the land of the roots and pours down through whatever opens it to the sky. Over the land it is a low bank with an underside that hangs a little below the ground. An opening in `openings` lets it sink to `foot`, so a pit is filled from its rim to its floor and looks the same from its edge as from inside. No height cuts it: everywhere it ends, `landFogShare` lets it thin out over many metres, and billows eat pores into that seam. A new pit needs only a line in `openings`. The picture reads the same numbers in shaders/land-fog.wgsl.ts. */
import { smoothstep } from '../../math/smoothstep.ts';
import { mix } from '../../math/vec3.ts';
import { DOLINE } from './far-cave.ts';
import { GORGE } from './gorge.ts';
import type { Spot } from './root-plan.ts';

export interface FogOpening {
  readonly at: readonly [x: number, z: number];
  readonly foot: number;
  readonly within: number;
  readonly thinsTo: number;
}

export const LAND_FOG = {
  metres: 62,
  over: 165,
  tall: 7,
  top: 204,
  body: { least: 0.25, clouds: 1.5, grain: [0.011, 0.03, 0.011], gathers: [0.3, 0.75], drift: [0.7, 0, 0.4] },
  beside: [GORGE.half - 10, GORGE.half + 45],
  seam: { land: GORGE.rim - 52, soft: 34, aside: 46, pores: 1.1, gathers: [0.3, 0.7], grains: [[0.016, 0.027, 0.016], [0.045, 0.07, 0.045]], shares: [0.62, 0.38], rises: 0.6 },
  openings: [{ at: DOLINE.at, foot: DOLINE.foot, within: DOLINE.radius + 14, thinsTo: 0.5 }],
  sky: [GORGE.rim - 48, GORGE.rim],
  light: { below: 0.3, fades: [-90, 120] },
  march: { whole: 90, least: 2, most: 7 },
} as const satisfies { readonly openings: readonly FogOpening[] } & Record<string, unknown>;

const { seam, body, openings } = LAND_FOG;
const clamped = (value: number): number => Math.min(1, Math.max(0, value));

const insideOpening = ({ at, foot, within }: FogOpening, [x, y, z]: Spot): number =>
  Math.min(clamped((y - foot) / seam.soft + 1), clamped(1 - (Math.hypot(x - at[0], z - at[1]) - within) / seam.aside));

const thinnedIn = ({ foot, thinsTo }: FogOpening, y: number): number => thinsTo + (1 - thinsTo) * smoothstep(foot, LAND_FOG.over, y);

export function landFogShare(spot: Spot, billow: number): number {
  const [x, y] = spot;
  const overLand = clamped((y - seam.land) / seam.soft);
  const eaten = (inside: number): number => smoothstep(0, 1, inside * (1 + seam.pores) - seam.pores * (1 - billow));
  const land = eaten(overLand) * smoothstep(...LAND_FOG.beside, Math.abs(x));
  return Math.max(land, ...openings.map((opening) => eaten(insideOpening(opening, spot)) * thinnedIn(opening, y)));
}

export const skyIsFogged = (eye: Spot): number => Math.max(...openings.map((opening) => smoothstep(0, 1, insideOpening(opening, eye)))) * (1 - smoothstep(...LAND_FOG.sky, eye[1]));

const EVEN_BILLOW = 0.5;

export function landFogBetween(eye: Spot, there: Spot, billow = EVEN_BILLOW, steps = 400): number {
  const metres = Math.hypot(there[0] - eye[0], there[1] - eye[1], there[2] - eye[2]);
  let thick = 0;
  for (let step = 0; step < steps; step++) {
    const spot = mix(eye, there, (step + 0.5) / steps);
    const settled = Math.exp(-Math.max(spot[1] - LAND_FOG.over, 0) / LAND_FOG.tall);
    thick += (landFogShare(spot, billow) * settled * (body.least + body.clouds * billow)) / steps;
  }
  return 1 - Math.exp((-thick * metres) / LAND_FOG.metres);
}
