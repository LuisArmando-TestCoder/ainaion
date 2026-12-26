/** @central Turns a patch of ground so that its straight up points along any normal, the shortest way round. What lives on a wall or a roof is worked out as if it stood on level ground, and then tilted into place. */
import { cross, dot, scale, type Vec3 } from './vec3.ts';

export interface Tilt {
  readonly onto: (level: Vec3) => Vec3;
  readonly back: (tilted: Vec3) => Vec3;
}

const UPSIDE_DOWN = -0.9995;

export function tiltTo(normal: Vec3): Tilt {
  if (normal[1] > -UPSIDE_DOWN) return { onto: (at) => at, back: (at) => at };
  if (normal[1] < UPSIDE_DOWN) {
    const flipped = ([x, y, z]: Vec3): Vec3 => [x, -y, -z];
    return { onto: flipped, back: flipped };
  }
  const axis = cross([0, 1, 0], normal);
  const turned = (at: Vec3, about: Vec3): Vec3 => {
    const aside = cross(about, at);
    const along = scale(about, dot(about, at) / (1 + normal[1]));
    return [0, 1, 2].map((which) => at[which]! * normal[1] + aside[which]! + along[which]!) as unknown as Vec3;
  };
  const other = scale(axis, -1);
  return { onto: (at) => turned(at, axis), back: (at) => turned(at, other) };
}
