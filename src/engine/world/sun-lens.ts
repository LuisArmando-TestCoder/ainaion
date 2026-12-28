/** @central How things are seen from the sun: two directions square to its rays, and a middle that moves in whole texels, so a shadow drawn from there does not shimmer as the being walks. The lower the sun, the farther a shadow runs while it turns: `turnKeepingShadows` tells how many degrees it may turn before the shadow of something so tall has moved so far. */
import { add, cross, dot, normalize, scale, type Vec3 } from '../math/vec3.ts';

export interface SunAxes {
  readonly right: Vec3;
  readonly over: Vec3;
}

export function sunAxes(sun: Vec3): SunAxes {
  const right = normalize(cross(Math.abs(sun[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], sun));
  return { right, over: cross(sun, right) };
}

export function onWholeTexels(around: Vec3, { right, over }: SunAxes, texel: number): Vec3 {
  const slip = (axis: Vec3): Vec3 => scale(axis, Math.round(dot(around, axis) / texel) * texel - dot(around, axis));
  return add(add(around, slip(right)), slip(over));
}

export interface ShadowSteps {
  readonly metres: number;
  readonly tall: number;
  readonly leastDegrees: number;
}

export function turnKeepingShadows(sunHeight: number, { metres, tall, leastDegrees }: ShadowSteps, mostDegrees: number): number {
  return Math.min(mostDegrees, Math.max(leastDegrees, ((metres * sunHeight ** 2) / tall) * (180 / Math.PI)));
}
