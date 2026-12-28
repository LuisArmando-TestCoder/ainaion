/** @central Whether a lens has any misty coast, or any still water, before it, so a mist is only worked out where it can be seen. The spots around the eyes are looked up once, and again only after the eyes have gone some way. */
import { type Plane, sphereTouches } from '../../math/frustum.ts';
import { add, anyPerpendicular, cross, distanceBetween, length, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { mostOf, type PlanetPlan } from '../planet-recipe.ts';
import { FULL_TURN } from '../turns.ts';
import { countryAt } from './habitats.ts';

export const COAST_SEEN = { rings: [45, 130, 220, 310, 400], ways: 12, spot: 130, looksAgain: 12, inlandFrom: 25, highest: 900 } as const;

type Seen = (eye: Vec3, planes: readonly Plane[]) => boolean;

const NEVER_SEEN: Seen = () => false;

function createLandSeen(radius: number, isSuch: (up: Vec3) => boolean): Seen {
  let known: { readonly eye: Vec3; readonly spots: readonly Vec3[] } | undefined;
  const spotsAround = (eye: Vec3): readonly Vec3[] => {
    const up = normalize(eye);
    const east = anyPerpendicular(up);
    const north = cross(up, east);
    const onRing = (metres: number): readonly Vec3[] => Array.from({ length: COAST_SEEN.ways }, (_, way) => {
      const turn = (FULL_TURN * way) / COAST_SEEN.ways;
      return normalize(add(scale(up, radius), add(scale(east, metres * Math.cos(turn)), scale(north, metres * Math.sin(turn)))));
    });
    return [up, ...COAST_SEEN.rings.flatMap(onRing)].filter(isSuch).map((spot) => scale(spot, radius));
  };
  return (eye, planes) => {
    if (length(eye) - radius > COAST_SEEN.highest) return false;
    if (!known || distanceBetween(known.eye, eye) > COAST_SEEN.looksAgain) known = { eye, spots: spotsAround(eye) };
    return known.spots.some((spot) => sphereTouches(planes, spot, COAST_SEEN.spot));
  };
}

export function createCoastSeen({ recipe, seed }: PlanetPlan): Seen {
  const { shape: { radius }, biomes = {}, woodsOpen, cover } = recipe;
  if (!('misty coast' in biomes)) return NEVER_SEEN;
  return createLandSeen(radius, (up) => {
    const { toForest, toValley, toCrown } = countryAt(up, radius, seed);
    return Math.max(toForest, toValley, toCrown) < COAST_SEEN.inlandFrom && (woodsOpen?.measure(up, seed) ?? 1) > 0 && mostOf(cover.salt, up, seed) < 1;
  });
}

export function createLakeSeen({ recipe, seed }: PlanetPlan): Seen {
  const { shape: { radius }, goldenMist, cover } = recipe;
  return goldenMist ? createLandSeen(radius, (up) => mostOf(cover.salt, up, seed) > 0) : NEVER_SEEN;
}
