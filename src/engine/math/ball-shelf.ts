/** @central Finds which of many still things a lens may see. Their balls are laid out once, side by side as bare numbers, so that looking through thousands of them costs next to nothing. Ask this first and everything dearer only of what is left: what stands behind the eye needs no haze, no walls and no distance. The order of the things is kept. */
import type { Plane } from './frustum.ts';
import type { Vec3 } from './vec3.ts';

export const ballFloats = 4;

export interface BallShelf<Thing> {
  readonly inView: (planes: readonly Plane[]) => readonly Thing[];
}

export function ballTouches(planes: readonly Plane[], balls: Float64Array, place: number): boolean {
  const at = place * ballFloats;
  const [x, y, z, radius] = [balls[at]!, balls[at + 1]!, balls[at + 2]!, balls[at + 3]!];
  for (const plane of planes) if (!(plane[0] * x + plane[1] * y + plane[2] * z + plane[3] > -radius)) return false;
  return true;
}

export function shelveBalls<Thing extends { readonly radius: number }>(things: readonly Thing[], middleOf: (thing: Thing) => Vec3): BallShelf<Thing> {
  const balls = new Float64Array(things.length * ballFloats);
  things.forEach((thing, place) => balls.set([...middleOf(thing), thing.radius], place * ballFloats));
  return { inView: (planes) => things.filter((_, place) => ballTouches(planes, balls, place)) };
}
