/** @central Where a portal made by hand may stand. It needs a level floor as wide as its arch with room to step in and out, dry, clear of other portals, in open sight of whoever makes it, and never between the camera and its maker. The same rules find the spot in front of the maker and the spot where the portal leads. */
import { add, distanceBetween, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { PORTAL, portalOn, standsBetween, type Portal } from './portal.ts';
import { ringAround } from './rings.ts';

export const MADE_PORTAL = {
  ahead: [3, 3.8, 2.6, 4.8],
  aside: [0, 0.35, -0.35, 0.75, -0.75, 1.2, -1.2, 1.8, -1.8, 2.5, -2.5, Math.PI],
  stepRoom: 1.3,
  mostUneven: 0.35,
  mostAbove: 0.7,
  dry: 0.2,
  apart: 10,
  waist: 1.2,
  farRings: 14,
  farRingMetres: 2.5,
  farBearings: 12,
} as const;

export interface Footing {
  readonly under: (direction: Vec3) => { readonly radius: number };
  readonly waterRadius: number;
}

function levelRadius(footing: Footing, middle: Vec3, toward: Vec3): number | undefined {
  const up = normalize(middle);
  const ahead = normalize(tangentPart(toward, up));
  const right = rotateAround(ahead, up, Math.PI / 2);
  const radius = footing.under(up).radius;
  if (radius < footing.waterRadius + MADE_PORTAL.dry) return undefined;
  const half = PORTAL.width / 2;
  const isLevel = [-1, 0, 1].every((out) => [-1, 0, 1].every((across) => {
    const spot = normalize(add(scale(up, radius), add(scale(ahead, out * MADE_PORTAL.stepRoom), scale(right, across * half))));
    return Math.abs(footing.under(spot).radius - radius) <= MADE_PORTAL.mostUneven;
  }));
  return isLevel ? radius : undefined;
}

const isApart = (spot: Vec3, others: readonly Portal[]): boolean => others.every(({ origin }) => distanceBetween(origin, spot) > MADE_PORTAL.apart);

export interface Maker {
  readonly feet: Vec3;
  readonly forward: Vec3;
  readonly eye?: Vec3;
}

export function portalBefore({ feet, forward, eye }: Maker, footing: Footing, others: readonly Portal[], isClear: (from: Vec3, to: Vec3) => boolean): Portal | undefined {
  const up = normalize(feet);
  const waist = add(feet, scale(up, MADE_PORTAL.waist));
  const spots = MADE_PORTAL.aside.flatMap((angle) => MADE_PORTAL.ahead.map((metres) => normalize(add(feet, scale(rotateAround(forward, up, angle), metres)))));
  for (const spot of spots) {
    const radius = levelRadius(footing, spot, sub(feet, spot));
    if (radius === undefined) continue;
    const ground = scale(spot, radius);
    if (Math.abs(radius - footing.under(up).radius) > MADE_PORTAL.mostAbove || !isApart(ground, others)) continue;
    const portal = portalOn(ground, feet);
    if (eye && standsBetween(portal, eye, feet)) continue;
    if (isClear(waist, add(ground, scale(spot, MADE_PORTAL.waist))) && isClear(waist, add(portal.origin, scale(portal.up, PORTAL.height * 0.4)))) return portal;
  }
  return undefined;
}

export function portalNear(place: Vec3, toward: Vec3, footing: Footing, others: readonly Portal[], isFree: (direction: Vec3) => boolean): Portal | undefined {
  const middle = normalize(place);
  const rings = Array.from({ length: MADE_PORTAL.farRings }, (_, ring) => (ring === 0 ? [middle] : ringAround(middle, ring * MADE_PORTAL.farRingMetres, MADE_PORTAL.farBearings)));
  for (const spot of rings.flat()) {
    if (!isFree(spot)) continue;
    const radius = levelRadius(footing, spot, toward);
    if (radius === undefined) continue;
    const ground = scale(spot, radius);
    if (isApart(ground, others)) return portalOn(ground, add(ground, normalize(tangentPart(toward, spot))));
  }
  return undefined;
}
