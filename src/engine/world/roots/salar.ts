/** @central The salt flat of Voluna, laid with the same salt land as the first planet's, wide enough that its far shore is under the horizon. It is written once and read in two frames: in the frame of the rift, where the stone roots are carved and drawn, and in the frame of the world, where the recipe of Voluna lays it over the wild ground. A spot is metres across and inward from the head of the rift. */
import { keptByPlace } from '../../math/kept-by-place.ts';
import { add, cross, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import type { Frame } from '../planet-sky.ts';
import { type SaltLand, saltLand, type SaltMeasures } from '../salt-land.ts';

export const PLATEAU_BALL = 4600;

export const SALAR = {
  level: 167,
  middle: [1500, 1500],
  filmTo: 1556,
  crustFrom: 1580,
  saltEnds: 1590,
  softensOver: 10,
  reach: 1630,
  filmDeep: 0.03,
  crustRises: 0.1,
  wanders: 9,
  wanderMetres: 34,
  frays: 6,
  frayMetres: 15,
  mouths: { banksEnd: [1570, 1600], bedFills: [1526, 1556] },
  fringe: 90,
  bays: [{ by: 90, metres: 300 }, { by: 36, metres: 92 }],
} as const satisfies SaltMeasures & { readonly level: number; readonly middle: readonly [number, number] };

export const FAR_PLAIN = SALAR.level + SALAR.filmDeep;

export const RIFT_FRAME: Frame = { across: [1, 0, 0], up: [0, 1, 0], inward: [0, 0, 1] };

export const wayTo = ({ across, up, inward }: Frame, x: number, z: number): Vec3 => normalize(add(scale(up, PLATEAU_BALL), add(scale(across, x), scale(inward, z))));

export function salarIn(frame: Frame, level: number): SaltLand {
  const up = wayTo(frame, ...SALAR.middle);
  const aside = normalize(cross(up, frame.across));
  return saltLand({ up, ahead: cross(aside, up), aside }, SALAR, { radius: PLATEAU_BALL + FAR_PLAIN, level });
}

export const RIFT_SALT = salarIn(RIFT_FRAME, FAR_PLAIN);

export const saltShare = keptByPlace((x, z) => RIFT_SALT.cover.measure(wayTo(RIFT_FRAME, x, z), 0));

export const saltInland = (x: number, z: number): number => RIFT_SALT.inlandMetres(wayTo(RIFT_FRAME, x, z));

export const saltLevel = (land: number, x: number, z: number): number => RIFT_SALT.level.measure(land, wayTo(RIFT_FRAME, x, z), 0);

export const filmDeepAt = (x: number, z: number): number => RIFT_SALT.filmDeep.measure(wayTo(RIFT_FRAME, x, z), 0);

export const pastShore = (x: number, z: number): number => RIFT_SALT.metresFrom(wayTo(RIFT_FRAME, x, z)) - SALAR.crustFrom;
