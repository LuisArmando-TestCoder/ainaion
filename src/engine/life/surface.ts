import { add, normalize, scale, type Vec3 } from '../math/vec3.ts';

export interface Surface {
  readonly under: (direction: Vec3) => { readonly radius: number };
}

export function onSurface(surface: Surface, point: Vec3, height = 0): Vec3 {
  const up = normalize(point);
  return scale(up, surface.under(up).radius + height);
}

export function straddling(surface: Surface, point: Vec3, across: Vec3, height: number): Vec3 {
  const up = normalize(point);
  const sides = [-1, 1].map((side) => surface.under(normalize(add(point, scale(across, side)))).radius);
  const ground = Math.min(surface.under(up).radius, (sides[0] + sides[1]) / 2);
  return scale(up, ground + height);
}
