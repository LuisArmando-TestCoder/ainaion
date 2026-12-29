/** @central A ring of directions at an even distance around a place on the planet, the one way anything looks at the ground around it. */
import { anyPerpendicular, normalize, rotateAround, type Vec3 } from '../math/vec3.ts';
import { PLANET } from './terrain-params.ts';

export function ringAround(origin: Vec3, metres: number, bearings = 24, radius: number = PLANET.radius): Vec3[] {
  const axis = normalize(anyPerpendicular(origin));
  return Array.from({ length: bearings }, (_, bearing) => {
    const tilt = rotateAround(axis, origin, (2 * Math.PI * bearing) / bearings);
    return normalize(rotateAround(origin, tilt, metres / radius));
  });
}
