/** @central What hangs in the sky of a planet, as data for whoever paints it: the giant it circles with its bands and its storm, the black hole with its true size from here, and the haze along the horizon. Directions are ways through space, `upright` is the way the black hole's disk stands up, colours are light. `skyIn` turns a sky that was written in the frame of a place into the frame of the world. */
import { add, scale, type Vec3 } from '../math/vec3.ts';

export type Tint = readonly [number, number, number];

export interface PlanetSky {
  readonly upright: Vec3;
  readonly hole: { readonly toward: Vec3; readonly horizonKilometres: number; readonly awayKilometres: number; readonly gain: number; readonly glint: { readonly wide: number; readonly gain: number; readonly tint: Tint } };
  readonly globe: { readonly toward: Vec3; readonly reach: number; readonly axis: Vec3; readonly sun: Vec3; readonly gain: number; readonly showsByDay: number; readonly brighterByDay: number; readonly partsClouds: { readonly share: number; readonly rise: readonly [number, number]; readonly round: readonly [number, number] } };
  readonly spot: { readonly across: number; readonly up: number; readonly wide: number; readonly tall: number; readonly spins: number; readonly tint: Tint };
  readonly bands: { readonly across: number; readonly shift: number };
  readonly haze: { readonly gain: number; readonly tall: number };
  readonly cream: Tint;
  readonly ochre: Tint;
  readonly salmon: Tint;
  readonly umber: Tint;
}

export interface Frame {
  readonly across: Vec3;
  readonly up: Vec3;
  readonly inward: Vec3;
}

export function skyIn({ across, up, inward }: Frame, sky: PlanetSky): PlanetSky {
  const turned = ([x, y, z]: Vec3): Vec3 => add(scale(across, x), add(scale(up, y), scale(inward, z)));
  const { hole, globe } = sky;
  return { ...sky, upright: turned(sky.upright), hole: { ...hole, toward: turned(hole.toward) }, globe: { ...globe, toward: turned(globe.toward), axis: turned(globe.axis), sun: turned(globe.sun) } };
}
