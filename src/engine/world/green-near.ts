/** @central Whether anything green may stand near the eyes, so nothing is sown where none can grow. Salt and bare ground grow nothing. The ground is asked on rings around the eyes, once, and again only after the eyes have gone some way. */
import { add, anyPerpendicular, cross, distanceBetween, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { mostOf, type PlanetPlan } from './planet-recipe.ts';
import { FULL_TURN } from './turns.ts';

export const GREEN_NEAR = { rings: 4, ways: 24, looksAgain: 2 } as const;

export function createGreenNear({ recipe: { shape: { radius }, cover }, seed }: PlanetPlan, reach: number): (eye: Vec3) => boolean {
  const isBare = (up: Vec3): boolean => mostOf(cover.salt, up, seed) >= 1 || mostOf(cover.bare, up, seed) >= 1;
  const isGreenAround = (eye: Vec3): boolean => {
    const up = normalize(eye);
    const east = anyPerpendicular(up);
    const north = cross(up, east);
    const spotAt = (index: number): Vec3 => {
      const metres = ((reach + GREEN_NEAR.looksAgain) * (Math.floor(index / GREEN_NEAR.ways) + 1)) / GREEN_NEAR.rings;
      const turn = (FULL_TURN * index) / GREEN_NEAR.ways;
      return normalize(add(scale(up, radius), add(scale(east, metres * Math.cos(turn)), scale(north, metres * Math.sin(turn)))));
    };
    return !isBare(up) || Array.from({ length: GREEN_NEAR.rings * GREEN_NEAR.ways }, (_, index) => index).some((index) => !isBare(spotAt(index)));
  };
  let known: { readonly eye: Vec3; readonly isGreen: boolean } | undefined;
  return (eye) => {
    if (!known || distanceBetween(known.eye, eye) > GREEN_NEAR.looksAgain) known = { eye, isGreen: isGreenAround(eye) };
    return known.isGreen;
  };
}
