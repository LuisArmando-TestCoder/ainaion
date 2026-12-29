/** @central How things are seen from the sun: two directions square to its rays, and a middle that moves in whole texels, so a shadow drawn from there does not shimmer as the being walks. The texels are counted from the nearest corner of a wide lattice and not from the heart of the planet, for the axes turn with the sun, and texels counted from so far away would slide past the being in every picture. The lower the sun, the farther a shadow runs while it turns: `turnKeepingShadows` tells how many degrees it may turn before the shadow of something so tall has moved so far. */
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';

export interface SunAxes {
  readonly right: Vec3;
  readonly over: Vec3;
}

export function sunAxes(sun: Vec3): SunAxes {
  const right = normalize(cross(Math.abs(sun[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], sun));
  return { right, over: cross(sun, right) };
}

export const LATTICE_METRES = 8;

const cornerNear = (around: Vec3): Vec3 => scale([Math.round(around[0] / LATTICE_METRES), Math.round(around[1] / LATTICE_METRES), Math.round(around[2] / LATTICE_METRES)], LATTICE_METRES);

export function onWholeTexels(around: Vec3, { right, over }: SunAxes, texel: number): Vec3 {
  const away = sub(around, cornerNear(around));
  const slip = (axis: Vec3): Vec3 => scale(axis, Math.round(dot(away, axis) / texel) * texel - dot(away, axis));
  return add(add(around, slip(right)), slip(over));
}

export interface ShadowSteps {
  readonly metres: number;
  readonly tall: number;
  readonly leastDegrees: number;
}

export function turnKeepingShadows(sunHeight: number, { metres, tall, leastDegrees }: ShadowSteps, mostDegrees: number): number {
  return Math.min(mostDegrees, Math.max(leastDegrees, ((metres * Math.max(0, sunHeight) ** 2) / tall) * (180 / Math.PI)));
}
