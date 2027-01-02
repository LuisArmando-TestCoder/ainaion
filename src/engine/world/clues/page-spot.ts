/** @central Where a loose page comes down and where its fall begins, both taken from what the player sees at that moment. It lands a few steps before whoever looks, in the middle of the picture, on any ground that is free, dry and in reach. Its fall begins over that ground, just above the upper edge of the picture, so it always comes in from above and never starts behind anyone or in plain sight. Where the view has no such spot there is no answer, and the page waits for a better look. PAGE_SPOT holds the measures. */
import { add, cross, dot, length, normalize, scale, tangentPart, type Vec3 } from '../../math/vec3.ts';
import type { SeesBall } from '../in-view.ts';
import { ringAround } from '../rings.ts';

export const PAGE_SPOT = { rings: [6, 8, 4.5, 11, 15], bearings: 32, ahead: 0.94, inReach: 5, size: 0.66, leastFall: 2.2, highestFall: 15, feelsUp: 0.3, outOfSides: 1.6, looksOver: 0.4 } as const;

export interface PageView {
  readonly eye: Vec3;
  readonly toward: Vec3;
  readonly sees: SeesBall;
  readonly isClear: (from: Vec3, to: Vec3) => boolean;
}

export interface PageGround {
  readonly floorAt: (direction: Vec3) => number;
  readonly isDry: (ground: Vec3) => boolean;
  readonly isFree: (direction: Vec3) => boolean;
}

export interface PageSpot {
  readonly ground: Vec3;
  readonly from: Vec3;
}

export function entryOver(ground: Vec3, { toward, sees }: PageView): Vec3 | undefined {
  const { size, leastFall, highestFall, feelsUp, outOfSides, looksOver } = PAGE_SPOT;
  const up = normalize(ground);
  const aside = scale(normalize(cross(toward, up)), outOfSides);
  const over = (metres: number): Vec3 => add(ground, scale(up, metres));
  if (!sees(over(looksOver), 0)) return undefined;
  for (let metres = looksOver + feelsUp; metres <= highestFall; metres += feelsUp) {
    const at = over(metres);
    if (sees(at, size)) continue;
    const isAbove = !sees(add(at, aside), size) && !sees(add(at, scale(aside, -1)), size);
    return isAbove && metres >= leastFall ? at : undefined;
  }
  return undefined;
}

export function raisedOutOfView(at: Vec3, { sees }: Pick<PageView, 'sees'>): Vec3 {
  const { size, highestFall, feelsUp } = PAGE_SPOT;
  const up = normalize(at);
  const steps = Array.from({ length: Math.ceil(highestFall / feelsUp) }, (_, step) => add(at, scale(up, step * feelsUp)));
  return steps.find((raised) => !sees(raised, size)) ?? at;
}

export function pageSpot(view: PageView, being: Vec3, { floorAt, isDry, isFree }: PageGround): PageSpot | undefined {
  const { rings, bearings, ahead, inReach, looksOver } = PAGE_SPOT;
  const [here, level] = [normalize(being), length(being)];
  const forward = normalize(tangentPart(view.toward, here));
  const isAhead = (direction: Vec3): boolean => dot(normalize(tangentPart(direction, here)), forward) > ahead;
  for (const direction of rings.flatMap((metres) => ringAround(here, metres, bearings, level).filter(isAhead))) {
    const radius = floorAt(direction);
    const ground = scale(direction, radius);
    if (Math.abs(radius - level) > inReach || !isDry(ground)) continue;
    const from = entryOver(ground, view);
    if (from && isFree(direction) && view.isClear(view.eye, scale(direction, radius + looksOver))) return { ground, from };
  }
  return undefined;
}
